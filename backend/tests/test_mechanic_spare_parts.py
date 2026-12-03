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
from app.models.component_maintenance import Maintenance, MaintenanceStatus
from app.models.role import Role
from app.models.spare_part import MaintenancePartUsage, SparePart, StockMovement
from app.models.team import Team
from app.models.user import User
from app.models.vehicle import Vehicle
from app.services.spare_parts_service import apply_stock_movement


def _load_migration_0016():
    mig_path = (
        Path(__file__).resolve().parent.parent
        / "alembic"
        / "versions"
        / "0016_mechanic_spare_parts.py"
    )
    spec = importlib.util.spec_from_file_location("mig_0016", mig_path)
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
    db_file = tmp_path / "phase_a_test.db"
    engine = create_async_engine(
        f"sqlite+aiosqlite:///{db_file}",
        connect_args={"timeout": 30},
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with SessionLocal() as s:
        s.add_all([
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
        ])
        await s.commit()

    return engine, SessionLocal


@pytest.mark.asyncio
async def test_stock_movements_atomic_negative_rejection_and_threshold_edge(tmp_path):
    from app.api.v1.endpoints.auth import _get_current_user

    engine, SessionLocal = await _setup_sqlite_app_db(tmp_path)
    mech_user = SimpleNamespace(
        user_id="u-mech-a", email="mech@a.team", role_id="r-mech", team_id="team-a"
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
                    # 1. Create part with initial qty 3, threshold 3 -> equal counts as low stock!
                    r_create = await client.post(
                        "/api/v1/mechanic/spare-parts",
                        json={
                            "name": "  Brake Caliper Kit  ",
                            "part_number": "BC-001",
                            "part_key": "brake_fl",
                            "quantity": 3,
                            "low_stock_threshold": 3,
                            "supplier": "Brembo",
                        },
                    )
                    assert r_create.status_code == 201
                    part = r_create.json()
                    sp_id = part["spare_part_id"]
                    assert part["name"] == "Brake Caliper Kit"
                    assert part["quantity"] == 3
                    assert part["is_low_stock"] is True

                    # Low-stock filter includes quantity == threshold
                    r_low = await client.get("/api/v1/mechanic/spare-parts?low_stock_only=true")
                    assert r_low.status_code == 200
                    assert [p["spare_part_id"] for p in r_low.json()] == [sp_id]

                    # 2. Receive +2 -> qty 5 -> no longer low stock
                    r_recv = await client.post(
                        f"/api/v1/mechanic/spare-parts/{sp_id}/receive",
                        json={"quantity": 2, "note": "Trackside crate"},
                    )
                    assert r_recv.status_code == 200
                    assert r_recv.json()["quantity"] == 5
                    assert r_recv.json()["is_low_stock"] is False

                    # 3. Adjust -10 -> rejected (negative stock)
                    r_neg = await client.post(
                        f"/api/v1/mechanic/spare-parts/{sp_id}/adjust",
                        json={"delta": -10, "reason": "adjustment", "note": "Overshoot attempt"},
                    )
                    assert r_neg.status_code == 400

                    # 4. Adjust -2 -> succeeds -> back to qty 3 == threshold (low again)
                    r_adj = await client.post(
                        f"/api/v1/mechanic/spare-parts/{sp_id}/adjust",
                        json={"delta": -2, "reason": "correction", "note": "Count audit"},
                    )
                    assert r_adj.status_code == 200
                    assert r_adj.json()["quantity"] == 3
                    assert r_adj.json()["is_low_stock"] is True

                    # 5. Movement ledger contains exact 3 movements: +3, +2, -2
                    r_mvs = await client.get(f"/api/v1/mechanic/spare-parts/{sp_id}/movements")
                    assert r_mvs.status_code == 200
                    mvs = r_mvs.json()
                    assert len(mvs) == 3
                    assert sum(m["delta"] for m in mvs) == 3

                    # 6. Duplicate part number rejected (case-insensitive) + control chars rejected
                    r_dup = await client.post(
                        "/api/v1/mechanic/spare-parts",
                        json={"name": "Dup Kit", "part_number": "bc-001", "quantity": 0, "low_stock_threshold": 1},
                    )
                    assert r_dup.status_code == 409

                    r_ctrl = await client.post(
                        "/api/v1/mechanic/spare-parts",
                        json={"name": "Bad\x07Name", "quantity": 0, "low_stock_threshold": 0},
                    )
                    assert r_ctrl.status_code == 422

                    # 7. Archive hides from default list, restore brings back
                    r_arch = await client.post(f"/api/v1/mechanic/spare-parts/{sp_id}/archive")
                    assert r_arch.status_code == 200 and r_arch.json()["active"] is False
                    assert await client.get("/api/v1/mechanic/spare-parts").json() == [] if False else len(
                        (await client.get("/api/v1/mechanic/spare-parts")).json()
                    ) == 0
                    r_rest = await client.post(f"/api/v1/mechanic/spare-parts/{sp_id}/restore")
                    assert r_rest.status_code == 200 and r_rest.json()["active"] is True
                    assert len((await client.get("/api/v1/mechanic/spare-parts")).json()) == 1
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_concurrent_deduction_cannot_oversell(tmp_path):
    engine, SessionLocal = await _setup_sqlite_app_db(tmp_path)
    try:
        sp_id = "part-conc-1"
        async with SessionLocal() as s:
            s.add(
                SparePart(
                    spare_part_id=sp_id,
                    team_id="team-a",
                    name="Titanium Wheel Nut",
                    quantity=4,
                    low_stock_threshold=1,
                    active=True,
                )
            )
            await s.commit()

        async def try_deduct():
            async with SessionLocal() as s:
                try:
                    await apply_stock_movement(
                        s,
                        spare_part_id=sp_id,
                        team_id="team-a",
                        delta=-3,
                        reason="used_in_maintenance",
                        user_id="u-mech-a",
                        note="Concurrent pit service",
                    )
                    await s.commit()
                    return "ok"
                except Exception:
                    await s.rollback()
                    return "blocked"

        results = await asyncio.gather(try_deduct(), try_deduct())
        assert sorted(results) == ["blocked", "ok"]

        async with SessionLocal() as s:
            part = (await s.execute(select(SparePart).where(SparePart.spare_part_id == sp_id))).scalar_one()
            assert part.quantity == 1
            mvs = (await s.execute(select(StockMovement).where(StockMovement.spare_part_id == sp_id))).scalars().all()
            assert len(mvs) == 1
            assert mvs[0].delta == -3
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_completion_deducts_exact_planned_parts_and_shortage_override_audited(tmp_path):
    from app.api.v1.endpoints.auth import _get_current_user

    engine, SessionLocal = await _setup_sqlite_app_db(tmp_path)
    mech_user = SimpleNamespace(
        user_id="u-mech-a", email="mech@a.team", role_id="r-mech", team_id="team-a"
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
                    # Create part with qty 2
                    p_res = await client.post(
                        "/api/v1/mechanic/spare-parts",
                        json={"name": "Endplate Bolt Kit", "quantity": 2, "low_stock_threshold": 1},
                    )
                    sp_id = p_res.json()["spare_part_id"]

                    future_dt = (datetime.now(timezone.utc) + timedelta(days=1)).isoformat()
                    past_dt = (datetime.now(timezone.utc) - timedelta(days=2)).isoformat()

                    # Past date rejected unless log_as_completed=True
                    r_past = await client.post(
                        "/api/v1/mechanic/maintenance",
                        json={
                            "vehicle_id": "veh-a1",
                            "maintenance_date": past_dt,
                            "description": "Past inspection",
                        },
                    )
                    assert r_past.status_code == 422

                    # Schedule with 2 planned -> stock NOT deducted yet
                    r_sched1 = await client.post(
                        "/api/v1/mechanic/maintenance",
                        json={
                            "vehicle_id": "veh-a1",
                            "maintenance_date": future_dt,
                            "description": "Front wing endplate fitment",
                            "planned_parts": [{"spare_part_id": sp_id, "quantity_planned": 2}],
                        },
                    )
                    assert r_sched1.status_code == 201
                    m1_id = r_sched1.json()["maintenance_id"]

                    # Stock is still 2 before completion
                    parts_now = (await client.get("/api/v1/mechanic/spare-parts")).json()
                    assert parts_now[0]["quantity"] == 2

                    # Complete m1 -> deducts exact 2 units (stock -> 0)
                    r_comp1 = await client.patch(
                        f"/api/v1/mechanic/maintenance/{m1_id}",
                        json={"status": "completed"},
                    )
                    assert r_comp1.status_code == 200
                    assert (await client.get("/api/v1/mechanic/spare-parts")).json()[0]["quantity"] == 0

                    # Idempotent re-PATCH completed does not re-deduct or fail
                    r_comp1_again = await client.patch(
                        f"/api/v1/mechanic/maintenance/{m1_id}",
                        json={"status": "completed"},
                    )
                    assert r_comp1_again.status_code == 200

                    # Schedule second work order needing 3 units while stock is 0
                    r_sched2 = await client.post(
                        "/api/v1/mechanic/maintenance",
                        json={
                            "vehicle_id": "veh-a1",
                            "maintenance_date": future_dt,
                            "description": "Urgent endplate repair",
                            "planned_parts": [{"spare_part_id": sp_id, "quantity_planned": 3}],
                        },
                    )
                    assert r_sched2.status_code == 201
                    m2_id = r_sched2.json()["maintenance_id"]

                    # Completion blocked cleanly with 409 listing short parts
                    r_block = await client.patch(
                        f"/api/v1/mechanic/maintenance/{m2_id}",
                        json={"status": "completed"},
                    )
                    assert r_block.status_code == 409
                    err_detail = r_block.json()["detail"]
                    assert err_detail["code"] == "INSUFFICIENT_STOCK"
                    assert err_detail["short_parts"][0]["shortfall"] == 3

                    # Override without reason rejected 422
                    r_ov_no_reason = await client.patch(
                        f"/api/v1/mechanic/maintenance/{m2_id}",
                        json={"status": "completed", "override_without_parts": True},
                    )
                    assert r_ov_no_reason.status_code == 422

                    # Override with reason succeeds & writes AuditLog
                    r_ov_ok = await client.patch(
                        f"/api/v1/mechanic/maintenance/{m2_id}",
                        json={
                            "status": "completed",
                            "override_without_parts": True,
                            "override_reason": "Used refurbished wing kit from freight box",
                        },
                    )
                    assert r_ov_ok.status_code == 200
                    assert r_ov_ok.json()["status"] == "completed"

                    async with SessionLocal() as s:
                        logs = (
                            await s.execute(
                                select(AuditLog).where(AuditLog.action == "maintenance_completed_without_parts")
                            )
                        ).scalars().all()
                        assert len(logs) == 1
                        assert "refurbished wing kit" in (logs[0].details or "")
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_phase_a_rbac_blocks_admin_and_cross_team_returns_403_404(tmp_path):
    from app.api.v1.endpoints.auth import _get_current_user

    engine, SessionLocal = await _setup_sqlite_app_db(tmp_path)
    async with SessionLocal() as s:
        s.add(
            SparePart(
                spare_part_id="sp-team-b",
                team_id="team-b",
                name="Ferrari Floor Stay",
                quantity=5,
                low_stock_threshold=1,
                active=True,
            )
        )
        await s.commit()

    state = {
        "user": SimpleNamespace(
            user_id="u-admin", email="admin@a.team", role_id="r-admin", team_id=None
        )
    }

    async def override_db():
        async with SessionLocal() as s:
            yield s

    async def override_user():
        return state["user"]

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[_get_current_user] = override_user

    def role_id_lookup(name):
        return {"Mechanic": "r-mech", "Administrator": "r-admin"}.get(name)

    try:
        with patch.object(rbac_cache, "has_permission", return_value=True):
            with patch.object(rbac_cache, "get_role_id_by_name", side_effect=role_id_lookup):
                transport = httpx.ASGITransport(app=app)
                async with httpx.AsyncClient(
                    transport=transport,
                    base_url="http://test",
                    cookies={"ridss_csrf_token": "testcsrf"},
                    headers={"X-CSRF-Token": "testcsrf"},
                ) as client:
                    # 1. Administrator receives 403 even if permission check passed
                    r_admin = await client.get("/api/v1/mechanic/spare-parts")
                    assert r_admin.status_code == 403

                    # 2. Team-A Mechanic receives 403 for Team-B spare part & 404 for unknown
                    state["user"] = SimpleNamespace(
                        user_id="u-mech-a", email="mech@a.team", role_id="r-mech", team_id="team-a"
                    )
                    assert (await client.post("/api/v1/mechanic/spare-parts/sp-team-b/archive")).status_code == 403
                    assert (await client.post("/api/v1/mechanic/spare-parts/missing-id/archive")).status_code == 404
    finally:
        await engine.dispose()


def test_migration_0016_is_idempotent():
    from alembic.migration import MigrationContext
    from alembic.operations import Operations

    mig = _load_migration_0016()
    engine = create_engine("sqlite:///:memory:")
    with engine.begin() as conn:
        conn.execute(text("CREATE TABLE teams (team_id TEXT PRIMARY KEY)"))
        conn.execute(text("CREATE TABLE users (user_id TEXT PRIMARY KEY)"))
        conn.execute(text("CREATE TABLE maintenances (maintenance_id TEXT PRIMARY KEY)"))
        conn.execute(
            text("CREATE TABLE roles (role_id TEXT PRIMARY KEY, role_name TEXT NOT NULL)")
        )
        conn.execute(
            text(
                "CREATE TABLE permissions (permission_id TEXT PRIMARY KEY, permission_key TEXT NOT NULL, description TEXT, module TEXT NOT NULL)"
            )
        )
        conn.execute(
            text(
                "CREATE TABLE role_permissions (id TEXT PRIMARY KEY, role_id TEXT NOT NULL, permission_id TEXT NOT NULL)"
            )
        )
        conn.execute(text("INSERT INTO roles (role_id, role_name) VALUES ('r-m', 'Mechanic')"))

        # Must run cleanly twice without duplicates under Alembic Operations context
        mig.op = Operations(MigrationContext.configure(conn))
        mig.ensure_spare_parts_schema_and_rbac(conn)
        mig.ensure_spare_parts_schema_and_rbac(conn)

        perm_cnt = conn.execute(
            text("SELECT COUNT(*) FROM permissions WHERE permission_key = 'spare_parts:manage'")
        ).scalar()
        rp_cnt = conn.execute(text("SELECT COUNT(*) FROM role_permissions")).scalar()
        assert perm_cnt == 1
        assert rp_cnt == 1
