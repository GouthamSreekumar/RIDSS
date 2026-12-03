"""Phase A: Spare parts inventory, stock movements, maintenance part usage, and spare_parts:manage permission.

Revision ID: 0016_mechanic_spare_parts
Revises: 0015_blueprint_part_key
Create Date: 2026-12-02 12:40:00.000000
"""
import uuid
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0016_mechanic_spare_parts"
down_revision: Union[str, None] = "0015_blueprint_part_key"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def ensure_spare_parts_schema_and_rbac(bind) -> dict:
    """Idempotent helper safe to invoke from migrations and unit tests."""
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())

    if "spare_parts" not in tables:
        op.create_table(
            "spare_parts",
            sa.Column("spare_part_id", sa.String(), nullable=False),
            sa.Column("team_id", sa.String(), nullable=False),
            sa.Column("name", sa.String(length=80), nullable=False),
            sa.Column("part_number", sa.String(length=60), nullable=True),
            sa.Column("part_key", sa.String(length=64), nullable=True),
            sa.Column("quantity", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("low_stock_threshold", sa.Integer(), nullable=False, server_default="0"),
            sa.Column("supplier", sa.String(length=80), nullable=True),
            sa.Column("notes", sa.Text(), nullable=True),
            sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["team_id"], ["teams.team_id"]),
            sa.PrimaryKeyConstraint("spare_part_id"),
            sa.CheckConstraint("quantity >= 0", name="ck_spare_parts_quantity_nonneg"),
            sa.CheckConstraint("low_stock_threshold >= 0", name="ck_spare_parts_threshold_nonneg"),
        )
        op.create_index("ix_spare_parts_team_id", "spare_parts", ["team_id"], unique=False)
        op.create_index("ix_spare_parts_part_key", "spare_parts", ["part_key"], unique=False)
        op.create_index("ix_spare_parts_active", "spare_parts", ["active"], unique=False)

    # Partial unique index for non-null part numbers (case-insensitive per team)
    bind.execute(
        sa.text(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_spare_parts_team_part_number_lower "
            "ON spare_parts (team_id, lower(part_number)) WHERE part_number IS NOT NULL"
        )
    )

    if "stock_movements" not in tables:
        op.create_table(
            "stock_movements",
            sa.Column("movement_id", sa.String(), nullable=False),
            sa.Column("spare_part_id", sa.String(), nullable=False),
            sa.Column("delta", sa.Integer(), nullable=False),
            sa.Column("reason", sa.String(length=32), nullable=False),
            sa.Column("note", sa.String(length=300), nullable=True),
            sa.Column("maintenance_id", sa.String(), nullable=True),
            sa.Column("user_id", sa.String(), nullable=False),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["spare_part_id"], ["spare_parts.spare_part_id"]),
            sa.ForeignKeyConstraint(
                ["maintenance_id"], ["maintenances.maintenance_id"], ondelete="SET NULL"
            ),
            sa.ForeignKeyConstraint(["user_id"], ["users.user_id"]),
            sa.PrimaryKeyConstraint("movement_id"),
            sa.CheckConstraint("delta != 0", name="ck_stock_movements_delta_nonzero"),
        )
        op.create_index("ix_stock_movements_spare_part_id", "stock_movements", ["spare_part_id"], unique=False)
        op.create_index("ix_stock_movements_maintenance_id", "stock_movements", ["maintenance_id"], unique=False)
        op.create_index("ix_stock_movements_user_id", "stock_movements", ["user_id"], unique=False)
        op.create_index("ix_stock_movements_created_at", "stock_movements", ["created_at"], unique=False)

    if "maintenance_part_usages" not in tables:
        op.create_table(
            "maintenance_part_usages",
            sa.Column("usage_id", sa.String(), nullable=False),
            sa.Column("maintenance_id", sa.String(), nullable=False),
            sa.Column("spare_part_id", sa.String(), nullable=False),
            sa.Column("quantity_planned", sa.Integer(), nullable=False),
            sa.ForeignKeyConstraint(
                ["maintenance_id"], ["maintenances.maintenance_id"], ondelete="CASCADE"
            ),
            sa.ForeignKeyConstraint(["spare_part_id"], ["spare_parts.spare_part_id"]),
            sa.PrimaryKeyConstraint("usage_id"),
            sa.CheckConstraint("quantity_planned >= 1", name="ck_maint_part_usage_qty_pos"),
            sa.UniqueConstraint("maintenance_id", "spare_part_id", name="uq_maint_part_usage_unique"),
        )
        op.create_index(
            "ix_maintenance_part_usages_maintenance_id",
            "maintenance_part_usages",
            ["maintenance_id"],
            unique=False,
        )
        op.create_index(
            "ix_maintenance_part_usages_spare_part_id",
            "maintenance_part_usages",
            ["spare_part_id"],
            unique=False,
        )

    # Seed `spare_parts:manage` permission exclusively for Mechanic role (idempotent)
    perm_row = bind.execute(
        sa.text("SELECT permission_id FROM permissions WHERE permission_key = :k"),
        {"k": "spare_parts:manage"},
    ).fetchone()
    if perm_row:
        perm_id = perm_row[0]
    else:
        perm_id = str(uuid.uuid4())
        bind.execute(
            sa.text(
                "INSERT INTO permissions (permission_id, permission_key, description, module) "
                "VALUES (:id, :k, :d, :m)"
            ),
            {
                "id": perm_id,
                "k": "spare_parts:manage",
                "d": "Manage team spare parts inventory, stock movements, and maintenance part consumption",
                "m": "spare_parts",
            },
        )

    mech_role = bind.execute(
        sa.text("SELECT role_id FROM roles WHERE role_name = 'Mechanic'")
    ).fetchone()
    if mech_role:
        mech_role_id = mech_role[0]
        exists_rp = bind.execute(
            sa.text(
                "SELECT id FROM role_permissions "
                "WHERE role_id = :r AND permission_id = :p"
            ),
            {"r": mech_role_id, "p": perm_id},
        ).fetchone()
        if not exists_rp:
            bind.execute(
                sa.text(
                    "INSERT INTO role_permissions (id, role_id, permission_id) "
                    "VALUES (:id, :r, :p)"
                ),
                {"id": str(uuid.uuid4()), "r": mech_role_id, "p": perm_id},
            )

    return {"permission_id": perm_id}


def upgrade() -> None:
    bind = op.get_bind()
    ensure_spare_parts_schema_and_rbac(bind)


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())

    if "maintenance_part_usages" in tables:
        op.drop_table("maintenance_part_usages")
    if "stock_movements" in tables:
        op.drop_table("stock_movements")
    if "spare_parts" in tables:
        bind.execute(sa.text("DROP INDEX IF EXISTS uq_spare_parts_team_part_number_lower"))
        op.drop_table("spare_parts")

    # Preserve permission row or remove role_permission cleanly only if downgrading
    perm_row = bind.execute(
        sa.text("SELECT permission_id FROM permissions WHERE permission_key = 'spare_parts:manage'")
    ).fetchone()
    if perm_row:
        bind.execute(
            sa.text("DELETE FROM role_permissions WHERE permission_id = :p"),
            {"p": perm_row[0]},
        )
        bind.execute(
            sa.text("DELETE FROM permissions WHERE permission_id = :p"),
            {"p": perm_row[0]},
        )
