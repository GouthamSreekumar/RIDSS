import logging
import os
import sys
from unittest.mock import MagicMock, patch

import pandas as pd
import pytest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.api.v1.endpoints.team_manager import _compute_season_stats
from app.services.cache import fastf1_cache, results_key
from app.services.telemetry_provider import FastF1EventMismatchError, FastF1TelemetryProvider


def _make_mock_session(round_number: int, event_name: str, event_format: str, rows: list):
    session = MagicMock()
    session.event = {
        "RoundNumber": round_number,
        "EventName": event_name,
        "EventFormat": event_format,
    }
    session.results = pd.DataFrame(rows)
    return session


@pytest.fixture(autouse=True)
def clear_memory_cache():
    fastf1_cache.clear()
    yield
    fastf1_cache.clear()


@pytest.mark.asyncio
async def test_each_round_loads_matching_event_and_varies_across_rounds():
    """
    Assertions 1, 2, 3 & messages=False:
    - Each round passes integer round_number to fastf1.get_session.
    - session.load receives laps=False, telemetry=False, weather=False, messages=False.
    - Each round loads its matching event name from the schedule.
    - Different rounds produce different winners and points.
    - 2026 total does NOT equal (round 1 points * number of rounds).
    """
    provider = FastF1TelemetryProvider()
    schedule_events = [
        {
            "round_number": 1,
            "country": "Australia",
            "location": "Melbourne",
            "event_name": "Australian Grand Prix",
            "official_event_name": "Australian GP",
            "event_date": "2026-03-08 04:00:00",
            "format": "conventional",
        },
        {
            "round_number": 2,
            "country": "China",
            "location": "Shanghai",
            "event_name": "Chinese Grand Prix",
            "official_event_name": "Chinese GP",
            "event_date": "2026-03-15 07:00:00",
            "format": "sprint_qualifying",
        },
        {
            "round_number": 3,
            "country": "Japan",
            "location": "Suzuka",
            "event_name": "Japanese Grand Prix",
            "official_event_date": "2026-03-29 05:00:00",
            "event_date": "2026-03-29 05:00:00",
            "format": "conventional",
        },
    ]

    mock_sessions = {
        (2026, 1, "Race"): _make_mock_session(
            1,
            "Australian Grand Prix",
            "conventional",
            [
                {"Abbreviation": "RUS", "TeamName": "Mercedes", "DriverNumber": 63, "FullName": "George Russell", "Position": 1, "ClassifiedPosition": "1", "Points": 25.0, "Status": "Finished"},
                {"Abbreviation": "VER", "TeamName": "Red Bull Racing", "DriverNumber": 1, "FullName": "Max Verstappen", "Position": 6, "ClassifiedPosition": "6", "Points": 8.0, "Status": "Finished"},
                {"Abbreviation": "HAD", "TeamName": "Red Bull Racing", "DriverNumber": 6, "FullName": "Isack Hadjar", "Position": 20, "ClassifiedPosition": "R", "Points": 0.0, "Status": "Retired"},
            ],
        ),
        (2026, 2, "Race"): _make_mock_session(
            2,
            "Chinese Grand Prix",
            "sprint_qualifying",
            [
                {"Abbreviation": "NOR", "TeamName": "McLaren", "DriverNumber": 4, "FullName": "Lando Norris", "Position": 1, "ClassifiedPosition": "1", "Points": 25.0, "Status": "Finished"},
                {"Abbreviation": "VER", "TeamName": "Red Bull Racing", "DriverNumber": 1, "FullName": "Max Verstappen", "Position": 2, "ClassifiedPosition": "2", "Points": 18.0, "Status": "Finished"},
                {"Abbreviation": "HAD", "TeamName": "Red Bull Racing", "DriverNumber": 6, "FullName": "Isack Hadjar", "Position": 8, "ClassifiedPosition": "8", "Points": 4.0, "Status": "Finished"},
            ],
        ),
        (2026, 2, "Sprint"): _make_mock_session(
            2,
            "Chinese Grand Prix",
            "sprint_qualifying",
            [
                {"Abbreviation": "VER", "TeamName": "Red Bull Racing", "DriverNumber": 1, "FullName": "Max Verstappen", "Position": 1, "ClassifiedPosition": "1", "Points": 8.0, "Status": "Finished"},
            ],
        ),
        (2026, 3, "Race"): _make_mock_session(
            3,
            "Japanese Grand Prix",
            "conventional",
            [
                {"Abbreviation": "VER", "TeamName": "Red Bull Racing", "DriverNumber": 1, "FullName": "Max Verstappen", "Position": 1, "ClassifiedPosition": "1", "Points": 25.0, "Status": "Finished"},
                {"Abbreviation": "HAD", "TeamName": "Red Bull Racing", "DriverNumber": 6, "FullName": "Isack Hadjar", "Position": 4, "ClassifiedPosition": "4", "Points": 12.0, "Status": "Finished"},
            ],
        ),
    }

    seen_calls = []

    def fake_get_session(season, gp, session_type):
        assert isinstance(gp, int) and not isinstance(gp, bool), f"Expected int round, got {type(gp)}: {gp!r}"
        seen_calls.append((season, gp, session_type))
        return mock_sessions[(season, gp, session_type)]

    with patch.object(provider, "get_event_schedule", return_value=schedule_events), patch(
        "app.services.telemetry_provider.fastf1.get_session", side_effect=fake_get_session
    ):
        events = await provider.get_season_calendar_events(2026, team_name="Oracle Red Bull Racing")

    assert len(events) == 3
    for ev_sched, ev_out in zip(schedule_events, events):
        assert ev_out["round_number"] == ev_sched["round_number"]
        assert ev_out["event_name"] == ev_sched["event_name"]
        assert ev_out["is_completed"] is True
        assert ev_out["results_unavailable"] is False

    # Verify messages=False passed to every loaded mock session
    for key, sess in mock_sessions.items():
        if key in seen_calls:
            sess.load.assert_called_once_with(laps=False, telemetry=False, weather=False, messages=False)

    # Distinct per-round points and winners (no Round 1 duplication)
    stats = _compute_season_stats(2026, events)
    per_round_pts = [r.race_points for r in stats.race_by_race_points]
    assert per_round_pts == [8.0, 30.0, 37.0]
    assert len(set(per_round_pts)) > 1
    assert stats.total_points != per_round_pts[0] * len(per_round_pts)
    assert stats.total_points == 75.0
    assert stats.wins_count == 1  # VER P1 in R3 only (Sprint P1 in R2 does NOT add a win)
    assert stats.podiums_count == 2  # VER P2 in R2 + VER P1 in R3


def test_cache_keys_differ_per_round_and_isolate_cached_results():
    """Assertion 4: Cache keys differ per round and round 2 never returns round 1 cached results."""
    provider = FastF1TelemetryProvider()
    assert results_key(2026, 1) != results_key(2026, 2)

    s1 = _make_mock_session(
        1,
        "Australian Grand Prix",
        "conventional",
        [{"Abbreviation": "VER", "TeamName": "Red Bull Racing", "DriverNumber": 1, "Position": 6, "ClassifiedPosition": "6", "Points": 8.0, "Status": "Finished"}],
    )
    s2 = _make_mock_session(
        2,
        "Chinese Grand Prix",
        "conventional",
        [{"Abbreviation": "VER", "TeamName": "Red Bull Racing", "DriverNumber": 1, "Position": 1, "ClassifiedPosition": "1", "Points": 25.0, "Status": "Finished"}],
    )

    def fake_get_session(season, gp, session_type):
        return s1 if gp == 1 else s2

    with patch("app.services.telemetry_provider.fastf1.get_session", side_effect=fake_get_session):
        r1 = provider._fetch_single_race_results(2026, 1, "conventional")
        r2 = provider._fetch_single_race_results(2026, 2, "conventional")
        # Second fetch for round 2 uses round 2 cache, never round 1
        r2_cached = provider._fetch_single_race_results(2026, 2, "conventional")

    assert r1[0]["points"] == 8.0
    assert r2[0]["points"] == 25.0
    assert r2_cached[0]["points"] == 25.0
    assert s2.load.call_count == 1  # served from round-2 cache on second call


def test_sprint_points_merge_only_into_matching_round_and_preserve_race_position():
    """Assertion 5: Sprint adds points only, preserves Race finishing position, and rejects mismatched Sprint event."""
    provider = FastF1TelemetryProvider()

    race_s = _make_mock_session(
        2,
        "Chinese Grand Prix",
        "sprint_qualifying",
        [{"Abbreviation": "VER", "TeamName": "Red Bull Racing", "DriverNumber": 1, "Position": 4, "ClassifiedPosition": "4", "Points": 12.0, "Status": "Finished"}],
    )
    sprint_s = _make_mock_session(
        2,
        "Chinese Grand Prix",
        "sprint_qualifying",
        [{"Abbreviation": "VER", "TeamName": "Red Bull Racing", "DriverNumber": 1, "Position": 1, "ClassifiedPosition": "1", "Points": 8.0, "Status": "Finished"}],
    )

    def fake_ok(season, gp, session_type):
        return race_s if session_type == "Race" else sprint_s

    with patch("app.services.telemetry_provider.fastf1.get_session", side_effect=fake_ok):
        res = provider._fetch_single_race_results(2026, 2, "sprint_qualifying")

    assert res[0]["main_points"] == 12.0
    assert res[0]["sprint_points"] == 8.0
    assert res[0]["points"] == 20.0
    assert res[0]["position"] == 4  # Sprint P1 must never overwrite Race P4

    fastf1_cache.clear()
    wrong_sprint = _make_mock_session(
        1,
        "Australian Grand Prix",
        "conventional",
        [{"Abbreviation": "VER", "TeamName": "Red Bull Racing", "DriverNumber": 1, "Position": 1, "ClassifiedPosition": "1", "Points": 8.0, "Status": "Finished"}],
    )

    def fake_mismatched_sprint(season, gp, session_type):
        return race_s if session_type == "Race" else wrong_sprint

    with patch("app.services.telemetry_provider.fastf1.get_session", side_effect=fake_mismatched_sprint):
        with pytest.raises(FastF1EventMismatchError):
            provider._fetch_single_race_results(2026, 2, "sprint_qualifying")


@pytest.mark.asyncio
async def test_fuzzy_match_warning_causes_round_to_be_skipped_and_reported():
    """Assertion 6: A FastF1 'Correcting user input' warning causes that round to be skipped and reported."""
    provider = FastF1TelemetryProvider()
    schedule_events = [
        {"round_number": 1, "country": "Australia", "location": "Melbourne", "event_name": "Australian Grand Prix", "event_date": "2026-03-08 04:00:00", "format": "conventional"},
        {"round_number": 2, "country": "China", "location": "Shanghai", "event_name": "Chinese Grand Prix", "event_date": "2026-03-15 07:00:00", "format": "conventional"},
    ]

    r1_session = _make_mock_session(
        1,
        "Australian Grand Prix",
        "conventional",
        [{"Abbreviation": "VER", "TeamName": "Red Bull Racing", "DriverNumber": 1, "Position": 6, "ClassifiedPosition": "6", "Points": 8.0, "Status": "Finished"}],
    )
    r2_fuzzy_session = _make_mock_session(
        1,
        "Australian Grand Prix",
        "conventional",
        [{"Abbreviation": "VER", "TeamName": "Red Bull Racing", "DriverNumber": 1, "Position": 6, "ClassifiedPosition": "6", "Points": 8.0, "Status": "Finished"}],
    )

    ff1_events_logger = logging.getLogger("fastf1.events")

    def fake_get_session(season, gp, session_type):
        if gp == 2:
            ff1_events_logger.warning("Correcting user input '2' to 'Australian Grand Prix'")
            return r2_fuzzy_session
        return r1_session

    with patch.object(provider, "get_event_schedule", return_value=schedule_events), patch(
        "app.services.telemetry_provider.fastf1.get_session", side_effect=fake_get_session
    ):
        events = await provider.get_season_calendar_events(2026, team_name="Oracle Red Bull Racing")

    assert events[0]["is_completed"] is True
    assert events[0]["results_unavailable"] is False
    assert events[1]["is_completed"] is False
    assert events[1]["results_unavailable"] is True
    assert events[1]["driver_results"] == []

    stats = _compute_season_stats(2026, events)
    assert stats.races_completed == 1
    assert stats.total_points == 8.0
    assert stats.unavailable_rounds == [2]
    assert stats.is_partial is True


@pytest.mark.asyncio
async def test_season_with_zero_completed_rounds_returns_empty_not_error():
    """Assertion 7: A season where no scheduled races have completed returns empty results, not an error."""
    provider = FastF1TelemetryProvider()
    future_schedule = [
        {"round_number": 1, "country": "Australia", "location": "Melbourne", "event_name": "Australian Grand Prix", "event_date": "2099-03-08 04:00:00", "format": "conventional"},
        {"round_number": 2, "country": "China", "location": "Shanghai", "event_name": "Chinese Grand Prix", "event_date": "2099-03-15 07:00:00", "format": "conventional"},
    ]

    with patch.object(provider, "get_event_schedule", return_value=future_schedule):
        events = await provider.get_season_calendar_events(2099, team_name="Oracle Red Bull Racing")

    assert len(events) == 2
    assert all(ev["is_completed"] is False and ev["driver_results"] == [] for ev in events)

    stats = _compute_season_stats(2099, events)
    assert stats.total_points == 0.0
    assert stats.wins_count == 0
    assert stats.podiums_count == 0
    assert stats.races_completed == 0
    assert stats.is_partial is True
    assert stats.unavailable_rounds == []


@pytest.mark.integration
@pytest.mark.asyncio
async def test_real_fastf1_cache_2026_season_integrity(caplog):
    """Integration test against local FastF1 cache verifying 2026 rounds are distinct and free of fuzzy-match warnings."""
    provider = FastF1TelemetryProvider()
    with caplog.at_level(logging.WARNING, logger="fastf1.events"):
        events = await provider.get_season_calendar_events(2026, team_name="Oracle Red Bull Racing")

    assert "Correcting user input" not in caplog.text
    completed = [e for e in events if e["is_completed"]]
    assert len(completed) >= 20

    schedule = provider.get_event_schedule(2026)
    sched_by_round = {int(s["round_number"]): s["event_name"] for s in schedule}
    for ev in completed:
        assert ev["event_name"] == sched_by_round[int(ev["round_number"])]

    stats = _compute_season_stats(2026, events)
    completed_pts = [r.race_points for r in stats.race_by_race_points if r.is_completed]
    assert len(set(completed_pts)) > 1
    assert stats.total_points != completed_pts[0] * len(completed_pts)
    assert stats.unavailable_rounds == []
