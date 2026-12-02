"""
Cache pre-warming script for FastF1 telemetry.
Executes a 4-phase warming strategy across FastF1 disk cache and in-memory TTL cache:
1. Event schedules for all supported seasons
2. Results-only data for completed races of the target season
3. Tier 1 overview summaries (laps + weather, no telemetry) for key sessions
4. Tier 2 telemetry (laps + telemetry, no weather) for curated demo sessions

Run via CLI:
    python -m scripts.prewarm_cache [--season 2024] [--quick]
"""
import argparse
import concurrent.futures
import logging
import os
from datetime import datetime, timezone
import fastf1

from app.services.cache import fastf1_cache
from app.services.telemetry_provider import telemetry_provider

logging.basicConfig(level=logging.INFO, format="%(asctime)s | %(levelname)s | %(message)s")
logger = logging.getLogger(__name__)

# Ensure disk cache directory exists and is enabled
CACHE_DIR = os.path.join(
    os.path.dirname(os.path.dirname(os.path.abspath(__file__))),
    ".fastf1_cache",
)
os.makedirs(CACHE_DIR, exist_ok=True)
try:
    fastf1.Cache.enable_cache(CACHE_DIR)
except Exception as e:
    logger.warning("Could not enable FastF1 disk cache: %s", e)

DEMO_TELEMETRY_SESSIONS = [
    {"season": 2023, "circuit": "Bahrain", "session": "Race"},
    {"season": 2024, "circuit": "Bahrain", "session": "Race"},
    {"season": 2024, "circuit": "Monaco", "session": "Race"},
]


def prewarm_phase_1_schedules(seasons: list) -> None:
    logger.info("=== Phase 1: Pre-warming Season Event Schedules ===")
    for season in seasons:
        try:
            events = telemetry_provider.get_event_schedule(season)
            logger.info("Cached schedule for season %s (%d events)", season, len(events))
        except Exception as e:
            logger.warning("Phase 1 failed for season %s: %s", season, e)


def prewarm_phase_2_results(season: int, quick: bool = False) -> None:
    logger.info("=== Phase 2: Pre-warming Results-Only for Completed Races (Season %s) ===", season)
    events = telemetry_provider.get_event_schedule(season)
    now_utc = datetime.now(timezone.utc)

    completed_rounds = []
    for ev in events:
        r_num = ev.get("round_number", 0)
        ev_date = ev.get("event_date")
        if r_num > 0 and ev_date:
            try:
                import pandas as pd
                dt_val = pd.to_datetime(ev_date)
                if dt_val.tz is None:
                    dt_val = dt_val.tz_localize("UTC")
                else:
                    dt_val = dt_val.tz_convert("UTC")
                if dt_val < now_utc:
                    completed_rounds.append(r_num)
            except Exception:
                pass

    if quick and len(completed_rounds) > 3:
        completed_rounds = completed_rounds[:3]

    logger.info("Found %d completed round(s) to pre-warm results-only for season %s", len(completed_rounds), season)

    def _warm_results(r_num):
        try:
            res = telemetry_provider._fetch_single_race_results(season, r_num)
            logger.info("Pre-warmed Round %s results (%d drivers)", r_num, len(res))
        except Exception as e:
            logger.warning("Failed results pre-warm for Round %s: %s", r_num, e)

    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as executor:
        futures = [executor.submit(_warm_results, r) for r in completed_rounds]
        concurrent.futures.wait(futures)


def prewarm_phase_3_overviews(sessions: list) -> None:
    logger.info("=== Phase 3: Pre-warming Tier 1 Overview Summaries (Laps + Weather) ===")
    for s_info in sessions:
        season = s_info["season"]
        circuit = s_info["circuit"]
        stype = s_info["session"]
        try:
            overview = telemetry_provider.get_session_overview(season, circuit, stype)
            logger.info(
                "Pre-warmed overview for %s %s %s (%d total laps)",
                season, circuit, stype, overview.total_laps
            )
        except Exception as e:
            logger.warning("Failed overview pre-warm for %s %s %s: %s", season, circuit, stype, e)


def prewarm_phase_4_telemetry(sessions: list) -> None:
    logger.info("=== Phase 4: Pre-warming Tier 2 Telemetry Streams ===")
    for s_info in sessions:
        season = s_info["season"]
        circuit = s_info["circuit"]
        stype = s_info["session"]
        try:
            # Pre-load session telemetry into disk cache + verify
            session = telemetry_provider._load_session_telemetry(season, circuit, stype)
            logger.info(
                "Pre-warmed telemetry for %s %s %s (%d laps)",
                season, circuit, stype, len(session.laps) if hasattr(session, "laps") else 0
            )
        except Exception as e:
            logger.warning("Failed telemetry pre-warm for %s %s %s: %s", season, circuit, stype, e)


def prewarm_phase_2_season_summaries(seasons: list, fastf1_team_name: str = "Oracle Red Bull Racing") -> None:
    """Warm `{season}:{team}:season_summary` in-memory cache for all supported seasons (2023 to current)."""
    import asyncio
    from app.services.season_summary import compute_team_season_summary

    logger.info("=== Phase 2B: Pre-warming Team Season Summaries (%s, seasons=%s) ===", fastf1_team_name, seasons)

    async def _warm_all():
        tasks = [compute_team_season_summary(s, fastf1_team_name) for s in seasons]
        results = await asyncio.gather(*tasks, return_exceptions=True)
        for s, res in zip(seasons, results):
            if isinstance(res, Exception):
                logger.warning("Failed season summary pre-warm for %s: %s", s, res)
            else:
                logger.info(
                    "Pre-warmed season summary %s: %s/%s rounds, %.1f pts, %d wins",
                    s, res.rounds_completed, res.total_rounds, res.total_points, res.wins,
                )

    asyncio.run(_warm_all())


def run_full_prewarm(target_season: int | None = None, quick: bool = False) -> None:
    logger.info("Starting RIDSS FastF1 multi-phase pre-warm (target_season=%s, quick=%s)...", target_season, quick)

    seasons = telemetry_provider.get_seasons()
    prewarm_phase_1_schedules(seasons)

    target_seasons = [target_season] if target_season is not None else seasons
    for s in target_seasons:
        prewarm_phase_2_results(s, quick=quick)

    # Resolve single team's fastf1_team_name when DB is available
    fastf1_team_name = "Oracle Red Bull Racing"
    try:
        import asyncio
        from app.db.session import AsyncSessionLocal, engine
        from app.services.team_service import get_team

        async def _get_name() -> str:
            try:
                async with AsyncSessionLocal() as session:
                    t = await get_team(session)
                    return t.fastf1_team_name or "Oracle Red Bull Racing"
            finally:
                await engine.dispose()

        fastf1_team_name = asyncio.run(_get_name())
    except Exception:
        pass

    prewarm_phase_2_season_summaries(target_seasons, fastf1_team_name=fastf1_team_name)

    overview_season = target_season if target_season is not None else (seasons[-1] if seasons else 2024)
    overview_sessions = [
        {"season": overview_season, "circuit": "Bahrain", "session": "Race"},
        {"season": overview_season, "circuit": "Monaco", "session": "Race"},
    ]
    prewarm_phase_3_overviews(overview_sessions)

    if not quick:
        prewarm_phase_4_telemetry(DEMO_TELEMETRY_SESSIONS)

    stats = fastf1_cache.stats()
    logger.info("Pre-warming complete. In-memory cache status: %s", stats)

    # Record pre-warm timestamp in database CacheStatus table
    try:
        import asyncio
        from app.db.session import AsyncSessionLocal, engine
        from app.models.cache_status import CacheStatus
        from sqlalchemy import select

        async def _record():
            try:
                now = datetime.now(timezone.utc)
                async with AsyncSessionLocal() as session:
                    res = await session.execute(select(CacheStatus).where(CacheStatus.id == "default"))
                    cache_row = res.scalar_one_or_none()
                    details_text = f"Pre-warmed seasons {target_seasons} (quick={quick}). Memory stats: {stats}"
                    if cache_row:
                        cache_row.last_prewarm_at = now
                        cache_row.status = "success"
                        cache_row.details = details_text
                        cache_row.updated_at = now
                    else:
                        cache_row = CacheStatus(
                            id="default",
                            last_prewarm_at=now,
                            status="success",
                            details=details_text,
                            updated_at=now,
                        )
                        session.add(cache_row)
                    await session.commit()
                    logger.info("Recorded pre-warm timestamp in CacheStatus table.")
            finally:
                await engine.dispose()

        asyncio.run(_record())
    except Exception as e:
        logger.warning("Failed to record pre-warm timestamp in database: %s", e)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="RIDSS FastF1 Cache Pre-warmer")
    parser.add_argument("--season", type=int, default=None, help="Optional single season year to pre-warm (defaults to all 2023..current)")
    parser.add_argument("--quick", action="store_true", help="Quick mode: pre-warm schedules & top 3 rounds only")
    args = parser.parse_args()

    run_full_prewarm(target_season=args.season, quick=args.quick)

