"""PostgreSQL release validation (Phase 5A.1b) — GATED / OPT-IN / ISOLATED.

Runs ONLY when BOTH are set (same gate as ``test_db_postgres.py``):
  * TEST_POSTGRES_URL          — a real PostgreSQL URL (``postgresql+psycopg://``)
  * PG_TEST_DB_IS_DISPOSABLE=1 — operator affirmation that the server is disposable.
A production-looking URL fails fast unless ALLOW_PG_TEST_ON_RISKY_URL=1.

Every test runs in its OWN freshly created database (``sg_rel_<hex>``) on that
server, built by the real Alembic migrations (not ``create_all``), and dropped
afterwards. Nothing touches the database named in TEST_POSTGRES_URL beyond
CREATE/DROP DATABASE.

Covered on PostgreSQL:
  * migration from zero to head; ORM metadata and migrated schema agree;
    the two partial unique indexes carry the intended predicates;
  * f8d3c0a50003 adds exactly the artifact.current_version_id foreign key, which
    is enforced; downgrade drops only that constraint; an existing equivalent
    constraint is reused; a dangling pointer stops the upgrade without changing
    any row or printing the value;
  * an execution ledger created at head survives downgrade to f8d3c0a50001 and
    re-upgrade to head (populated-database upgrade path);
  * the full fake-provider HTTP workflow, duplicate refusal and unknown outcomes;
  * concurrent reservations (two approved versions, and the same version twice)
    yield exactly one reservation and one dispatch;
  * concurrent plan revisions get distinct, increasing version numbers;
  * the global AI request quota admits exactly one of two concurrent reservations;
  * ``lock_workspace`` takes a genuine row lock (a second locker times out).

Fake AI and the fake tool transport only. No network, provider or account.
"""
from __future__ import annotations

import os
import secrets
import threading
from datetime import datetime, timedelta, timezone

import pytest
from alembic import command
from alembic.autogenerate import compare_metadata
from alembic.config import Config
from alembic.migration import MigrationContext
from fastapi.testclient import TestClient
from sqlalchemy import create_engine, inspect, select, text
from sqlalchemy.engine import make_url
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import Session, sessionmaker
from sqlalchemy.pool import NullPool

import app.db.session as sess_mod
from app import config
from app.ai import provider
from app.db import models
from app.db.base import Base
from app.db.pg_test_safety import is_disposable_opt_in, looks_like_production
from app.db.repository import WorkspaceRepository
from app.main import create_app
from app.ratelimit import TokenBucketRateLimiter
from app.services import action_plan_service
from app.services.global_usage_service import GlobalAIBudgetExceededError, GlobalUsageService
from app.services.tool_execution_service import ToolExecutionService
from app.tools import provider as tools_provider
from app.tools.fake_transport import FakeToolTransport
from tests.test_external_tools import (
    HDRS,
    ScriptedPlanner,
    approve,
    execute,
    plan,
    plan_view,
    planned,
    revision,
)

POSTGRES_URL = os.environ.get("TEST_POSTGRES_URL")
ALLOW_RISKY = os.environ.get("ALLOW_PG_TEST_ON_RISKY_URL") == "1"
BACKEND_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))

pytestmark = pytest.mark.skipif(
    not (POSTGRES_URL and is_disposable_opt_in(os.environ)),
    reason=(
        "PostgreSQL release tests skipped: requires TEST_POSTGRES_URL and "
        "PG_TEST_DB_IS_DISPOSABLE=1 (explicit disposable-DB opt-in)."
    ),
)


# --------------------------------------------------------------- database setup
def _admin_engine():
    assert POSTGRES_URL is not None
    if looks_like_production(POSTGRES_URL) and not ALLOW_RISKY:
        pytest.fail("TEST_POSTGRES_URL looks like a production/shared database; refusing to run.")
    return create_engine(make_url(POSTGRES_URL), poolclass=NullPool, isolation_level="AUTOCOMMIT")


def _alembic(url, monkeypatch, target: str, *, down: bool = False) -> None:
    # No ini file: keeps the test's logging configuration intact. env.py reads
    # DATABASE_URL from the environment and parses it as a URL object, so the
    # URL-encoded password never passes through Alembic's ConfigParser.
    cfg = Config()
    cfg.set_main_option("script_location", os.path.join(BACKEND_DIR, "alembic"))
    monkeypatch.setenv("DATABASE_URL", url.render_as_string(hide_password=False))
    (command.downgrade if down else command.upgrade)(cfg, target)


@pytest.fixture()
def pg_url(monkeypatch):
    """A fresh, migrated-to-head database; dropped afterwards."""
    name = f"sg_rel_{secrets.token_hex(5)}"
    admin = _admin_engine()
    with admin.connect() as c:
        c.execute(text(f'CREATE DATABASE "{name}"'))
    url = make_url(POSTGRES_URL).set(database=name)
    try:
        _alembic(url, monkeypatch, "head")
        yield url
    finally:
        with admin.connect() as c:
            c.execute(text(f'DROP DATABASE IF EXISTS "{name}" WITH (FORCE)'))
        admin.dispose()


@pytest.fixture()
def pg_env(pg_url, tmp_path, monkeypatch):
    """The real app on the migrated PostgreSQL database, fake AI and fake tools."""
    eng = create_engine(pg_url, poolclass=NullPool)
    factory = sessionmaker(bind=eng, autoflush=False, expire_on_commit=False, class_=Session)
    monkeypatch.setattr(sess_mod, "engine", eng)
    monkeypatch.setattr(sess_mod, "SessionLocal", factory)
    monkeypatch.setattr(config, "COOKIE_SECURE", False)
    monkeypatch.setattr(config, "STORAGE_ROOT", str(tmp_path / "storage"))
    monkeypatch.setattr(config, "AI_PROVIDER", "fake")
    monkeypatch.setattr(config, "EXTERNAL_TOOLS_MODE", "fake")
    monkeypatch.setattr(config, "COMPOSIO_ALLOW_LIVE_WRITES", False)
    action_plan_service.clear_catalog_cache()
    saved = provider.get_ai_adapter(), tools_provider.get_tool_transport()
    planner, fake = ScriptedPlanner(), FakeToolTransport()
    app = create_app(workspace_session_factory=factory,
                     rate_limiter=TokenBucketRateLimiter(capacity=10_000, refill_per_sec=1000.0),
                     workspace_rate_limiter=TokenBucketRateLimiter(capacity=10_000, refill_per_sec=1000.0))
    provider.set_ai_adapter(planner)
    tools_provider.set_tool_transport(fake)

    def client(cookies=None) -> TestClient:
        c = TestClient(app)
        if cookies is not None:
            c.cookies.update(cookies)
        else:
            c.get("/api/workspace")
        return c

    yield client, eng, factory, planner, fake
    provider.set_ai_adapter(saved[0])
    tools_provider.set_tool_transport(saved[1])
    action_plan_service.clear_catalog_cache()
    eng.dispose()
    for p in (tmp_path / "storage").rglob("*"):
        try:
            os.chmod(p, 0o700)
        except OSError:
            pass


def _workspace_id(eng) -> int:
    with Session(eng) as s:
        return s.scalars(select(models.Workspace.id)).one()


HEAD = "f8d3c0a50003"
FK_NAME = "fk_artifact_current_version_id_artifact_version"


def _version(conn) -> str:
    return conn.execute(text("select version_num from alembic_version")).scalar()


def _current_version_fks(conn) -> list[tuple]:
    """(name, definition) of every FK on artifact.current_version_id."""
    return [tuple(r) for r in conn.execute(text(
        "select c.conname, pg_get_constraintdef(c.oid) from pg_constraint c "
        "join pg_attribute a on a.attrelid = c.conrelid and a.attnum = any(c.conkey) "
        "where c.contype = 'f' and c.conrelid = 'artifact'::regclass "
        "and a.attname = 'current_version_id' order by c.conname")).all()]


def _all_constraints(conn) -> set[tuple]:
    return {tuple(r) for r in conn.execute(text(
        "select conrelid::regclass::text, conname, pg_get_constraintdef(oid) from pg_constraint "
        "where connamespace = 'public'::regnamespace")).all()}


# ------------------------------------------------------------------- schema
def test_migrations_from_zero_match_the_orm_on_postgres(pg_url):
    eng = create_engine(pg_url, poolclass=NullPool)
    try:
        with eng.connect() as conn:
            assert _version(conn) == HEAD
            diffs = compare_metadata(MigrationContext.configure(conn), Base.metadata)
            assert _current_version_fks(conn) == [
                (FK_NAME, "FOREIGN KEY (current_version_id) REFERENCES artifact_version(id)")]
        assert diffs == [], diffs
        insp = inspect(eng)
        assert set(Base.metadata.tables) <= set(insp.get_table_names())
        cols = {c["name"]: c for c in insp.get_columns("tool_execution")}
        assert cols["provider_diagnostic"]["nullable"] is True
        with eng.connect() as conn:
            idx = dict(conn.execute(text(
                "select indexname, indexdef from pg_indexes where tablename='tool_execution' "
                "and indexdef ilike '%WHERE%'")).all())
        assert set(idx) == {"uq_tool_execution_delivery", "uq_tool_execution_open_scope"}
        for name, statuses in (("uq_tool_execution_delivery", ("reserved", "executing", "succeeded", "unknown", "rejected")),
                               ("uq_tool_execution_open_scope", ("reserved", "executing", "unknown", "rejected"))):
            assert "UNIQUE" in idx[name]
            for status in statuses:
                assert f"'{status}'" in idx[name]
            assert "'failed'" not in idx[name]
        assert "'succeeded'" not in idx["uq_tool_execution_open_scope"]
    finally:
        eng.dispose()


def test_populated_ledger_survives_downgrade_and_upgrade_on_postgres(pg_env, pg_url, monkeypatch):
    client, eng, _factory, planner, fake = pg_env
    c = client()
    _sid, view = planned(c, planner, "event")
    approve(c, view)
    fake.next_outcome = "unknown"
    assert execute(c, view).status_code == 202
    with Session(eng) as s:
        before = s.execute(text(
            "select id, status, delivery_key, scope_key from tool_execution order by id")).all()
        approvals = s.execute(text("select count(*) from approval")).scalar()
        pointers = s.execute(text("select id, current_version_id from artifact order by id")).all()
    assert [r.status for r in before] == ["unknown"] and approvals == 1
    assert pointers and all(p.current_version_id is not None for p in pointers)
    eng.dispose()

    _alembic(pg_url, monkeypatch, "f8d3c0a50001", down=True)
    probe = create_engine(pg_url, poolclass=NullPool)
    try:
        with probe.connect() as conn:
            assert _version(conn) == "f8d3c0a50001"
            assert "provider_diagnostic" not in {c["name"] for c in inspect(conn).get_columns("tool_execution")}
            assert _current_version_fks(conn) == []
    finally:
        probe.dispose()

    _alembic(pg_url, monkeypatch, "head")
    with Session(eng) as s:
        assert _version(s) == HEAD
        assert [name for name, _ in _current_version_fks(s)] == [FK_NAME]
        assert s.execute(text("select id, current_version_id from artifact order by id")).all() == pointers
        after = s.execute(text("select id, status, delivery_key, scope_key from tool_execution order by id")).all()
        assert after == before
        assert s.execute(text("select count(*) from approval")).scalar() == 1
        # The partial unique index still rejects an equivalent open reservation.
        row = s.scalars(select(models.ToolExecution)).one()
        clone = {col.name: getattr(row, col.key) for col in models.ToolExecution.__table__.columns if col.name != "id"}
        clone["attempt"] = (clone.get("attempt") or 1) + 1
        with pytest.raises(IntegrityError) as dup:
            s.execute(models.ToolExecution.__table__.insert().values(**clone))
            s.flush()
        assert "uq_tool_execution_" in str(dup.value)
        s.rollback()
    # The app still refuses to run the unknown action again after the upgrade.
    assert execute(c, view).json()["error"]["code"] == "already_executed"
    assert len(fake.executions) == 1  # the single ambiguous dispatch; never retried


# ------------------------------------------- f8d3c0a50003 (current-version FK)
def test_current_version_fk_is_enforced_and_downgrade_drops_only_it(pg_env, pg_url, monkeypatch):
    client, eng, _factory, planner, _fake = pg_env
    c = client()
    _sid, view = planned(c, planner, "event")
    with eng.connect() as conn:
        at_head = _all_constraints(conn)
        missing = conn.execute(text("select coalesce(max(id), 0) + 1000 from artifact_version")).scalar()
    fk = {row for row in at_head if row[1] == FK_NAME}
    assert len(fk) == 1

    # Enforced: a pointer to a version that does not exist is rejected.
    with eng.connect() as conn:
        with pytest.raises(IntegrityError) as info:
            conn.execute(text("update artifact set current_version_id = :v where id = :a"),
                         {"v": missing, "a": view["artifactId"]})
        assert FK_NAME in str(info.value)
        conn.rollback()
    eng.dispose()

    _alembic(pg_url, monkeypatch, "f8d3c0a50002", down=True)
    with eng.connect() as conn:
        assert _version(conn) == "f8d3c0a50002"
        assert _all_constraints(conn) == at_head - fk
    eng.dispose()

    _alembic(pg_url, monkeypatch, "head")
    with eng.connect() as conn:
        assert _version(conn) == HEAD
        assert _all_constraints(conn) == at_head
    # The app still works on the re-upgraded database.
    assert c.get(f"/api/action-plans/{view['artifactId']}").status_code == 200


def test_current_version_fk_upgrade_reuses_an_existing_constraint(pg_url, monkeypatch):
    """A database whose FK already exists (for example created with create_all
    and stamped) upgrades without a duplicate constraint."""
    _alembic(pg_url, monkeypatch, "f8d3c0a50002", down=True)
    eng = create_engine(pg_url, poolclass=NullPool)
    try:
        with eng.begin() as conn:
            assert _current_version_fks(conn) == []
            conn.execute(text(f"alter table artifact add constraint {FK_NAME} "
                              "foreign key (current_version_id) references artifact_version(id)"))
        _alembic(pg_url, monkeypatch, "head")
        with eng.connect() as conn:
            assert _version(conn) == HEAD
            assert [name for name, _ in _current_version_fks(conn)] == [FK_NAME]
    finally:
        eng.dispose()


def test_dangling_current_version_pointer_stops_the_upgrade_unchanged(pg_env, pg_url, monkeypatch, caplog):
    client, eng, _factory, planner, _fake = pg_env
    c = client()
    _sid, view = planned(c, planner, "event")
    eng.dispose()
    _alembic(pg_url, monkeypatch, "f8d3c0a50002", down=True)

    dangling = 987_654_321
    with eng.begin() as conn:
        conn.execute(text("update artifact set current_version_id = :v where id = :a"),
                     {"v": dangling, "a": view["artifactId"]})
    with eng.connect() as conn:
        rows = conn.execute(text("select id, kind, current_version_id from artifact order by id")).all()
        constraints = _all_constraints(conn)
    eng.dispose()

    with pytest.raises(RuntimeError) as info:
        _alembic(pg_url, monkeypatch, "head")
    message = str(info.value)
    assert "refusing to add the foreign key" in message and "no rows were changed" in message
    assert str(dangling) not in message and str(dangling) not in caplog.text

    with eng.connect() as conn:
        assert _version(conn) == "f8d3c0a50002"
        assert _current_version_fks(conn) == []
        assert _all_constraints(conn) == constraints
        assert conn.execute(text("select id, kind, current_version_id from artifact order by id")).all() == rows


# ------------------------------------------------------------- HTTP workflow
def test_fake_workflow_and_duplicate_refusal_on_postgres(pg_env):
    client, eng, _factory, planner, fake = pg_env
    c = client()
    _sid, view = planned(c, planner, "event")
    assert execute(c, view).json()["error"]["code"] == "not_approved"
    approve(c, view)
    assert execute(c, view).status_code == 202
    rows = c.get(f"/api/action-plans/{view['artifactId']}/executions").json()["executions"]
    assert [r["status"] for r in rows] == ["succeeded"]
    again = execute(c, view)
    assert again.status_code == 409 and again.json()["error"]["code"] == "already_executed"
    v2 = revision(c, view, {0: {"title": "Lab meeting (moved)"}}).json()
    approve(c, v2)
    assert execute(c, v2).json()["error"]["code"] == "already_executed"
    assert len(fake.executions) == 1


def test_stale_and_unknown_outcomes_block_on_postgres(pg_env):
    client, eng, _factory, planner, fake = pg_env
    c = client()
    _sid, view = planned(c, planner, "event")
    approve(c, view)
    assert execute(c, view).status_code == 202
    with Session(eng) as s:
        row = s.scalars(select(models.ToolExecution)).one()
        row.status, row.external_id = "executing", None
        row.dispatched_at = datetime.now(timezone.utc) - timedelta(seconds=config.TOOL_EXECUTION_STALE_SECONDS + 5)
        s.commit()
    rows = c.get(f"/api/action-plans/{view['artifactId']}/executions").json()["executions"]
    assert rows[0]["status"] == "unknown"
    assert execute(c, view).json()["error"]["code"] == "already_executed"
    assert len(fake.executions) == 1


# --------------------------------------------------------------- concurrency
def _race(n, fn):
    barrier = threading.Barrier(n)
    results: list = []
    lock = threading.Lock()

    def run(i):
        try:
            barrier.wait(10)
            out = fn(i)
        except Exception as exc:  # noqa: BLE001 - the outcome is asserted by the caller
            out = exc
        with lock:
            results.append(out)

    threads = [threading.Thread(target=run, args=(i,)) for i in range(n)]
    for t in threads:
        t.start()
    for t in threads:
        t.join(60)
    assert all(not t.is_alive() for t in threads), "a racing thread did not finish"
    return results


@pytest.mark.parametrize("same_version", [False, True], ids=["two-approved-versions", "same-version-twice"])
def test_concurrent_reservations_yield_exactly_one_on_postgres(pg_env, same_version):
    client, eng, factory, planner, fake = pg_env
    c = client()
    for t in ("googlecalendar", "notion", "gmail"):
        c.post(f"/api/integrations/{t}/connect", headers=HDRS)
    from tests.test_external_tools import upload
    sid = upload(c)
    planner.scenarios[sid] = "event"
    v1 = plan_view(c, plan(c, sid)["artifactId"])
    approve(c, v1)
    if same_version:
        views = (v1, v1)
    else:
        v2 = plan_view(c, plan(c, sid, replan=True)["artifactId"])
        approve(c, v2)
        views = (v1, v2)
    ws = _workspace_id(eng)

    def reserve(i):
        session = factory()
        try:
            view = views[i]
            return ToolExecutionService(session, ws, transport=fake).authorize(
                view["artifactId"], view["versionId"], 0, view["contentSha256"])
        finally:
            session.close()

    results = _race(2, reserve)
    assert sorted(type(r).__name__ for r in results) == ["ExecutionDuplicateError", "Reservation"], results
    with Session(eng) as s:
        assert len(list(s.scalars(select(models.ToolExecution)))) == 1


def test_concurrent_http_runs_dispatch_once_on_postgres(pg_env):
    client, eng, _factory, planner, fake = pg_env
    c = client()
    _sid, view = planned(c, planner, "event")
    approve(c, view)
    clients = [c, client(cookies=dict(c.cookies))]
    results = _race(2, lambda i: execute(clients[i], view))
    codes = sorted(r.status_code for r in results)
    assert codes == [202, 409], [(r.status_code, r.text[:200]) for r in results]
    assert len(fake.executions) == 1
    with Session(eng) as s:
        assert [e.status for e in s.scalars(select(models.ToolExecution))] == ["succeeded"]


def test_concurrent_revisions_on_postgres_are_optimistic_and_append_only(pg_env):
    """Three edits from the same base race: exactly one creates version 2, the
    others get 409 version_conflict (stale base, never a lost update); a chained
    edit from the winner then creates version 3. History stays 1..3."""
    client, eng, _factory, planner, _fake = pg_env
    c = client()
    _sid, view = planned(c, planner, "event")
    clients = [c, client(cookies=dict(c.cookies)), client(cookies=dict(c.cookies))]
    results = _race(3, lambda i: revision(clients[i], view, {0: {"title": f"Edit {i}"}}))
    codes = sorted(getattr(r, "status_code", repr(r)) for r in results)
    assert codes == [201, 409, 409], [(getattr(r, "status_code", r), getattr(r, "text", "")[:200]) for r in results]
    winner = next(r.json() for r in results if r.status_code == 201)
    assert winner["versionNumber"] == 2
    for r in results:
        if r.status_code == 409:
            assert r.json()["error"]["code"] == "version_conflict"
    chained = revision(c, winner, {0: {"title": "Chained edit"}})
    assert chained.status_code == 201 and chained.json()["versionNumber"] == 3
    with Session(eng) as s:
        versions = list(s.scalars(select(models.ArtifactVersion.version_number)
                                  .where(models.ArtifactVersion.artifact_id == view["artifactId"])
                                  .order_by(models.ArtifactVersion.version_number)))
        assert versions == [1, 2, 3]
        current = s.get(models.Artifact, view["artifactId"]).current_version_id
        assert current == chained.json()["versionId"]


def test_global_ai_quota_admits_exactly_one_on_postgres(pg_url):
    eng = create_engine(pg_url, poolclass=NullPool)
    factory = sessionmaker(bind=eng, autoflush=False, expire_on_commit=False, class_=Session)

    def reserve(_i):
        with factory() as s:
            GlobalUsageService(s).reserve_ai_call(1)
            s.commit()
            return "reserved"

    try:
        results = _race(2, reserve)
        assert sorted(r if isinstance(r, str) else type(r).__name__ for r in results) == [
            "GlobalAIBudgetExceededError", "reserved"], results
        with factory() as s:
            assert GlobalUsageService(s).ai_calls_today() == 1
            with pytest.raises(GlobalAIBudgetExceededError):
                GlobalUsageService(s).reserve_ai_call(1)
    finally:
        eng.dispose()


def test_lock_workspace_is_a_real_row_lock_on_postgres(pg_env):
    client, eng, factory, _planner, _fake = pg_env
    client()
    ws = _workspace_id(eng)
    holder = factory()
    try:
        assert WorkspaceRepository(holder, ws).lock_workspace() is not None
        waiter = factory()
        try:
            waiter.execute(text("SET LOCAL lock_timeout = '500ms'"))
            with pytest.raises(OperationalError) as info:
                WorkspaceRepository(waiter, ws).lock_workspace()
            assert "lock timeout" in str(info.value).lower()
        finally:
            waiter.rollback()
            waiter.close()
    finally:
        holder.rollback()
        holder.close()
    # Released: a new locker proceeds immediately.
    with factory() as s:
        s.execute(text("SET LOCAL lock_timeout = '500ms'"))
        assert WorkspaceRepository(s, ws).lock_workspace() is not None
        s.rollback()
