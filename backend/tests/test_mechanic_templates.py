import asyncio
import importlib.util
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import httpx
import pytest
from sqlalchemy import create_engine, select, text
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.rbac import rbac_cache
from app.db.session import get_db
from app.main import app
from app.models.audit import AuditLog
from app.models.base import Base
from app.models.component_maintenance import Component, Maintenance
from app.models.maintenance_template import (
    MaintenanceChecklistItem,
    MaintenanceTemplate,
)
from app.models.role import Role
from app.models.spare_part import SparePart, StockMovement
from app.models.team import Team
from app.models.user import User
from app.models.vehicle import Vehicle


def _load_migration_0017():
    mig_path = (
        Path(__file__).resolve().parent.parent
        / "alembic"
        / "versions"
        / "0017_mechanic_templates_checklists.py"
    )
    spec = importlib.util.spec_from_file_location("mig_0017", mig_path)
    mod = importlib.util.module_from_spec(spec)
    assert spec and spec.loader
    spec.loader.exec_module(mod)
    return mod


@pytest.fixture(autouse=True)
def clear_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


async def _setup_sqlite_app_db(tmp_path: Path):
    db_file = tmp_path / "phase_b_test.db"
    engine = create_async_engine(
        f"sqlite+aiosqlite:///{db_file}",
        connect_args={"timeout": 30},
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with SessionLocal() as s:
        s.add_all(
            [
                Role(role_id="r-mech", role_name="Mechanic", description="Mechanic"),
                Role(role_id="r-admin", role_name="Administrator", description="Admin"),
                Role(role_id="r-drv", role_name="Driver", description="Driver"),
                Team(team_id="team-a", team_name="Team Alpha", fastf1_team_name="Red Bull Racing"),
                User(
                    user_id="u-mech-a",
                    email="mech@a.team",
                    password_hash="x",
                    full_name="Lead Mechanic A",
                    role_id="r-mech",
                    team_id="team-a",
                    status="active",
                ),
                User(
                    user_id="u-mech-b",
                    email="mech@b.team",
                    password_hash="x",
                    full_name="Mechanic B",
                    role_id="r-mech",
                    team_id="team-b",
                    status="active",
                ),
                User(
                    user_id="u-admin",
                    email="admin@a.team",
                    password_hash="x",
                    full_name="Admin User",
                    role_id="r-admin",
                    team_id=None,
                    status="active",
                ),
                Vehicle(
                    vehicle_id="veh-a1",
                    team_id="team-a",
                    chassis="RB20-01",
                    engine="Honda RBPT",
                    status="ready",
                ),
                Component(
                    component_id="comp-fw-a1",
                    vehicle_id="veh-a1",
                    component_name="Front Wing",
                    part_key="front_wing",
                    status="good",
                ),
            ]
        )
        await s.commit()

    return engine, SessionLocal


@pytest.mark.asyncio
async def test_template_validation_uniqueness_duplicate_and_archive(tmp_path):
    from app.api.v1.endpoints.auth import _get_current_user

    engine, SessionLocal = await _setup_sqlite_app_db(tmp_path)
    mech_user = SimpleNamespace(
        user_id="u-mech-a",
        email="mech@a.team",
        full_name="Lead Mechanic A",
        role_id="r-mech",
        team_id="team-a",
    )

    async def override_db():
        async with SessionLocal() as s:
            yield s

    async def override_user():
        return mech_user

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[_get_current_user] = override_user

    try:
        with patch.object(rbac_cache, "has_permission", return_value=True):
            with patch.object(rbac_cache, "get_role_id_by_name", return_value="r-mech"):
                transport = httpx.ASGITransport(app=app)
                async with httpx.AsyncClient(
                    transport=transport,
                    base_url="http://test",
                    cookies={"ridss_csrf_token": "testcsrf"},
                    headers={"X-CSRF-Token": "testcsrf"},
                ) as client:
                    # Validation bounds: empty steps, >30 steps, duplicate steps, invalid name/control chars
                    r_zero_steps = await client.post(
                        "/api/v1/mechanic/templates",
                        json={"name": "Front Wing Check", "steps": []},
                    )
                    assert r_zero_steps.status_code == 422

                    r_too_many = await client.post(
                        "/api/v1/mechanic/templates",
                        json={
                            "name": "31 Steps",
                            "steps": [f"Step number {i}" for i in range(1, 32)],
                        },
                    )
                    assert r_too_many.status_code == 422

                    r_dup_steps = await client.post(
                        "/api/v1/mechanic/templates",
                        json={
                            "name": "Dup Step Check",
                            "steps": ["Torque bolts", "torque bolts"],
                        },
                    )
                    assert r_dup_steps.status_code == 422

                    r_ctrl = await client.post(
                        "/api/v1/mechanic/templates",
                        json={"name": "Bad\x07Name", "steps": ["Check endplate"]},
                    )
                    assert r_ctrl.status_code == 422

                    # Valid creation (30 steps max check is allowed; create standard 2-step template)
                    r_create = await client.post(
                        "/api/v1/mechanic/templates",
                        json={
                            "name": "  Front Wing Inspection  ",
                            "description": "Pre-qualifying flap & endplate torque verification.",
                            "part_key": "front_wing",
                            "estimated_minutes": 35,
                            "steps": [
                                "Inspect endplate carbon weave for micro-cracks",
                                "Torque upper flap adjusters to 12 Nm",
                            ],
                            "default_parts": [],
                        },
                    )
                    assert r_create.status_code == 201
                    tpl = r_create.json()
                    tpl_id = tpl["template_id"]
                    assert tpl["name"] == "Front Wing Inspection"
                    assert tpl["step_count"] == 2
                    assert tpl["steps"][0]["position"] == 1
                    assert tpl["steps"][1]["position"] == 2

                    # Case-insensitive unique template name per team
                    r_dup_name = await client.post(
                        "/api/v1/mechanic/templates",
                        json={
                            "name": "front wing inspection",
                            "steps": ["Single step action"],
                        },
                    )
                    assert r_dup_name.status_code == 409

                    # Duplicate template -> appends (Copy), then (Copy 2)
                    r_copy1 = await client.post(f"/api/v1/mechanic/templates/{tpl_id}/duplicate")
                    assert r_copy1.status_code == 201
                    assert r_copy1.json()["name"] == "Front Wing Inspection (Copy)"

                    r_copy2 = await client.post(f"/api/v1/mechanic/templates/{tpl_id}/duplicate")
                    assert r_copy2.status_code == 201
                    assert r_copy2.json()["name"] == "Front Wing Inspection (Copy 2)"

                    # Archive copy2 -> hidden from default list, visible with include_archived=true
                    copy2_id = r_copy2.json()["template_id"]
                    r_arch = await client.post(f"/api/v1/mechanic/templates/{copy2_id}/archive")
                    assert r_arch.status_code == 200
                    assert r_arch.json()["active"] is False

                    r_active_list = await client.get("/api/v1/mechanic/templates")
                    assert all(t["template_id"] != copy2_id for t in r_active_list.json())

                    r_all_list = await client.get("/api/v1/mechanic/templates?include_archived=true")
                    assert any(t["template_id"] == copy2_id for t in r_all_list.json())

                    r_rest = await client.post(f"/api/v1/mechanic/templates/{copy2_id}/restore")
                    assert r_rest.status_code == 200
                    assert r_rest.json()["active"] is True
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_checklist_snapshot_isolation_toggle_unticked_warning_and_blueprint(tmp_path):
    from app.api.v1.endpoints.auth import _get_current_user

    engine, SessionLocal = await _setup_sqlite_app_db(tmp_path)
    mech_user = SimpleNamespace(
        user_id="u-mech-a",
        email="mech@a.team",
        full_name="Lead Mechanic A",
        role_id="r-mech",
        team_id="team-a",
    )

    async def override_db():
        async with SessionLocal() as s:
            yield s

    async def override_user():
        return mech_user

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[_get_current_user] = override_user

    try:
        with patch.object(rbac_cache, "has_permission", return_value=True):
            with patch.object(rbac_cache, "get_role_id_by_name", return_value="r-mech"):
                transport = httpx.ASGITransport(app=app)
                async with httpx.AsyncClient(
                    transport=transport,
                    base_url="http://test",
                    cookies={"ridss_csrf_token": "testcsrf"},
                    headers={"X-CSRF-Token": "testcsrf"},
                ) as client:
                    # Create linked spare part (low stock: qty 2 <= threshold 2)
                    r_sp = await client.post(
                        "/api/v1/mechanic/spare-parts",
                        json={
                            "name": "Front Wing Stay Rod",
                            "part_number": "FW-ROD-01",
                            "part_key": "front_wing",
                            "quantity": 5,
                            "low_stock_threshold": 2,
                        },
                    )
                    assert r_sp.status_code == 201
                    sp_id = r_sp.json()["spare_part_id"]

                    # Create template referencing part & 2 steps
                    r_tpl = await client.post(
                        "/api/v1/mechanic/templates",
                        json={
                            "name": "Front Wing Stay Swap",
                            "part_key": "front_wing",
                            "estimated_minutes": 25,
                            "steps": [
                                "Remove damaged stay rod",
                                "Install and torque new stay rod",
                            ],
                            "default_parts": [{"spare_part_id": sp_id, "quantity_planned": 1}],
                        },
                    )
                    assert r_tpl.status_code == 201
                    tpl_id = r_tpl.json()["template_id"]

                    # Blueprint shows matching_templates and matching_spare_parts for front_wing
                    r_bp = await client.get("/api/v1/mechanic/vehicles/veh-a1/blueprint")
                    assert r_bp.status_code == 200
                    fw_part = next(p for p in r_bp.json()["parts"] if p["part_key"] == "front_wing")
                    assert [t["template_id"] for t in fw_part["matching_templates"]] == [tpl_id]
                    assert [s["spare_part_id"] for s in fw_part["matching_spare_parts"]] == [sp_id]

                    # Schedule work order using template
                    future_iso = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
                    r_sched = await client.post(
                        "/api/v1/mechanic/maintenance",
                        json={
                            "vehicle_id": "veh-a1",
                            "component_id": "comp-fw-a1",
                            "maintenance_date": future_iso,
                            "description": "Scheduled wing stay swap",
                            "source_template_id": tpl_id,
                            "planned_parts": [{"spare_part_id": sp_id, "quantity_planned": 1}],
                        },
                    )
                    assert r_sched.status_code == 201
                    maint = r_sched.json()
                    maint_id = maint["maintenance_id"]
                    assert maint["source_template_name"] == "Front Wing Stay Swap"
                    assert maint["checklist_total_count"] == 2
                    assert maint["checklist_done_count"] == 0
                    step1_id = maint["checklist_items"][0]["checklist_item_id"]

                    # Edit template steps AFTER scheduling -> existing work order stays isolated at 2 original steps!
                    r_edit_tpl = await client.patch(
                        f"/api/v1/mechanic/templates/{tpl_id}",
                        json={
                            "name": "Front Wing Stay Swap",
                            "part_key": "front_wing",
                            "steps": ["Completely different edited step A", "Edited step B", "Edited step C"],
                            "default_parts": [],
                        },
                    )
                    assert r_edit_tpl.status_code == 200
                    r_detail = await client.get(f"/api/v1/mechanic/maintenance/{maint_id}")
                    assert r_detail.status_code == 200
                    assert [i["text"] for i in r_detail.json()["checklist_items"]] == [
                        "Remove damaged stay rod",
                        "Install and torque new stay rod",
                    ]

                    # Toggle step 1 -> records who & when
                    r_tick = await client.patch(
                        f"/api/v1/mechanic/maintenance/{maint_id}/checklist/{step1_id}",
                        json={"done": True},
                    )
                    assert r_tick.status_code == 200
                    assert r_tick.json()["done"] is True
                    assert r_tick.json()["done_by_name"] == "Lead Mechanic A"
                    assert r_tick.json()["done_at"] is not None

                    # Untick works too
                    r_untick = await client.patch(
                        f"/api/v1/mechanic/maintenance/{maint_id}/checklist/{step1_id}",
                        json={"done": False},
                    )
                    assert r_untick.status_code == 200
                    assert r_untick.json()["done"] is False
                    assert r_untick.json()["done_at"] is None

                    # Re-tick step 1, leave step 2 unticked
                    await client.patch(
                        f"/api/v1/mechanic/maintenance/{maint_id}/checklist/{step1_id}",
                        json={"done": True},
                    )

                    # Complete without confirming unticked note -> 409 UNTICKED_CHECKLIST, parts NOT deducted
                    r_comp_warn = await client.patch(
                        f"/api/v1/mechanic/maintenance/{maint_id}",
                        json={"status": "completed"},
                    )
                    assert r_comp_warn.status_code == 409
                    warn_detail = r_comp_warn.json()["detail"]
                    assert warn_detail["code"] == "UNTICKED_CHECKLIST"
                    assert warn_detail["unticked_count"] == 1
                    assert warn_detail["unticked_items"][0]["position"] == 2

                    # Stock still 5
                    r_sp_check = await client.get("/api/v1/mechanic/spare-parts")
                    assert r_sp_check.json()[0]["quantity"] == 5

                    # Complete with audited unticked checklist note -> succeeds AND deducts planned part (5 -> 4)
                    r_comp_ok = await client.patch(
                        f"/api/v1/mechanic/maintenance/{maint_id}",
                        json={
                            "status": "completed",
                            "complete_with_unticked_checklist": True,
                            "unticked_checklist_note": "Torque inspected by pit chief separately",
                        },
                    )
                    assert r_comp_ok.status_code == 200
                    assert r_comp_ok.json()["status"] == "completed"

                    r_sp_after = await client.get("/api/v1/mechanic/spare-parts")
                    assert r_sp_after.json()[0]["quantity"] == 4

                    # Toggling checklist after completion is rejected (400)
                    r_post_toggle = await client.patch(
                        f"/api/v1/mechanic/maintenance/{maint_id}/checklist/{step1_id}",
                        json={"done": False},
                    )
                    assert r_post_toggle.status_code == 400

                    # Verify AuditLog captured unticked override note & checklist toggle
                    async with SessionLocal() as s:
                        logs = (
                            await s.execute(select(AuditLog).order_by(AuditLog.created_at.desc()))
                        ).scalars().all()
                        actions = [l.action for l in logs]
                        assert "maintenance_checklist_item_toggled" in actions
                        assert "maintenance_completed_with_unticked_checklist" in actions
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_phase_b_rbac_admin_denied_and_cross_team_isolation(tmp_path):
    from app.api.v1.endpoints.auth import _get_current_user

    engine, SessionLocal = await _setup_sqlite_app_db(tmp_path)

    async with SessionLocal() as s:
        s.add(
            MaintenanceTemplate(
                template_id="tpl-team-b",
                team_id="team-b",
                name="Team B Secret Procedure",
                active=True,
            )
        )
        await s.commit()

    admin_user = SimpleNamespace(
        user_id="u-admin", email="admin@a.team", role_id="r-admin", team_id=None
    )
    mech_user = SimpleNamespace(
        user_id="u-mech-a", email="mech@a.team", role_id="r-mech", team_id="team-a"
    )

    async def override_db():
        async with SessionLocal() as s:
            yield s

    app.dependency_overrides[get_db] = override_db

    try:
        # 1. Administrator denied (403) even with global permissions
        app.dependency_overrides[_get_current_user] = lambda: admin_user
        with patch.object(rbac_cache, "has_permission", return_value=True):
            with patch.object(rbac_cache, "get_role_id_by_name", return_value="r-mech"):
                transport = httpx.ASGITransport(app=app)
                async with httpx.AsyncClient(
                    transport=transport,
                    base_url="http://test",
                    cookies={"ridss_csrf_token": "testcsrf"},
                    headers={"X-CSRF-Token": "testcsrf"},
                ) as client:
                    assert (await client.get("/api/v1/mechanic/templates")).status_code == 403
                    assert (
                        await client.post(
                            "/api/v1/mechanic/templates",
                            json={"name": "Admin Probe", "steps": ["Check step"]},
                        )
                    ).status_code == 403
                    assert (
                        await client.patch(
                            "/api/v1/mechanic/maintenance/m-any/checklist/c-any",
                            json={"done": True},
                        )
                    ).status_code == 403

        # 2. Mechanic A cannot view/duplicate/archive Team B template (404)
        app.dependency_overrides[_get_current_user] = lambda: mech_user
        with patch.object(rbac_cache, "has_permission", return_value=True):
            with patch.object(rbac_cache, "get_role_id_by_name", return_value="r-mech"):
                transport = httpx.ASGITransport(app=app)
                async with httpx.AsyncClient(
                    transport=transport,
                    base_url="http://test",
                    cookies={"ridss_csrf_token": "testcsrf"},
                    headers={"X-CSRF-Token": "testcsrf"},
                ) as client:
                    list_res = await client.get("/api/v1/mechanic/templates?include_archived=true")
                    assert list_res.status_code == 200
                    assert all(t["template_id"] != "tpl-team-b" for t in list_res.json())

                    assert (
                        await client.post("/api/v1/mechanic/templates/tpl-team-b/duplicate")
                    ).status_code == 403
                    assert (
                        await client.post("/api/v1/mechanic/templates/tpl-team-b/archive")
                    ).status_code == 403
                    assert (
                        await client.post("/api/v1/mechanic/templates/tpl-unknown-999/archive")
                    ).status_code == 404
    finally:
        await engine.dispose()


def test_migration_0017_idempotent_on_sqlite(tmp_path):
    """Verify migration 0017 upgrade runs cleanly twice without error."""
    from alembic.operations import Operations
    from alembic.runtime.migration import MigrationContext

    mig = _load_migration_0017()
    db_file = tmp_path / "mig_0017_idem.db"
    sync_engine = create_engine(f"sqlite:///{db_file}")

    with sync_engine.begin() as conn:
        conn.execute(text("CREATE TABLE roles (role_id VARCHAR PRIMARY KEY, role_name VARCHAR)"))
        conn.execute(
            text(
                "CREATE TABLE permissions (permission_id VARCHAR PRIMARY KEY, permission_key VARCHAR UNIQUE, description VARCHAR, module VARCHAR)"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE role_permissions (id VARCHAR PRIMARY KEY, role_id VARCHAR, permission_id VARCHAR)"
            )
        )
        conn.execute(text("CREATE TABLE teams (team_id VARCHAR PRIMARY KEY)"))
        conn.execute(text("CREATE TABLE users (user_id VARCHAR PRIMARY KEY)"))
        conn.execute(
            text(
                "CREATE TABLE spare_parts (spare_part_id VARCHAR PRIMARY KEY, team_id VARCHAR)"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE maintenances (maintenance_id VARCHAR PRIMARY KEY, vehicle_id VARCHAR)"
            )
        )
        conn.execute(text("INSERT INTO roles VALUES ('r-mech', 'Mechanic')"))
        conn.execute(text("INSERT INTO roles VALUES ('r-admin', 'Administrator')"))

        # Run twice via Alembic Operations proxy (testing DDL guards + permission seed idempotency)
        for _ in range(2):
            ctx = MigrationContext.configure(conn)
            op_proxy = Operations(ctx)
            mig.op = op_proxy
            mig.upgrade()

        perms = conn.execute(
            text("SELECT permission_key, module FROM permissions WHERE permission_key = 'maintenance_templates:manage'")
        ).fetchall()
        assert len(perms) == 1
        assert perms[0] == ("maintenance_templates:manage", "maintenance_templates")

        mech_rp = conn.execute(
            text("SELECT COUNT(*) FROM role_permissions WHERE role_id = 'r-mech'")
        ).scalar()
        admin_rp = conn.execute(
            text("SELECT COUNT(*) FROM role_permissions WHERE role_id = 'r-admin'")
        ).scalar()
        assert mech_rp == 1
        assert admin_rp == 0
    sync_engine.dispose()
