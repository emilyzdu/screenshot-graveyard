"""Add the missing artifact.current_version_id foreign key on PostgreSQL

The ORM declares ``artifact.current_version_id -> artifact_version.id``
(``fk_artifact_current_version_id_artifact_version``, ``use_alter=True``). The
initial migration passes that constraint to ``op.create_table``, which skips
``use_alter`` constraints, so PostgreSQL databases never received it. SQLite
already has it inline in the table definition, so this migration is a no-op
there. Found by the Phase 5A.1b PostgreSQL schema comparison.

Additive and data-preserving: no row is changed. If any existing pointer names
a missing version, the upgrade stops with a generic message (no values) before
anything is altered, so start.sh refuses to serve rather than half-migrating.

Revision ID: f8d3c0a50003
Revises: f8d3c0a50002
Create Date: 2026-11-28 16:00:00
"""
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "f8d3c0a50003"
down_revision: Union[str, Sequence[str], None] = "f8d3c0a50002"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

FK_NAME = "fk_artifact_current_version_id_artifact_version"


def _is_postgresql() -> bool:
    return op.get_bind().dialect.name == "postgresql"


def _fk_exists(bind) -> bool:
    return bind.execute(
        sa.text("select 1 from pg_constraint where conname = :n and conrelid = 'artifact'::regclass"),
        {"n": FK_NAME},
    ).first() is not None


def upgrade() -> None:
    if not _is_postgresql():
        return
    bind = op.get_bind()
    if _fk_exists(bind):
        return
    orphans = bind.execute(sa.text(
        "select count(*) from artifact a where a.current_version_id is not null and not exists "
        "(select 1 from artifact_version v where v.id = a.current_version_id)"
    )).scalar()
    if orphans:
        raise RuntimeError(
            "artifact.current_version_id has pointers to missing versions; "
            "refusing to add the foreign key (no rows were changed)"
        )
    op.create_foreign_key(FK_NAME, "artifact", "artifact_version", ["current_version_id"], ["id"])


def downgrade() -> None:
    if not _is_postgresql():
        return
    if _fk_exists(op.get_bind()):
        op.drop_constraint(FK_NAME, "artifact", type_="foreignkey")
