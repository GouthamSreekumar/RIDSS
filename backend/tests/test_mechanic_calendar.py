import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import httpx
import pytest
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.rbac import rbac_cache
from app.db.session import get_db
from app.main import app
from app.models.audit import AuditLog
from app.models.base import Base
from app.models.component_maintenance import Component, Maintenance
from app.models.race_circuit import Circuit, Race
from app.models.role import Role
from app.models.spare_part import MaintenancePartUsage, SparePart
from app.models.team import Team
from app.models.user import User
from app.models.vehicle import Vehicle


@pytest.fixture(autouse=True)
def clear_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


async def _setup_sqlite_app_db(tmp_path: Path):
    db_file = tmp_path / "phase_c_test.db"
    engine = create_async_engine(
        f"sqlite+aiosqlite:///{db_file}",
        connect_args={"timeout": 30},
    )
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    now = datetime.now(timezone.utc)
    yesterday = now - timedelta(days=1)
    tomorrow = now + timedelta(days=2)
    three_days = now + timedelta(days=3)

    async with SessionLocal() as s:
        s.add_all(
            [
                Role(role_id="r-mech", role_name="Mechanic", description="Mechanic"),
                Role(role_id="r-admin", role_name="Administrator", description="Admin"),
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
                Vehicle(
                    vehicle_id="veh-b1",
                    team_id="team-b",
                    chassis="SF24-99",
                    engine="Ferrari",
                    status="ready",
                ),
                Component(
                    component_id="comp-fw-a1",
                    vehicle_id="veh-a1",
                    component_name="Front Wing",
                    part_key="front_wing",
                    status="good",
                ),
                Component(
                    component_id="comp-gbx-a1",
                    vehicle_id="veh-a1",
                    component_name="8-Speed Gearbox",
                    part_key="gearbox",
                    status="needs_attention",
                ),
                SparePart(
                    spare_part_id="sp-short",
                    team_id="team-a",
                    name="Titanium Seal",
                    part_key="gearbox",
                    quantity=1,
                    low_stock_threshold=2,
                    active=True,
                ),
                # Overdue scheduled item (yesterday, not completed)
                Maintenance(
                    maintenance_id="m-overdue",
                    vehicle_id="veh-a1",
                    component_id="comp-gbx-a1",
                    mechanic_id="u-mech-a",
                    maintenance_date=yesterday,
                    description="Gearbox oil seal change",
                    status="scheduled",
                ),
                MaintenancePartUsage(
                    usage_id="pu-1",
                    maintenance_id="m-overdue",
                    spare_part_id="sp-short",
                    quantity_planned=3,
                ),
                # Future in_progress item
                Maintenance(
                    maintenance_id="m-wip",
                    vehicle_id="veh-a1",
                    component_id="comp-fw-a1",
                    mechanic_id="u-mech-a",
                    maintenance_date=tomorrow,
                    description="Front wing flap inspection",
                    status="in_progress",
                ),
                # Past completed item (must NOT be flagged overdue!)
                Maintenance(
                    maintenance_id="m-done",
                    vehicle_id="veh-a1",
                    component_id="comp-fw-a1",
                    mechanic_id="u-mech-a",
                    maintenance_date=yesterday - timedelta(days=1),
                    description="Completed wing endplate service",
                    status="completed",
                ),
                # Cross-team maintenance
                Maintenance(
                    maintenance_id="m-team-b",
                    vehicle_id="veh-b1",
                    mechanic_id="u-mech-a",
                    maintenance_date=three_days,
                    description="Team B secret task",
                    status="scheduled",
                ),
                Circuit(
                    circuit_id="circ-1",
                    circuit_name="Yas Marina Circuit",
                    country="UAE",
                    length=5.281,
                ),
                Race(
                    race_id="race-1",
                    race_name="Abu Dhabi Grand Prix",
                    circuit_id="circ-1",
                    race_date=three_days,
                    season=2026,
                ),
            ]
        )
        await s.commit()

    return engine, SessionLocal


@pytest.mark.asyncio
async def test_calendar_filters_overdue_short_parts_races_and_reschedule(tmp_path):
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

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[_get_current_user] = lambda: mech_user

    now = datetime.now(timezone.utc)
    start_str = (now - timedelta(days=5)).date().isoformat()
    end_str = (now + timedelta(days=10)).date().isoformat()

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
                    # 1. Full window calendar query
                    r_cal = await client.get(
                        f"/api/v1/mechanic/calendar?start={start_str}&end={end_str}"
                    )
                    assert r_cal.status_code == 200
                    body = r_cal.json()
                    assert body["summary"]["total_in_range"] == 3
                    assert body["summary"]["scheduled_count"] == 1
                    assert body["summary"]["in_progress_count"] == 1
                    assert body["summary"]["completed_count"] == 1
                    assert body["summary"]["overdue_count"] == 1
                    assert body["summary"]["short_parts_count"] == 1
                    assert [r["race_name"] for r in body["race_events"]] == ["Abu Dhabi Grand Prix"]
                    race_ev_date = body["race_events"][0]["event_date"]
                    assert "T" in race_ev_date and race_ev_date.endswith("Z")

                    ids = [i["maintenance_id"] for i in body["items"]]
                    assert "m-team-b" not in ids
                    overdue_item = next(i for i in body["items"] if i["maintenance_id"] == "m-overdue")
                    assert overdue_item["is_overdue"] is True
                    assert overdue_item["has_short_parts"] is True
                    done_item = next(i for i in body["items"] if i["maintenance_id"] == "m-done")
                    assert done_item["is_overdue"] is False

                    # 2. Status=overdue & part_key=front_wing filters
                    r_over = await client.get(
                        f"/api/v1/mechanic/calendar?start={start_str}&end={end_str}&status=overdue"
                    )
                    assert r_over.status_code == 200
                    assert [i["maintenance_id"] for i in r_over.json()["items"]] == ["m-overdue"]

                    r_fw = await client.get(
                        f"/api/v1/mechanic/calendar?start={start_str}&end={end_str}&part_key=front_wing"
                    )
                    assert r_fw.status_code == 200
                    assert {i["maintenance_id"] for i in r_fw.json()["items"]} == {"m-wip", "m-done"}

                    # 3. Invalid range / bad part_key return 422
                    assert (
                        await client.get(
                            f"/api/v1/mechanic/calendar?start={end_str}&end={start_str}"
                        )
                    ).status_code == 422
                    assert (
                        await client.get("/api/v1/mechanic/calendar?part_key=invalid_part")
                    ).status_code == 422

                    # 4. Reschedule validation & success + audit log
                    past_iso = (now - timedelta(days=1)).isoformat()
                    assert (
                        await client.patch(
                            "/api/v1/mechanic/maintenance/m-overdue/reschedule",
                            json={"maintenance_date": past_iso},
                        )
                    ).status_code == 422

                    future_iso = (now + timedelta(days=4)).isoformat()
                    # Completed work order cannot be rescheduled -> 400
                    assert (
                        await client.patch(
                            "/api/v1/mechanic/maintenance/m-done/reschedule",
                            json={"maintenance_date": future_iso},
                        )
                    ).status_code == 400

                    # Reschedule m-overdue to future -> no longer overdue, audit log written
                    r_resched = await client.patch(
                        "/api/v1/mechanic/maintenance/m-overdue/reschedule",
                        json={
                            "maintenance_date": future_iso,
                            "description": "  Gearbox seal replacement (rescheduled)  ",
                        },
                    )
                    assert r_resched.status_code == 200
                    resched_item = r_resched.json()
                    assert resched_item["is_overdue"] is False
                    assert resched_item["description"] == "Gearbox seal replacement (rescheduled)"

                    async with SessionLocal() as s:
                        logs = (
                            await s.execute(select(AuditLog).order_by(AuditLog.created_at.desc()))
                        ).scalars().all()
                        assert any(l.action == "maintenance_rescheduled" for l in logs)
    finally:
        await engine.dispose()


@pytest.mark.asyncio
async def test_phase_c_rbac_and_cross_team_isolation(tmp_path):
    from app.api.v1.endpoints.auth import _get_current_user

    engine, SessionLocal = await _setup_sqlite_app_db(tmp_path)
    admin_user = SimpleNamespace(
        user_id="u-admin", email="admin@a.team", role_id="r-admin", team_id=None
    )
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

    app.dependency_overrides[get_db] = override_db
    future_iso = (datetime.now(timezone.utc) + timedelta(days=2)).isoformat()

    try:
        # Administrator receives 403 on calendar & reschedule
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
                    assert (await client.get("/api/v1/mechanic/calendar")).status_code == 403
                    assert (
                        await client.patch(
                            "/api/v1/mechanic/maintenance/m-wip/reschedule",
                            json={"maintenance_date": future_iso},
                        )
                    ).status_code == 403

        # Mechanic A gets 403 on cross-team vehicle/maintenance and 404 on unknown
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
                    assert (
                        await client.get("/api/v1/mechanic/calendar?vehicle_id=veh-b1")
                    ).status_code == 403
                    assert (
                        await client.get("/api/v1/mechanic/calendar?vehicle_id=veh-unknown")
                    ).status_code == 404
                    assert (
                        await client.patch(
                            "/api/v1/mechanic/maintenance/m-team-b/reschedule",
                            json={"maintenance_date": future_iso},
                        )
                    ).status_code == 403
                    assert (
                        await client.patch(
                            "/api/v1/mechanic/maintenance/m-unknown/reschedule",
                            json={"maintenance_date": future_iso},
                        )
                    ).status_code == 404
    finally:
        await engine.dispose()
