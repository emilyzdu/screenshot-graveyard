"""Sanitized provider diagnostics for failed external writes

Adds the nullable ``tool_execution.provider_diagnostic`` column: a bounded JSON
object built from an allowlist (category, HTTP status, and provider codes). Existing rows are not changed.

Revision ID: f8d3c0a50002
Revises: f8d3c0a50001
Create Date: 2026-11-28 10:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "f8d3c0a50002"
down_revision: Union[str, Sequence[str], None] = "f8d3c0a50001"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def upgrade() -> None:
    # Plain ALTER TABLE ADD COLUMN (no table rebuild, so the partial unique
    # indexes are untouched on SQLite and PostgreSQL).
    op.add_column("tool_execution", sa.Column("provider_diagnostic", sa.Text(), nullable=True))


def downgrade() -> None:
    op.drop_column("tool_execution", "provider_diagnostic")
