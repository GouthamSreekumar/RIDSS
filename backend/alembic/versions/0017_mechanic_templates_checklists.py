"""Phase B: Maintenance templates, template steps, default parts, checklist items, and maintenance_templates:manage RBAC.

Revision ID: 0017_mechanic_templates_checklists
Revises: 0016_mechanic_spare_parts
Create Date: 2026-12-02 14:15:00.000000
"""
import uuid
from typing import Sequence, Union

import sqlalchemy as sa
from alembic import op

revision: str = "0017_mechanic_templates"
down_revision: Union[str, None] = "0016_mechanic_spare_parts"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None


def ensure_templates_schema_and_rbac(bind) -> dict:
    """Idempotent schema + RBAC seed helper safe to re-run."""
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())

    if "maintenance_templates" not in tables:
        op.create_table(
            "maintenance_templates",
            sa.Column("template_id", sa.String(), nullable=False),
            sa.Column("team_id", sa.String(), nullable=False),
            sa.Column("name", sa.String(length=60), nullable=False),
            sa.Column("description", sa.String(length=300), nullable=True),
            sa.Column("part_key", sa.String(length=64), nullable=True),
            sa.Column("estimated_minutes", sa.Integer(), nullable=True),
            sa.Column("active", sa.Boolean(), nullable=False, server_default=sa.true()),
            sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
            sa.Column("updated_at", sa.DateTime(timezone=True), nullable=False),
            sa.ForeignKeyConstraint(["team_id"], ["teams.team_id"]),
            sa.PrimaryKeyConstraint("template_id"),
            sa.CheckConstraint(
                "estimated_minutes IS NULL OR estimated_minutes >= 1",
                name="ck_maint_templates_est_mins_pos",
            ),
        )
        op.create_index("ix_maintenance_templates_team_id", "maintenance_templates", ["team_id"], unique=False)
        op.create_index("ix_maintenance_templates_part_key", "maintenance_templates", ["part_key"], unique=False)
        op.create_index("ix_maintenance_templates_active", "maintenance_templates", ["active"], unique=False)

    bind.execute(
        sa.text(
            "CREATE UNIQUE INDEX IF NOT EXISTS uq_maint_templates_team_name_lower "
            "ON maintenance_templates (team_id, lower(name))"
        )
    )

    if "maintenance_template_steps" not in tables:
        op.create_table(
            "maintenance_template_steps",
            sa.Column("step_id", sa.String(), nullable=False),
            sa.Column("template_id", sa.String(), nullable=False),
            sa.Column("position", sa.Integer(), nullable=False),
            sa.Column("text", sa.String(length=200), nullable=False),
            sa.ForeignKeyConstraint(
                ["template_id"], ["maintenance_templates.template_id"], ondelete="CASCADE"
            ),
            sa.PrimaryKeyConstraint("step_id"),
            sa.CheckConstraint("position >= 1", name="ck_template_steps_pos_ge1"),
            sa.UniqueConstraint("template_id", "position", name="uq_template_step_position"),
        )
        op.create_index(
            "ix_maintenance_template_steps_template_id",
            "maintenance_template_steps",
            ["template_id"],
            unique=False,
        )

    if "maintenance_template_parts" not in tables:
        op.create_table(
            "maintenance_template_parts",
            sa.Column("template_part_id", sa.String(), nullable=False),
            sa.Column("template_id", sa.String(), nullable=False),
            sa.Column("spare_part_id", sa.String(), nullable=False),
            sa.Column("quantity_planned", sa.Integer(), nullable=False, server_default="1"),
            sa.ForeignKeyConstraint(
                ["template_id"], ["maintenance_templates.template_id"], ondelete="CASCADE"
            ),
            sa.ForeignKeyConstraint(["spare_part_id"], ["spare_parts.spare_part_id"]),
            sa.PrimaryKeyConstraint("template_part_id"),
            sa.CheckConstraint("quantity_planned >= 1", name="ck_template_parts_qty_pos"),
            sa.UniqueConstraint("template_id", "spare_part_id", name="uq_template_part_unique"),
        )
        op.create_index(
            "ix_maintenance_template_parts_template_id",
            "maintenance_template_parts",
            ["template_id"],
            unique=False,
        )
        op.create_index(
            "ix_maintenance_template_parts_spare_part_id",
            "maintenance_template_parts",
            ["spare_part_id"],
            unique=False,
        )

    if "maintenance_checklist_items" not in tables:
        op.create_table(
            "maintenance_checklist_items",
            sa.Column("checklist_item_id", sa.String(), nullable=False),
            sa.Column("maintenance_id", sa.String(), nullable=False),
            sa.Column("position", sa.Integer(), nullable=False),
            sa.Column("text", sa.String(length=200), nullable=False),
            sa.Column("done", sa.Boolean(), nullable=False, server_default=sa.false()),
            sa.Column("done_by_user_id", sa.String(), nullable=True),
            sa.Column("done_at", sa.DateTime(timezone=True), nullable=True),
            sa.ForeignKeyConstraint(
                ["maintenance_id"], ["maintenances.maintenance_id"], ondelete="CASCADE"
            ),
            sa.ForeignKeyConstraint(["done_by_user_id"], ["users.user_id"], ondelete="SET NULL"),
            sa.PrimaryKeyConstraint("checklist_item_id"),
            sa.CheckConstraint("position >= 1", name="ck_maint_checklist_pos_ge1"),
            sa.UniqueConstraint("maintenance_id", "position", name="uq_maint_checklist_position"),
        )
        op.create_index(
            "ix_maintenance_checklist_items_maintenance_id",
            "maintenance_checklist_items",
            ["maintenance_id"],
            unique=False,
        )

    # Extend `maintenances` with nullable source template reference columns
    maint_cols = {c["name"] for c in insp.get_columns("maintenances")}
    if "source_template_id" not in maint_cols:
        op.add_column(
            "maintenances",
            sa.Column("source_template_id", sa.String(), nullable=True),
        )
        if bind.dialect.name != "sqlite":
            op.create_foreign_key(
                "fk_maintenances_source_template_id",
                "maintenances",
                "maintenance_templates",
                ["source_template_id"],
                ["template_id"],
                ondelete="SET NULL",
            )
    if "source_template_name" not in maint_cols:
        op.add_column(
            "maintenances",
            sa.Column("source_template_name", sa.String(length=60), nullable=True),
        )

    # Seed `maintenance_templates:manage` permission exclusively for Mechanic role
    perm_row = bind.execute(
        sa.text("SELECT permission_id FROM permissions WHERE permission_key = :k"),
        {"k": "maintenance_templates:manage"},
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
                "k": "maintenance_templates:manage",
                "d": "Create, edit, duplicate, and archive mechanic maintenance templates and steps",
                "m": "maintenance_templates",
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
    ensure_templates_schema_and_rbac(bind)


def downgrade() -> None:
    bind = op.get_bind()
    insp = sa.inspect(bind)
    tables = set(insp.get_table_names())
    maint_cols = {c["name"] for c in insp.get_columns("maintenances")} if "maintenances" in tables else set()

    if "source_template_name" in maint_cols:
        op.drop_column("maintenances", "source_template_name")
    if "source_template_id" in maint_cols:
        if bind.dialect.name != "sqlite":
            op.drop_constraint("fk_maintenances_source_template_id", "maintenances", type_="foreignkey")
        op.drop_column("maintenances", "source_template_id")

    for tbl in (
        "maintenance_checklist_items",
        "maintenance_template_parts",
        "maintenance_template_steps",
    ):
        if tbl in tables:
            op.drop_table(tbl)

    if "maintenance_templates" in tables:
        bind.execute(sa.text("DROP INDEX IF EXISTS uq_maint_templates_team_name_lower"))
        op.drop_table("maintenance_templates")

    perm_row = bind.execute(
        sa.text("SELECT permission_id FROM permissions WHERE permission_key = 'maintenance_templates:manage'")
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
