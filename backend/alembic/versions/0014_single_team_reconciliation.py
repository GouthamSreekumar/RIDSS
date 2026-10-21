"""Enforce single-team database singleton, add fastf1_team_name, backfill users, clean permissions

Revision ID: 0014_single_team_reconciliation
Revises: 0013_race_strategy_season_round
Create Date: 2026-10-21

Idempotency:
- All ADD COLUMN, ADD CONSTRAINT, and index operations check for existence before applying.
- Safe to re-run if interrupted.
"""
from typing import Sequence, Union
from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect

revision: str = '0014_single_team_reconciliation'
down_revision: Union[str, None] = '0013_race_strategy_season_round'
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _column_exists(table_name: str, column_name: str) -> bool:
    """Return True if the column already exists in the given table."""
    bind = op.get_bind()
    inspector = inspect(bind)
    columns = [c["name"] for c in inspector.get_columns(table_name)]
    return column_name in columns


def _constraint_exists(table_name: str, constraint_name: str) -> bool:
    """Return True if the constraint already exists in the given table."""
    bind = op.get_bind()
    inspector = inspect(bind)
    # Check unique constraints
    uqs = [u["name"] for u in inspector.get_unique_constraints(table_name)]
    if constraint_name in uqs:
        return True
    # Check check constraints
    cks = [c["name"] for c in inspector.get_check_constraints(table_name)]
    if constraint_name in cks:
        return True
    return False


def upgrade() -> None:
    # 1. Add `singleton` column if not already present
    if not _column_exists("teams", "singleton"):
        op.add_column(
            "teams",
            sa.Column("singleton", sa.Boolean(), nullable=False, server_default=sa.text("true")),
        )
    # Ensure existing team rows have singleton=true
    op.execute("UPDATE teams SET singleton = true WHERE singleton IS NULL OR singleton = false")

    # 2. Add check constraint `ck_teams_singleton` if not present
    if not _constraint_exists("teams", "ck_teams_singleton"):
        op.create_check_constraint(
            "ck_teams_singleton",
            "teams",
            "singleton = true",
        )

    # 3. Add unique constraint `uq_teams_singleton` if not present
    if not _constraint_exists("teams", "uq_teams_singleton"):
        op.create_unique_constraint(
            "uq_teams_singleton",
            "teams",
            ["singleton"],
        )

    # 4. Add `fastf1_team_name` column if not already present
    if not _column_exists("teams", "fastf1_team_name"):
        op.add_column(
            "teams",
            sa.Column("fastf1_team_name", sa.String(255), nullable=True),
        )
    # Populate existing team with default match name
    op.execute("UPDATE teams SET fastf1_team_name = 'Oracle Red Bull Racing' WHERE fastf1_team_name IS NULL")
    # Enforce NOT NULL on fastf1_team_name
    op.alter_column("teams", "fastf1_team_name", nullable=False, server_default=sa.text("'Oracle Red Bull Racing'"))

    # 5. Backfill: set team_id to the single team for every non-Administrator user where team_id is null
    op.execute("""
        UPDATE users
        SET team_id = (SELECT team_id FROM teams LIMIT 1)
        WHERE team_id IS NULL
          AND role_id NOT IN (
              SELECT role_id FROM roles WHERE role_name = 'Administrator'
          )
    """)

    # 6. Remove obsolete permissions `teams:create` and `teams:delete`
    op.execute("""
        DELETE FROM role_permissions
        WHERE permission_id IN (
            SELECT permission_id FROM permissions WHERE permission_key IN ('teams:create', 'teams:delete')
        )
    """)
    op.execute("""
        DELETE FROM permissions
        WHERE permission_key IN ('teams:create', 'teams:delete')
    """)


def downgrade() -> None:
    # 1. Re-add permissions if needed
    op.execute("""
        INSERT INTO permissions (permission_id, permission_key, description, module)
        VALUES
            (gen_random_uuid()::text, 'teams:create', 'Create new teams', 'teams'),
            (gen_random_uuid()::text, 'teams:delete', 'Delete teams', 'teams')
        ON CONFLICT (permission_key) DO NOTHING
    """)

    # 2. Drop constraints and columns from teams
    if _constraint_exists("teams", "uq_teams_singleton"):
        op.drop_constraint("uq_teams_singleton", "teams", type_="unique")
    if _constraint_exists("teams", "ck_teams_singleton"):
        op.drop_constraint("ck_teams_singleton", "teams", type_="check")
    if _column_exists("teams", "fastf1_team_name"):
        op.drop_column("teams", "fastf1_team_name")
    if _column_exists("teams", "singleton"):
        op.drop_column("teams", "singleton")
