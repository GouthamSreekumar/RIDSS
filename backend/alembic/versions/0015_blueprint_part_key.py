"""Add component.part_key and maintenance.component_id with idempotent backfill

Revision ID: 0015_blueprint_part_key
Revises: 0014_single_team_reconciliation
Create Date: 2026-12-02

Idempotency:
- Checks column, index, and FK existence before DDL.
- Backfills `components.part_key` for rows where `part_key IS NULL` and returns/logs a report of unmapped rows.
- Never hard-deletes data.
"""
import logging
from typing import Any, Dict, List, Sequence, Union

from alembic import op
import sqlalchemy as sa
from sqlalchemy import inspect, text

from app.services.blueprint_registry import map_component_name_to_part_key

logger = logging.getLogger(__name__)

revision: str = "0015_blueprint_part_key"
down_revision: Union[str, None] = "0014_single_team_reconciliation"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def _column_exists(bind: Any, table_name: str, column_name: str) -> bool:
    inspector = inspect(bind)
    return column_name in [c["name"] for c in inspector.get_columns(table_name)]


def _index_exists(bind: Any, table_name: str, index_name: str) -> bool:
    inspector = inspect(bind)
    return index_name in [idx["name"] for idx in inspector.get_indexes(table_name)]


def _fk_exists(bind: Any, table_name: str, fk_name: str) -> bool:
    inspector = inspect(bind)
    return fk_name in [fk["name"] for fk in inspector.get_foreign_keys(table_name)]


def backfill_component_part_keys(bind: Any) -> Dict[str, Any]:
    """
    Idempotently backfills `components.part_key` for rows where `part_key IS NULL`.
    Returns a structured report listing mapped count and unmapped component rows.
    """
    rows = bind.execute(
        text("SELECT component_id, vehicle_id, component_name, part_key FROM components")
    ).fetchall()

    mapped_count = 0
    already_set_count = 0
    unmapped_rows: List[Dict[str, str]] = []

    for comp_id, veh_id, comp_name, existing_key in rows:
        if existing_key:
            already_set_count += 1
            continue
        inferred = map_component_name_to_part_key(comp_name)
        if inferred:
            bind.execute(
                text("UPDATE components SET part_key = :pk WHERE component_id = :cid"),
                {"pk": inferred, "cid": comp_id},
            )
            mapped_count += 1
        else:
            unmapped_rows.append(
                {
                    "component_id": str(comp_id),
                    "vehicle_id": str(veh_id),
                    "component_name": str(comp_name),
                }
            )

    if unmapped_rows:
        logger.warning(
            "Blueprint part_key backfill left %d unmapped component row(s): %s",
            len(unmapped_rows),
            unmapped_rows,
        )
    else:
        logger.info(
            "Blueprint part_key backfill complete: %d mapped, %d already set, 0 unmapped.",
            mapped_count,
            already_set_count,
        )

    return {
        "mapped_count": mapped_count,
        "already_set_count": already_set_count,
        "unmapped_rows": unmapped_rows,
    }


def upgrade() -> None:
    bind = op.get_bind()

    if not _column_exists(bind, "components", "part_key"):
        op.add_column("components", sa.Column("part_key", sa.String(), nullable=True))
    if not _index_exists(bind, "components", "ix_components_part_key"):
        op.create_index("ix_components_part_key", "components", ["part_key"], unique=False)

    if not _column_exists(bind, "maintenances", "component_id"):
        op.add_column("maintenances", sa.Column("component_id", sa.String(), nullable=True))
    if not _index_exists(bind, "maintenances", "ix_maintenances_component_id"):
        op.create_index("ix_maintenances_component_id", "maintenances", ["component_id"], unique=False)
    if not _fk_exists(bind, "maintenances", "fk_maintenances_component_id"):
        op.create_foreign_key(
            "fk_maintenances_component_id",
            "maintenances",
            "components",
            ["component_id"],
            ["component_id"],
            ondelete="SET NULL",
        )

    backfill_component_part_keys(bind)


def downgrade() -> None:
    bind = op.get_bind()
    if _fk_exists(bind, "maintenances", "fk_maintenances_component_id"):
        op.drop_constraint("fk_maintenances_component_id", "maintenances", type_="foreignkey")
    if _index_exists(bind, "maintenances", "ix_maintenances_component_id"):
        op.drop_index("ix_maintenances_component_id", table_name="maintenances")
    if _column_exists(bind, "maintenances", "component_id"):
        op.drop_column("maintenances", "component_id")

    if _index_exists(bind, "components", "ix_components_part_key"):
        op.drop_index("ix_components_part_key", table_name="components")
    if _column_exists(bind, "components", "part_key"):
        op.drop_column("components", "part_key")
