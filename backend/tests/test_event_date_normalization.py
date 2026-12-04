import os
import sys
from unittest.mock import patch

import pandas as pd

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from app.api.v1.endpoints.strategy_engineer import _is_upcoming
from app.services.cache import fastf1_cache, schedule_key
from app.services.telemetry_provider import FastF1TelemetryProvider, parse_event_datetime_utc


def test_parse_event_datetime_utc_handles_naive_and_offset_timestamps():
    # Tz-naive EventDate fallback -> treated explicitly as UTC midnight
    dt_naive = parse_event_datetime_utc("2026-03-08")
    assert dt_naive is not None
    assert dt_naive.tzinfo is not None
    assert dt_naive.isoformat().replace("+00:00", "Z") == "2026-03-08T00:00:00Z"

    # Session5Date with positive offset -> shifted to UTC (crosses backward to Mar 7 UTC)
    dt_offset = parse_event_datetime_utc("2026-03-08 02:00:00+05:30")
    assert dt_offset is not None
    assert dt_offset.isoformat().replace("+00:00", "Z") == "2026-03-07T20:30:00Z"


def test_get_event_schedule_normalizes_event_dates_to_iso_utc():
    provider = FastF1TelemetryProvider()
    fastf1_cache.invalidate(schedule_key(2098))

    df = pd.DataFrame(
        [
            {
                "RoundNumber": 1,
                "Country": "Australia",
                "Location": "Melbourne",
                "EventName": "Australian Grand Prix",
                "OfficialEventName": "FORMULA 1 AUSTRALIAN GP 2098",
                "EventFormat": "conventional",
                "Session5DateUtc": pd.Timestamp("2098-03-08 04:00:00"),
                "Session5Date": pd.Timestamp("2098-03-08 15:00:00+11:00"),
                "EventDate": pd.Timestamp("2098-03-08"),
            },
            {
                "RoundNumber": 2,
                "Country": "USA",
                "Location": "Las Vegas",
                "EventName": "Las Vegas Grand Prix",
                "OfficialEventName": "FORMULA 1 LAS VEGAS GP 2098",
                "EventFormat": "conventional",
                "Session5DateUtc": pd.NaT,
                "Session5Date": pd.Timestamp("2098-11-21 22:00:00-08:00"),
                "EventDate": pd.Timestamp("2098-11-21"),
            },
            {
                "RoundNumber": 3,
                "Country": "Fallback",
                "Location": "Test",
                "EventName": "Fallback Date GP",
                "OfficialEventName": "FALLBACK GP 2098",
                "EventFormat": "conventional",
                "Session5DateUtc": pd.NaT,
                "Session5Date": pd.NaT,
                "EventDate": pd.Timestamp("2098-12-01"),
            },
        ]
    )

    with patch("fastf1.events.get_event_schedule", return_value=df):
        events = provider.get_event_schedule(2098)

    assert len(events) == 3
    assert events[0]["event_date"] == "2098-03-08T04:00:00Z"
    assert events[1]["event_date"] == "2098-11-22T06:00:00Z"
    assert events[2]["event_date"] == "2098-12-01T00:00:00Z"
    assert _is_upcoming(events[2]["event_date"]) is True
    fastf1_cache.invalidate(schedule_key(2098))
