import os
import sys
from datetime import datetime, timezone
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
from app.models.audit import AuditLog
from app.models.base import Base
from app.models.role import Role
from app.models.user import User


@pytest.fixture(autouse=True)
def clear_overrides():
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()


@pytest.mark.asyncio
async def test_audit_logs_ist_bounds_and_csv_z_timestamps(tmp_path):
    from app.api.v1.endpoints.auth import _get_current_user

    db_file = tmp_path / "audit_tz_test.db"
    engine = create_async_engine(f"sqlite+aiosqlite:///{db_file}", connect_args={"timeout": 30})
    async with engine.begin() as conn:
        await conn.run_sync(Base.metadata.create_all)

    SessionLocal = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)

    async with SessionLocal() as s:
        s.add_all(
            [
                Role(role_id="r-admin", role_name="Administrator", description="Admin"),
                User(
                    user_id="u-admin",
                    email="admin@a.team",
                    password_hash="x",
                    full_name="Admin User",
                    role_id="r-admin",
                    team_id=None,
                    status="active",
                ),
                # 00:30 IST on 5 Dec 2026
                AuditLog(
                    log_id="log-ist-early",
                    user_id="u-admin",
                    action="AUDIT_EARLY_IST",
                    entity_type="User",
                    entity_id="u-1",
                    created_at=datetime(2026, 12, 4, 19, 0, 0, tzinfo=timezone.utc),
                ),
                # 23:30 IST on 5 Dec 2026
                AuditLog(
                    log_id="log-ist-late",
                    user_id="u-admin",
                    action="AUDIT_LATE_IST",
                    entity_type="User",
                    entity_id="u-2",
                    created_at=datetime(2026, 12, 5, 18, 0, 0, tzinfo=timezone.utc),
                ),
            ]
        )
        await s.commit()

    admin_user = SimpleNamespace(
        user_id="u-admin", email="admin@a.team", role_id="r-admin", team_id=None
    )

    async def override_db():
        async with SessionLocal() as s:
            yield s

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[_get_current_user] = lambda: admin_user

    # IST 5 Dec bounds: 2026-12-04T18:30:00.000Z .. 2026-12-05T18:29:59.999Z
    ist_dec5_from = "2026-12-04T18:30:00.000Z"
    ist_dec5_to = "2026-12-05T18:29:59.999Z"
    # IST 4 Dec bounds: 2026-12-03T18:30:00.000Z .. 2026-12-04T18:29:59.999Z
    ist_dec4_from = "2026-12-03T18:30:00.000Z"
    ist_dec4_to = "2026-12-04T18:29:59.999Z"

    try:
        with patch.object(rbac_cache, "has_permission", return_value=True):
            transport = httpx.ASGITransport(app=app)
            async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
                r5 = await client.get(
                    "/api/v1/audit-logs",
                    params={"date_from": ist_dec5_from, "date_to": ist_dec5_to},
                )
                assert r5.status_code == 200
                ids_5 = {row["log_id"] for row in r5.json()}
                assert ids_5 == {"log-ist-early", "log-ist-late"}

                r4 = await client.get(
                    "/api/v1/audit-logs",
                    params={"date_from": ist_dec4_from, "date_to": ist_dec4_to},
                )
                assert r4.status_code == 200
                assert r4.json() == []

                r_csv = await client.get(
                    "/api/v1/audit-logs/export",
                    params={"date_from": ist_dec5_from, "date_to": ist_dec5_to},
                )
                assert r_csv.status_code == 200
                csv_text = r_csv.text
                assert "2026-12-04T19:00:00Z" in csv_text
                assert "2026-12-05T18:00:00Z" in csv_text
    finally:
        await engine.dispose()
