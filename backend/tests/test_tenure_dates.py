import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from types import SimpleNamespace
from unittest.mock import patch

import httpx
import pytest
from sqlalchemy.ext.asyncio import AsyncSession, async_sessionmaker, create_async_engine

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.rbac import rbac_cache
from app.db.session import get_db
from app.main import app
from app.models.base import Base
from app.models.driver import Driver
from app.models.role import Role
from app.models.team import Team
from app.models.user import User


@pytest.fixture(autouse=True)
def clear_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_tenure_team_since_utc_plus_14_tolerance_and_future_rejection(tmp_path):
    from app.api.v1.endpoints.auth import _get_current_user

    db_file = tmp_path / "tenure_tz_test.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_file}", connect_args={"timeout": 30})
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with SessionLocal() as s:
        s.add_all(
            [
                Role(role_id="r-tm", role_name="Team Manager", description="Manager"),
                Role(role_id="r-drv", role_name="Driver", description="Driver"),
                Team(team_id="team-a", team_name="Team Alpha", fastf1_team_name="Red Bull Racing"),
                User(
                    user_id="u-tm",
                    email="tm@a.team",
                    password_hash="x",
                    full_name="Team Manager A",
                    role_id="r-tm",
                    team_id="team-a",
                    status="active",
                ),
                User(
                    user_id="u-drv",
                    email="drv@a.team",
                    password_hash="x",
                    full_name="Driver One",
                    role_id="r-drv",
                    team_id="team-a",
                    status="active",
                ),
                Driver(
                    driver_id="drv-1",
                    user_id="u-drv",
                    driver_number=1,
                    nationality="Dutch",
                    is_active=True,
                ),
            ]
        )
        await s.commit()

    tm_user = SimpleNamespace(
        user_id="u-tm", email="tm@a.team", role_id="r-tm", team_id="team-a"
    )

    async def override_db():
        async with SessionLocal() as s:
            yield s

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[_get_current_user] = lambda: tm_user

    today_utc = datetime.now(timezone.utc).date()
    today_str = today_utc.isoformat()
    plus_one_str = (today_utc + timedelta(days=1)).isoformat()
    plus_two_str = (today_utc + timedelta(days=2)).isoformat()

    try:
        with patch.object(rbac_cache, "has_permission", return_value=True):
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(
                transport=transport,
                base_url="http://test",
                cookies={"ridss_csrf_token": "testcsrf"},
                headers={"X-CSRF-Token": "testcsrf"},
            ) as client:
                # Driver update: UTC today & UTC+1 accepted, UTC+2 rejected with field error
                r_drv_today = await client.patch(
                    "/api/v1/team-manager/drivers/drv-1",
                    json={"team_since": today_str},
                )
                assert r_drv_today.status_code == 200
                assert r_drv_today.json()["team_since"] == today_str

                r_drv_plus1 = await client.patch(
                    "/api/v1/team-manager/drivers/drv-1",
                    json={"team_since": plus_one_str},
                )
                assert r_drv_plus1.status_code == 200
                assert r_drv_plus1.json()["team_since"] == plus_one_str

                r_drv_plus2 = await client.patch(
                    "/api/v1/team-manager/drivers/drv-1",
                    json={"team_since": plus_two_str},
                )
                assert r_drv_plus2.status_code == 422
                detail = r_drv_plus2.json()["detail"]
                assert isinstance(detail, list) and detail[0]["loc"] == ["body", "team_since"]
                assert "future" in detail[0]["msg"].lower()

                # Staff update: UTC today & UTC+1 accepted, UTC+2 rejected with field error
                r_stf_today = await client.patch(
                    "/api/v1/team-manager/staff/u-drv",
                    json={"team_since": today_str},
                )
                assert r_stf_today.status_code == 200
                assert r_stf_today.json()["team_since"] == today_str

                r_stf_plus1 = await client.patch(
                    "/api/v1/team-manager/staff/u-drv",
                    json={"team_since": plus_one_str},
                )
                assert r_stf_plus1.status_code == 200
                assert r_stf_plus1.json()["team_since"] == plus_one_str

                r_stf_plus2 = await client.patch(
                    "/api/v1/team-manager/staff/u-drv",
                    json={"team_since": plus_two_str},
                )
                assert r_stf_plus2.status_code == 422
                stf_detail = r_stf_plus2.json()["detail"]
                assert isinstance(stf_detail, list) and stf_detail[0]["loc"] == ["body", "team_since"]
                assert "future" in stf_detail[0]["msg"].lower()
    finally:
        await engine.dispose()
