"""
Season Summary & Season Comparison Service for Team Manager Operations.

Handles computation, caching (`{season}:{team}:season_summary`), concurrent
multi-season aggregation, and graceful partial-failure reporting.
"""
import asyncio
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from app.schemas.team_manager import (
    DriverSeasonBreakdown,
    RacePointsItem,
    RoundPointsItem,
    SeasonComparison,
    SeasonStats,
    SeasonSummary,
)
from app.services.cache import (
    TTL_COMPLETED_RESULTS,
    TTL_RECENT_OVERVIEW,
    fastf1_cache,
    season_summary_key,
)
from app.services.telemetry_provider import telemetry_provider

logger = logging.getLogger(__name__)

# Longer TTL (12h) for completed historical seasons whose results never change
TTL_COMPLETED_SEASON_SUMMARY = TTL_COMPLETED_RESULTS * 3


def _classify_result_status(res: Dict[str, Any]) -> Tuple[bool, bool, bool]:
    """
    Returns (is_dsq, is_dnf, is_sprint_only) from a normalized driver result dict.
    """
    status_str = str(res.get("status") or "").strip().lower()
    pos_text = str(res.get("position_text") or "").strip().upper()
    is_sprint_only = status_str == "sprint" and res.get("position") is None

    is_dsq = pos_text in {"D", "DQ", "DSQ"} or "disqualified" in status_str
    is_dnf = (
        pos_text in {"R", "W", "NC", "DNF", "DNS"}
        or "dnf" in status_str
        or "retired" in status_str
        or "did not start" in status_str
        or "withdrawn" in status_str
    )
    return is_dsq, is_dnf, is_sprint_only


def _extract_driver_race_contribution(res: Dict[str, Any]) -> Tuple[float, Optional[int]]:
    """
    Applies RIDSS scoring definitions to one driver result:
    - Win = Race finishing position 1; Podium = Race finishing position 1..3.
    - Sprint results contribute points only, never wins/podiums.
    - DNF and DSQ score zero Race points (any Sprint points remain separate).
    """
    is_dsq, is_dnf, is_sprint_only = _classify_result_status(res)

    has_split_pts = "main_points" in res or "sprint_points" in res
    if has_split_pts:
        main_pts = float(res.get("main_points") or 0.0)
        sprint_pts = float(res.get("sprint_points") or 0.0)
        if is_dsq or is_dnf:
            main_pts = 0.0
        total_pts = 0.0 if is_dsq and not sprint_pts else (main_pts + sprint_pts)
    else:
        raw_pts = res.get("points")
        try:
            total_pts = float(raw_pts) if raw_pts is not None else 0.0
        except (ValueError, TypeError):
            total_pts = 0.0
        if (is_dsq or is_dnf) and not is_sprint_only:
            total_pts = 0.0

    valid_pos: Optional[int] = None
    if not is_sprint_only and not is_dsq and not is_dnf:
        pos = res.get("position")
        if pos is not None:
            try:
                p_num = int(pos)
                if p_num >= 1:
                    valid_pos = p_num
            except (ValueError, TypeError):
                pass

    return total_pts, valid_pos


def build_season_summary_from_events(
    season: int,
    events: List[Dict[str, Any]],
    fastf1_team_name: str = "Oracle Red Bull Racing",
) -> SeasonSummary:
    """
    Compute SeasonSummary strictly from normalized calendar event dicts returned by TelemetryProvider.
    Handles mid-season driver changes by reading driver entries from each round's session.results.
    """
    points_per_round: List[RoundPointsItem] = []
    running_points = 0.0
    wins = 0
    podiums = 0
    best_finish: Optional[int] = None
    rounds_completed = 0
    unavailable_rounds: List[int] = []
    matched_driver_rows = 0

    driver_agg: Dict[str, Dict[str, Any]] = {}

    for ev in events:
        r_num = int(ev.get("round_number", 0) or 0)
        is_unavailable = bool(ev.get("results_unavailable", False))
        if is_unavailable:
            if r_num > 0:
                unavailable_rounds.append(r_num)
            is_completed = False
        else:
            is_completed = bool(ev.get("is_completed", False))

        driver_results = ev.get("driver_results", []) if is_completed else []
        race_pts = 0.0

        if is_completed:
            rounds_completed += 1
            for res in driver_results:
                matched_driver_rows += 1
                pts, valid_pos = _extract_driver_race_contribution(res)
                race_pts += pts

                d_code = str(res.get("driver_code") or "").strip().upper() or "UNK"
                if d_code not in driver_agg:
                    driver_agg[d_code] = {
                        "driver_code": d_code,
                        "full_name": res.get("full_name"),
                        "points": 0.0,
                        "wins": 0,
                        "podiums": 0,
                    }
                elif not driver_agg[d_code]["full_name"] and res.get("full_name"):
                    driver_agg[d_code]["full_name"] = res.get("full_name")

                driver_agg[d_code]["points"] += pts

                if valid_pos is not None:
                    if best_finish is None or valid_pos < best_finish:
                        best_finish = valid_pos
                    if valid_pos == 1:
                        wins += 1
                        driver_agg[d_code]["wins"] += 1
                    if 1 <= valid_pos <= 3:
                        podiums += 1
                        driver_agg[d_code]["podiums"] += 1

            running_points += race_pts

        fmt_lower = str(ev.get("format") or "").lower()
        points_per_round.append(
            RoundPointsItem(
                round=r_num,
                race_name=ev.get("event_name", "Unknown Event"),
                location=ev.get("location"),
                is_sprint="sprint" in fmt_lower,
                official_event_name=ev.get("official_event_name"),
                event_date=ev.get("event_date"),
                is_completed=is_completed,
                points=round(race_pts, 1),
                cumulative_points=round(running_points, 1),
            )
        )

    per_driver = [
        DriverSeasonBreakdown(
            driver_code=d["driver_code"],
            full_name=d["full_name"],
            points=round(d["points"], 1),
            wins=d["wins"],
            podiums=d["podiums"],
        )
        for d in sorted(
            driver_agg.values(),
            key=lambda x: (-x["points"], -x["wins"], x["driver_code"]),
        )
    ]

    team_match_warning: Optional[str] = None
    if rounds_completed > 0 and matched_driver_rows == 0:
        team_match_warning = (
            f"No FastF1 results matched '{fastf1_team_name}' for {season}. "
            "The team may not have competed or used a different constructor name in that season."
        )

    return SeasonSummary(
        season=season,
        rounds_completed=rounds_completed,
        total_rounds=len(events),
        total_points=round(running_points, 1),
        wins=wins,
        podiums=podiums,
        best_finish=best_finish,
        points_per_round=points_per_round,
        per_driver=per_driver,
        unavailable_rounds=sorted(set(unavailable_rounds)),
        team_match_warning=team_match_warning,
    )


def compute_legacy_season_stats(season: int, events: List[Dict[str, Any]]) -> SeasonStats:
    """Computes legacy SeasonStats shape for backward-compatible callers and scripts."""
    race_by_race: List[RacePointsItem] = []
    running_points = 0.0
    wins_count = 0
    podiums_count = 0
    positions: List[int] = []
    races_completed = 0
    unavailable_rounds: List[int] = []

    for ev in events:
        r_num = int(ev.get("round_number", 0) or 0)
        is_unavailable = bool(ev.get("results_unavailable", False))
        if is_unavailable:
            if r_num > 0:
                unavailable_rounds.append(r_num)
            is_completed = False
        else:
            is_completed = bool(ev.get("is_completed", False))

        driver_results = ev.get("driver_results", []) if is_completed else []
        race_pts = 0.0

        for res in driver_results:
            pts, valid_pos = _extract_driver_race_contribution(res)
            race_pts += pts
            if is_completed and valid_pos is not None:
                positions.append(valid_pos)
                if valid_pos == 1:
                    wins_count += 1
                if 1 <= valid_pos <= 3:
                    podiums_count += 1

        if is_completed:
            races_completed += 1
            running_points += race_pts

        race_by_race.append(
            RacePointsItem(
                round_number=r_num,
                event_name=ev.get("event_name", "Unknown Event"),
                official_event_name=ev.get("official_event_name"),
                event_date=ev.get("event_date"),
                is_completed=is_completed,
                race_points=round(race_pts, 1),
                cumulative_points=round(running_points, 1),
            )
        )

    total_races = len(events)
    avg_pos = round(sum(positions) / len(positions), 1) if positions else None
    unique_unavailable = sorted(set(unavailable_rounds))
    is_partial = races_completed < total_races or bool(unique_unavailable)

    return SeasonStats(
        season=season,
        total_points=round(running_points, 1),
        avg_finishing_position=avg_pos,
        wins_count=wins_count,
        podiums_count=podiums_count,
        races_completed=races_completed,
        total_races=total_races,
        is_partial=is_partial,
        unavailable_rounds=unique_unavailable,
        race_by_race_points=race_by_race,
    )


async def compute_team_season_summary(
    season: int,
    fastf1_team_name: str,
) -> SeasonSummary:
    """
    Fetch and aggregate SeasonSummary for a team and season, backed by `{season}:{team}:season_summary` cache.
    Completed past seasons are cached for 12 hours; the current season is cached for 15 minutes.
    """
    ckey = season_summary_key(season, fastf1_team_name)
    cached = fastf1_cache.get(ckey)
    if cached is not None and isinstance(cached, SeasonSummary):
        return cached

    events_raw = await telemetry_provider.get_season_calendar_events(season, team_name=fastf1_team_name)
    if not isinstance(events_raw, list):
        raise RuntimeError(f"Invalid calendar payload for season {season}")

    summary = build_season_summary_from_events(season, events_raw, fastf1_team_name=fastf1_team_name)

    if not summary.unavailable_rounds:
        current_year = datetime.now(timezone.utc).year
        ttl = TTL_COMPLETED_SEASON_SUMMARY if season < current_year else TTL_RECENT_OVERVIEW
        fastf1_cache.set(ckey, summary, ttl)

    return summary


async def compare_team_seasons(
    seasons: List[int],
    team_id: str,
    team_name: str,
    fastf1_team_name: str,
) -> SeasonComparison:
    """
    Concurrently compute SeasonSummary for up to 4 seasons with graceful per-season partial failure.
    """
    tasks = [compute_team_season_summary(s, fastf1_team_name) for s in seasons]
    results = await asyncio.gather(*tasks, return_exceptions=True)

    summaries: List[SeasonSummary] = []
    unavailable_seasons: List[int] = []
    notes: List[str] = []

    for season_yr, res in zip(seasons, results):
        if isinstance(res, Exception):
            logger.error("Failed loading season summary for %s (%s): %s", season_yr, fastf1_team_name, res)
            unavailable_seasons.append(season_yr)
        else:
            summaries.append(res)
            if res.unavailable_rounds:
                notes.append(
                    f"Season {season_yr}: round(s) {', '.join(str(r) for r in res.unavailable_rounds)} unavailable."
                )
            if res.team_match_warning:
                notes.append(res.team_match_warning)

    if unavailable_seasons:
        notes.insert(
            0,
            f"Data unavailable for season(s): {', '.join(str(s) for s in unavailable_seasons)}. Showing available seasons.",
        )

    return SeasonComparison(
        team_id=team_id,
        team_name=team_name,
        fastf1_team_name=fastf1_team_name,
        available_seasons=telemetry_provider.get_seasons(),
        seasons=summaries,
        unavailable_seasons=unavailable_seasons,
        note=" ".join(notes) if notes else None,
    )
