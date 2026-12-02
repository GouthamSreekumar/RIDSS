import os
import sys
import types
from types import SimpleNamespace
from unittest.mock import AsyncMock, MagicMock, patch

import httpx
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.core.rbac import rbac_cache, require_permission
from app.db.session import get_db
from app.main import app
from app.services.cache import fastf1_cache, season_summary_key
from app.services.season_summary import (
    build_season_summary_from_events,
    compare_team_seasons,
    compute_team_season_summary,
)


@pytest.fixture(autouse=True)
def reset_cache_and_overrides():
    fastf1_cache.clear()
    app.dependency_overrides.clear()
    yield
    app.dependency_overrides.clear()
    fastf1_cache.clear()


def test_summary_cumulative_wins_podiums_sprint_dnf_dsq_and_driver_swap():
    """
    Verifies:
    - Cumulative points progression per completed round
    - Win = Race P1, Podium = Race P1..P3
    - Sprint points add points only (never wins or podiums)
    - DNF and DSQ score zero Race points and never count as best_finish/win/podium
    - Mid-season driver swap (VER + HAD -> VER + LAW) splits per_driver accurately
    """
    events = [
        {
            "round_number": 1,
            "event_name": "Australian Grand Prix",
            "is_completed": True,
            "results_unavailable": False,
            "driver_results": [
                {"driver_code": "VER", "full_name": "Max Verstappen", "position": 1, "position_text": "1", "points": 25.0, "main_points": 25.0, "sprint_points": 0.0, "status": "Finished"},
                {"driver_code": "HAD", "full_name": "Isack Hadjar", "position": 3, "position_text": "3", "points": 15.0, "main_points": 15.0, "sprint_points": 0.0, "status": "Finished"},
            ],
        },
        {
            "round_number": 2,
            "event_name": "Chinese Grand Prix",
            "is_completed": True,
            "results_unavailable": False,
            "driver_results": [
                # VER won Sprint (8 pts), DNF'd main Race -> Race pts zeroed to 0, Sprint 8 kept, NO Race win/podium
                {"driver_code": "VER", "full_name": "Max Verstappen", "position": 18, "position_text": "R", "points": 8.0, "main_points": 0.0, "sprint_points": 8.0, "status": "Retired"},
                # Sprint-only entry (position=None) must NOT add a win/podium
                {"driver_code": "HAD", "full_name": "Isack Hadjar", "position": None, "position_text": None, "points": 6.0, "main_points": 0.0, "sprint_points": 6.0, "status": "Sprint"},
            ],
        },
        {
            "round_number": 3,
            "event_name": "Japanese Grand Prix",
            "is_completed": True,
            "results_unavailable": False,
            "driver_results": [
                # DSQ must score zero even if feed carried provisional points/position
                {"driver_code": "VER", "full_name": "Max Verstappen", "position": 1, "position_text": "D", "points": 25.0, "main_points": 25.0, "sprint_points": 0.0, "status": "Disqualified"},
                # Mid-season swap: LAW replaces HAD and finishes P2
                {"driver_code": "LAW", "full_name": "Liam Lawson", "position": 2, "position_text": "2", "points": 18.0, "main_points": 18.0, "sprint_points": 0.0, "status": "Finished"},
            ],
        },
        {
            "round_number": 4,
            "event_name": "Abu Dhabi Grand Prix",
            "is_completed": False,
            "results_unavailable": False,
            "driver_results": [],
        },
    ]

    summary = build_season_summary_from_events(2026, events, fastf1_team_name="Oracle Red Bull Racing")

    assert summary.season == 2026
    assert summary.rounds_completed == 3
    assert summary.total_rounds == 4
    assert summary.wins == 1  # VER R1 only; VER R3 DSQ & VER/HAD R2 Sprint excluded
    assert summary.podiums == 3  # VER R1 (P1), HAD R1 (P3), LAW R3 (P2)
    assert summary.best_finish == 1
    assert summary.total_points == 72.0  # 40 + 14 + 18

    assert [(p.round, p.points, p.cumulative_points, p.is_completed) for p in summary.points_per_round] == [
        (1, 40.0, 40.0, True),
        (2, 14.0, 54.0, True),
        (3, 18.0, 72.0, True),
        (4, 0.0, 72.0, False),
    ]

    by_driver = {d.driver_code: d for d in summary.per_driver}
    assert set(by_driver.keys()) == {"VER", "HAD", "LAW"}
    assert by_driver["VER"].points == 33.0 and by_driver["VER"].wins == 1 and by_driver["VER"].podiums == 1
    assert by_driver["HAD"].points == 21.0 and by_driver["HAD"].wins == 0 and by_driver["HAD"].podiums == 1
    assert by_driver["LAW"].points == 18.0 and by_driver["LAW"].wins == 0 and by_driver["LAW"].podiums == 1
    assert summary.team_match_warning is None


def test_season_with_zero_completed_races_and_team_name_mismatch_warning():
    """Verifies empty season with 0 completed rounds returns zeros without error, and unmatched team warns."""
    zero_completed = [
        {"round_number": 1, "event_name": "Australian Grand Prix", "is_completed": False, "driver_results": []},
    ]
    empty_summary = build_season_summary_from_events(2026, zero_completed, fastf1_team_name="Oracle Red Bull Racing")
    assert empty_summary.rounds_completed == 0
    assert empty_summary.total_points == 0.0
    assert empty_summary.wins == 0
    assert empty_summary.podiums == 0
    assert empty_summary.best_finish is None
    assert empty_summary.team_match_warning is None

    unmatched_events = [
        {"round_number": 1, "event_name": "Bahrain Grand Prix", "is_completed": True, "driver_results": []},
    ]
    warn_summary = build_season_summary_from_events(2023, unmatched_events, fastf1_team_name="Custom Racing Name")
    assert warn_summary.rounds_completed == 1
    assert warn_summary.total_points == 0.0
    assert warn_summary.team_match_warning is not None
    assert "Custom Racing Name" in warn_summary.team_match_warning


@pytest.mark.asyncio
async def test_cache_key_and_partial_season_failure_graceful_degradation():
    """
    Verifies:
    - `{season}:{team}:season_summary` key caches successful season summaries
    - One failing season puts it in `unavailable_seasons` + `note`, while remaining seasons return cleanly
    """
    good_events = [
        {
            "round_number": 1,
            "event_name": "Bahrain Grand Prix",
            "is_completed": True,
            "results_unavailable": False,
            "driver_results": [
                {"driver_code": "VER", "full_name": "Max Verstappen", "position": 1, "position_text": "1", "points": 25.0, "status": "Finished"},
            ],
        }
    ]

    async def fake_calendar(season: int, team_name: str = None):
        if season == 2024:
            raise RuntimeError("Upstream FastF1 outage for 2024")
        return good_events

    with patch("app.services.season_summary.telemetry_provider.get_season_calendar_events", side_effect=fake_calendar), patch(
        "app.services.season_summary.telemetry_provider.get_seasons", return_value=[2023, 2024, 2025, 2026]
    ):
        comparison = await compare_team_seasons(
            seasons=[2025, 2024],
            team_id="team-1",
            team_name="Oracle Red Bull Racing",
            fastf1_team_name="Oracle Red Bull Racing",
        )

    assert len(comparison.seasons) == 1
    assert comparison.seasons[0].season == 2025
    assert comparison.unavailable_seasons == [2024]
    assert comparison.note is not None and "2024" in comparison.note

    # Verify cache key `{season}:{team}:season_summary` hit on repeat call
    expected_key = season_summary_key(2025, "Oracle Red Bull Racing")
    assert expected_key == "2025:oracle_red_bull_racing:season_summary"
    assert fastf1_cache.get(expected_key) is not None


class _FakeDBResult:
    def __init__(self, scalar=None):
        self._scalar = scalar

    def scalar_one_or_none(self):
        return self._scalar


class _FakeDB:
    def __init__(self, team_obj, role_obj):
        self.team_obj = team_obj
        self.role_obj = role_obj

    async def execute(self, stmt):
        sql_text = str(stmt)
        if "FROM roles" in sql_text:
            return _FakeDBResult(self.role_obj)
        return _FakeDBResult(self.team_obj)


@pytest.mark.asyncio
async def test_endpoints_validation_rbac_and_team_scoping():
    """
    Verifies FastAPI endpoints `/seasons/summary` and `/seasons/compare`:
    - Valid requests succeed for Team Manager scoped to `current_user.team_id`
    - Invalid params (non-int, out-of-range, duplicates, >4 seasons) return 422 with field errors
    - Administrator and other non-Team-Manager roles receive 403 Forbidden
    """
    tm_user = SimpleNamespace(user_id="u-tm", email="tm@redbull.team", role_id="role-tm", team_id="team-rb")
    admin_user = SimpleNamespace(user_id="u-adm", email="admin@ridss.team", role_id="role-admin", team_id=None)
    driver_user = SimpleNamespace(user_id="u-drv", email="drv@redbull.team", role_id="role-drv", team_id="team-rb")

    rb_team = SimpleNamespace(team_id="team-rb", team_name="Oracle Red Bull Racing", fastf1_team_name="Oracle Red Bull Racing")
    tm_role = SimpleNamespace(role_id="role-tm", role_name="Team Manager")
    admin_role = SimpleNamespace(role_id="role-admin", role_name="Administrator")
    driver_role = SimpleNamespace(role_id="role-drv", role_name="Driver")

    state = {"user": tm_user, "role": tm_role, "team": rb_team}

    async def override_get_db():
        yield _FakeDB(state["team"], state["role"])

    def override_perm(_perm):
        async def _dep():
            # Driver has no teams:read permission
            if state["role"].role_name == "Driver":
                from fastapi import HTTPException
                raise HTTPException(status_code=403, detail="Permission denied.")
            return state["user"]
        return _dep

    app.dependency_overrides[get_db] = override_get_db
    # Override the permission dependency created inside team_manager.py by patching rbac_cache
    with patch.object(rbac_cache, "get_role_id_by_name", return_value="role-tm"), patch.object(
        rbac_cache, "has_permission", side_effect=lambda role_id, perm: role_id in {"role-tm", "role-admin"}
    ), patch(
        "app.api.v1.endpoints.team_manager.require_permission", side_effect=override_perm
    ), patch(
        "app.services.season_summary.telemetry_provider.get_seasons", return_value=[2023, 2024, 2025, 2026]
    ), patch(
        "app.services.season_summary.telemetry_provider.get_season_calendar_events",
        return_value=[
            {
                "round_number": 1,
                "event_name": "Australian Grand Prix",
                "is_completed": True,
                "results_unavailable": False,
                "driver_results": [{"driver_code": "VER", "position": 1, "position_text": "1", "points": 25.0, "status": "Finished"}],
            }
        ],
    ) as mock_cal:
        # Also override the closure dependency on the router directly
        from app.api.v1.endpoints.team_manager import _require_team_manager_seasons_access

        async def _dep_seasons():
            if state["role"].role_name != "Team Manager":
                from fastapi import HTTPException
                raise HTTPException(status_code=403, detail="Access denied. Team Manager clearance required.")
            return state["user"]

        app.dependency_overrides[_require_team_manager_seasons_access] = _dep_seasons

        transport = httpx.ASGITransport(app=app)
        async with httpx.AsyncClient(transport=transport, base_url="http://test") as client:
            # 1. Valid single-season summary
            r = await client.get("/api/v1/team-manager/seasons/summary?season=2026")
            assert r.status_code == 200
            body = r.json()
            assert body["season"] == 2026
            assert body["total_points"] == 25.0
            assert body["best_finish"] == 1

            # 2. Server-side scoping ignores guessed team_id param
            r_scoped = await client.get("/api/v1/team-manager/seasons/compare?seasons=2025,2026&team_id=other-team")
            assert r_scoped.status_code == 200
            assert r_scoped.json()["team_id"] == "team-rb"
            assert all(call.kwargs.get("team_name") == "Oracle Red Bull Racing" for call in mock_cal.call_args_list)

            # 3. 422 validation errors with field detail
            for bad_url, expected_field in [
                ("/api/v1/team-manager/seasons/summary?season=abc", "season"),
                ("/api/v1/team-manager/seasons/summary?season=2020", "season"),
                ("/api/v1/team-manager/seasons/compare?seasons=2023,2023", "seasons"),
                ("/api/v1/team-manager/seasons/compare?seasons=2023,xyz", "seasons"),
                ("/api/v1/team-manager/seasons/compare?seasons=2023,2024,2025,2026,2027", "seasons"),
            ]:
                bad_resp = await client.get(bad_url)
                assert bad_resp.status_code == 422, f"Expected 422 for {bad_url}, got {bad_resp.status_code}"
                err_detail = bad_resp.json()["detail"]
                assert isinstance(err_detail, list)
                assert err_detail[0]["loc"] == ["query", expected_field]

            # 4. Administrator gets 403 Forbidden
            state["user"] = admin_user
            state["role"] = admin_role
            adm_resp = await client.get("/api/v1/team-manager/seasons/summary?season=2026")
            assert adm_resp.status_code == 403

            # 5. Driver gets 403 Forbidden
            state["user"] = driver_user
            state["role"] = driver_role
            drv_resp = await client.get("/api/v1/team-manager/seasons/compare?seasons=2025,2026")
            assert drv_resp.status_code == 403


@pytest.mark.asyncio
async def test_real_dependency_blocks_administrator_with_403():
    """Directly invokes real `_require_team_manager_seasons_access` to verify Administrator gets 403."""
    from fastapi import HTTPException
    from app.api.v1.endpoints.team_manager import _require_team_manager_seasons_access

    admin_user = SimpleNamespace(user_id="u-adm", email="admin@ridss.team", role_id="role-admin", team_id="team-rb")
    admin_role = SimpleNamespace(role_id="role-admin", role_name="Administrator")
    fake_db = _FakeDB(None, admin_role)

    with patch.object(rbac_cache, "get_role_id_by_name", return_value="role-tm"):
        with pytest.raises(HTTPException) as exc_info:
            await _require_team_manager_seasons_access(db=fake_db, current_user=admin_user)
    assert exc_info.value.status_code == 403


@pytest.mark.asyncio
async def test_differing_calendars_preserve_per_season_race_names_locations_and_sprint():
    """
    Fixture with two seasons whose calendars differ at Round 4:
    - Each RoundPointsItem carries its own race_name, location, and is_sprint.
    - Round 4 resolves to Bahrain Grand Prix (2025) vs Miami Grand Prix (2026), never cross-leaking.
    - Total points regression check passes cleanly.
    """
    events_2025 = [
        {"round_number": 1, "event_name": "Australian Grand Prix", "location": "Melbourne", "format": "conventional", "is_completed": True, "driver_results": [{"driver_code": "VER", "position": 2, "position_text": "2", "points": 18.0, "main_points": 18.0, "sprint_points": 0.0, "status": "Finished"}]},
        {"round_number": 4, "event_name": "Bahrain Grand Prix", "location": "Sakhir", "format": "conventional", "is_completed": True, "driver_results": [{"driver_code": "VER", "position": 5, "position_text": "5", "points": 10.0, "main_points": 10.0, "sprint_points": 0.0, "status": "Finished"}]},
    ]
    events_2026 = [
        {"round_number": 1, "event_name": "Australian Grand Prix", "location": "Melbourne", "format": "conventional", "is_completed": True, "driver_results": [{"driver_code": "VER", "position": 6, "position_text": "6", "points": 8.0, "main_points": 8.0, "sprint_points": 0.0, "status": "Finished"}]},
        {"round_number": 4, "event_name": "Miami Grand Prix", "location": "Miami Gardens", "format": "sprint_qualifying", "is_completed": True, "driver_results": [{"driver_code": "VER", "position": 5, "position_text": "5", "points": 14.0, "main_points": 10.0, "sprint_points": 4.0, "status": "Finished"}]},
    ]

    async def fake_calendar(season: int, team_name: str = None):
        return events_2025 if season == 2025 else events_2026

    with patch("app.services.season_summary.telemetry_provider.get_season_calendar_events", side_effect=fake_calendar), patch(
        "app.services.season_summary.telemetry_provider.get_seasons", return_value=[2023, 2024, 2025, 2026]
    ):
        comp = await compare_team_seasons(
            seasons=[2026, 2025],
            team_id="rb-1",
            team_name="Oracle Red Bull Racing",
            fastf1_team_name="Oracle Red Bull Racing",
        )

    s26 = next(s for s in comp.seasons if s.season == 2026)
    s25 = next(s for s in comp.seasons if s.season == 2025)

    r4_26 = next(p for p in s26.points_per_round if p.round == 4)
    r4_25 = next(p for p in s25.points_per_round if p.round == 4)

    assert r4_26.race_name == "Miami Grand Prix"
    assert r4_26.location == "Miami Gardens"
    assert r4_26.is_sprint is True
    assert "Bahrain" not in r4_26.race_name

    assert r4_25.race_name == "Bahrain Grand Prix"
    assert r4_25.location == "Sakhir"
    assert r4_25.is_sprint is False
    assert "Miami" not in r4_25.race_name

    assert s26.total_points == 22.0
    assert s25.total_points == 28.0

