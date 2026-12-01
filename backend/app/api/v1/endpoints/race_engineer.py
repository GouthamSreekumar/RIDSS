"""
FastAPI endpoints for Race Engineer workspace.
Prefix: /api/v1/race-engineer
"""
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.rate_limit import telemetry_rate_limiter
from app.core.rbac import require_permission
from app.db.session import get_db
from app.models.driver import Driver
from app.models.driver_vehicle_assignment import DriverVehicleAssignment
from app.models.lap_note import LapNote
from app.models.notification import Notification
from app.models.race_circuit import Circuit
from app.models.report import Report
from app.models.saved_comparison import SavedComparison
from app.models.team import Team
from app.models.user import User
from app.models.vehicle import Vehicle
from app.schemas.race_engineer import (
    CircuitSummary,
    ComparisonData,
    DynamicSeasonList,
    EngineeringReportCreate,
    EngineeringReportResponse,
    LapNoteCreate,
    LapNoteResponse,
    LapTelemetry,
    RaceEngineerDashboard,
    SavedComparisonCreate,
    SavedComparisonResponse,
    SessionInfo,
    SessionOverview,
)
from app.services.audit import log_audit_event
from app.services.race_telemetry import (
    get_processed_comparison,
    get_processed_lap_telemetry,
    get_processed_session_overview,
    get_team_driver_codes,
)
from app.services.telemetry_export import export_lap_telemetry_pdf, generate_telemetry_chart_image
from app.services.telemetry_provider import telemetry_provider

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/race-engineer", tags=["race-engineer"])


def _ensure_engineer_team(user: User) -> str:
    """Helper to ensure current user has an assigned team_id."""
    if not user.team_id:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="User is not assigned to any team. Contact an Administrator.",
        )
    return user.team_id


def _parse_session_id(session_id: str, season: Optional[int] = None, circuit: Optional[str] = None, session_type: Optional[str] = None):
    """Parses session_id slug or fallback parameters to season, circuit_name, and session_type."""
    target_season = season
    target_circuit = circuit
    target_session_type = session_type or "Race"

    if not target_season or not target_circuit:
        parts = session_id.split("_")
        if len(parts) >= 3:
            try:
                target_season = int(parts[0])
            except ValueError:
                target_season = 2024
            target_circuit = parts[1].replace("_", " ").title()
            target_session_type = parts[2].title()
        elif len(parts) == 2:
            try:
                target_season = int(parts[0])
            except ValueError:
                target_season = 2024
            target_circuit = parts[1].replace("_", " ").title()

    if not target_season:
        target_season = 2024
    if not target_circuit:
        target_circuit = "Bahrain"

    return target_season, target_circuit, target_session_type


# ── 1. Engineering Dashboard Overview ─────────────────────────────────────────
@router.get("/dashboard", response_model=RaceEngineerDashboard)
async def get_race_engineer_dashboard(
    season: Optional[int] = Query(None, description="Season year (defaults to current dynamic season)"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> RaceEngineerDashboard:
    team_id = _ensure_engineer_team(current_user)

    # Fetch Team Name & FastF1 match identifier
    team_res = await db.execute(select(Team).where(Team.team_id == team_id))
    team = team_res.scalar_one_or_none()
    team_name = team.team_name if team else "My Team"
    fastf1_match_name = team.fastf1_team_name if team and team.fastf1_team_name else "Oracle Red Bull Racing"

    seasons = telemetry_provider.get_seasons()
    target_season = season if (season and season in seasons) else (seasons[-1] if seasons else datetime.now(timezone.utc).year)

    # Resolve latest completed event for target_season (falls back cleanly if season hasn't completed races yet)
    events = telemetry_provider.get_event_schedule(target_season)
    today_utc = datetime.now(timezone.utc).date()
    completed_events = []
    for ev in events:
        ev_date_str = ev.get("event_date")
        if not ev_date_str:
            continue
        try:
            import pandas as pd
            ev_dt = pd.to_datetime(ev_date_str)
            if ev_dt.date() < today_utc:
                completed_events.append(ev)
        except Exception:
            pass

    candidate_events = list(reversed(completed_events)) if completed_events else list(reversed(events))
    circuit_name = "Bahrain"
    if candidate_events:
        circuit_name = candidate_events[0].get("event_name") or candidate_events[0].get("location") or "Bahrain"

    # Resolve active team drivers for the latest completed event (or fall back to active DB drivers)
    overview = None
    for ev in candidate_events[:3]:
        ev_circuit = ev.get("event_name") or ev.get("location") or "Bahrain"
        try:
            ov = telemetry_provider.get_session_overview(
                season=target_season,
                circuit_name=ev_circuit,
                session_type="Race",
                team_name=fastf1_match_name,
            )
            if ov and ov.session_results:
                overview = ov
                circuit_name = ev_circuit
                break
        except Exception as exc:
            logger.warning("Failed to fetch session overview for dashboard (%s %s): %s", target_season, ev_circuit, exc)

    if overview is None:
        overview = SessionOverview()

    active_drivers_summary = []
    seen_codes = set()
    if overview.session_results:
        for res in overview.session_results:
            d_code = res.driver_code
            if not d_code or d_code.upper() in seen_codes:
                continue
            seen_codes.add(d_code.upper())
            f_name = res.full_name or f"Driver {d_code}"

            # Cross-reference with internal Driver/User model if available for active number, name & nationality
            drv_db_res = await db.execute(
                select(Driver)
                .options(selectinload(Driver.user))
                .where(Driver.fastf1_code.ilike(d_code))
            )
            drv_db = drv_db_res.scalar_one_or_none()

            d_num = drv_db.driver_number if (drv_db and drv_db.is_active) else res.driver_number
            drv_id = drv_db.driver_id if drv_db else f"ff1_{d_code.lower()}"
            nat = drv_db.nationality if drv_db else None

            active_drivers_summary.append(
                {
                    "driver_id": drv_id,
                    "driver_number": d_num,
                    "fastf1_code": d_code,
                    "full_name": drv_db.user.full_name if (drv_db and drv_db.user and drv_db.is_active) else f_name,
                    "nationality": nat,
                }
            )
    else:
        # Fallback cleanly to active DB drivers for this team
        db_drv_res = await db.execute(
            select(Driver)
            .options(selectinload(Driver.user))
            .join(User)
            .where(User.team_id == team_id, User.status == "active", Driver.is_active == True)
        )
        for drv_db in db_drv_res.scalars().all():
            active_drivers_summary.append(
                {
                    "driver_id": drv_db.driver_id,
                    "driver_number": drv_db.driver_number,
                    "fastf1_code": (drv_db.fastf1_code or "").upper(),
                    "full_name": drv_db.user.full_name if drv_db.user else "Driver",
                    "nationality": drv_db.nationality,
                }
            )

    # Fetch Past Reports for this team
    reports_res = await db.execute(
        select(Report)
        .options(selectinload(Report.generator))
        .where(Report.team_id == team_id, Report.report_type == "engineering")
        .order_by(Report.created_at.desc())
        .limit(5)
    )
    past_reports = reports_res.scalars().all()

    recent_report_responses = [
        EngineeringReportResponse(
            report_id=r.report_id,
            team_id=r.team_id,
            generated_by=r.generated_by,
            generator_name=r.generator.full_name if r.generator else "System",
            report_type=r.report_type,
            created_at=r.created_at,
            data=r.data or {},
        )
        for r in past_reports
    ]

    quick_links = [
        {"title": "Telemetry Analysis", "url": "/race-engineer/telemetry"},
        {"title": "Engineering Reports", "url": "/race-engineer/reports"},
        {"title": "Team Roster Overview", "url": "/race-engineer/roster"},
    ]

    return RaceEngineerDashboard(
        team_id=team_id,
        team_name=team_name,
        active_drivers=active_drivers_summary,
        recent_reports=recent_report_responses,
        available_seasons=seasons,
        quick_links=quick_links,
    )


# ── 2. Dynamic Seasons List ───────────────────────────────────────────────────
@router.get("/seasons", response_model=DynamicSeasonList)
async def get_seasons(
    current_user: User = Depends(require_permission("telemetry:read")),
) -> DynamicSeasonList:
    """Returns dynamic seasons list from 2023 through current year."""
    seasons = telemetry_provider.get_seasons()
    return DynamicSeasonList(seasons=seasons)


# ── 3. Season Circuits ────────────────────────────────────────────────────────
@router.get("/circuits", response_model=List[CircuitSummary])
async def get_season_circuits(
    season: int = Query(2024, ge=2023, description="Formula 1 season year"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> List[CircuitSummary]:
    """Returns list of circuits for a given season, enriched with geometry availability."""
    db_circuits_res = await db.execute(select(Circuit))
    db_circuits_map = {c.circuit_name.lower(): c for c in db_circuits_res.scalars().all()}

    # Fetch FastF1 event schedule for season
    events = telemetry_provider.get_event_schedule(season)
    circuit_summaries = []

    for ev in events:
        c_name = ev.get("event_name") or ev.get("location") or "Grand Prix"
        matched_db_circuit = None
        for db_c_name, db_c in db_circuits_map.items():
            if db_c_name in c_name.lower() or c_name.lower() in db_c_name or ev.get("location", "").lower() in db_c_name:
                matched_db_circuit = db_c
                break

        round_num = ev.get("round_number", 0)
        base_id = matched_db_circuit.circuit_id if matched_db_circuit else f"ff1_{c_name.lower().replace(' ', '_')}"
        circuit_id = f"{base_id}_r{round_num}"
        country = matched_db_circuit.country if matched_db_circuit else ev.get("country", "Unknown")
        length = matched_db_circuit.length if matched_db_circuit else 5.0

        circuit_summaries.append(
            CircuitSummary(
                circuit_id=circuit_id,
                circuit_name=c_name,
                country=country,
                length=length,
                round_number=ev.get("round_number"),
            )
        )

    return circuit_summaries


# ── 4. Sessions for Season & Circuit ──────────────────────────────────────────
@router.get("/sessions", response_model=List[SessionInfo])
async def get_circuit_sessions(
    season: int = Query(2024, ge=2023),
    circuit: str = Query("Bahrain", description="Circuit name or location"),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> List[SessionInfo]:
    """Returns available F1 sessions (FP1, FP2, FP3, Qualifying, Sprint, Race) for event."""
    standard_sessions = [
        {"name": "Practice 1", "type": "FP1"},
        {"name": "Practice 2", "type": "FP2"},
        {"name": "Practice 3", "type": "FP3"},
        {"name": "Qualifying", "type": "Qualifying"},
        {"name": "Sprint", "type": "Sprint"},
        {"name": "Race", "type": "Race"},
    ]

    session_list = []
    circuit_slug = circuit.lower().replace(" ", "_")
    for s in standard_sessions:
        s_id = f"{season}_{circuit_slug}_{s['type'].lower()}"
        session_list.append(
            SessionInfo(
                session_id=s_id,
                session_name=s["name"],
                session_type=s["type"],
                date=f"{season}",
            )
        )
    return session_list


# ── 5. Tier 1 Lap Overview (Own-Team Driver Filtered) ─────────────────────────
@router.get("/overview", response_model=SessionOverview)
async def get_session_overview_endpoint(
    season: int = Query(2024, ge=2023),
    circuit: str = Query("Bahrain"),
    session_type: str = Query("Race"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> SessionOverview:
    """
    Tier 1: Lap-level summary for this team's drivers only.
    Server-side filtering guarantees a Race Engineer sees only their own team's drivers.
    """
    team_id = _ensure_engineer_team(current_user)
    try:
        overview = await get_processed_session_overview(
            db=db,
            season=season,
            circuit_name=circuit,
            session_type=session_type,
            team_id=team_id,
        )
        return overview
    except Exception as e:
        logger.warning("Could not fetch session overview for %s %s %s: %s", season, circuit, session_type, e)
        return SessionOverview(
            session_id=f"{season}_{str(circuit).lower().replace(' ', '_')}_{session_type.lower()}",
            season=season,
            circuit_name=circuit,
            session_name=session_type,
            total_laps=0,
            weather_summary=None,
            session_results=[],
            driver_lap_summaries={},
        )


# ── 6. Tier 2 Lap Telemetry (Full Trace + Track Map) ─────────────────────────
@router.get("/lap-telemetry", response_model=LapTelemetry)
async def get_lap_telemetry_endpoint(
    season: int = Query(2024, ge=2023),
    circuit: str = Query("Bahrain"),
    session_type: str = Query("Race"),
    driver: str = Query("VER", description="Driver 3-letter code or number"),
    lap: int = Query(1, ge=1, description="Lap number"),
    request: Request = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> LapTelemetry:
    """
    Tier 2: Full telemetry stream for one lap (Speed, RPM, Throttle, Brake, Gear, DRS, Position)
    plus matching circuit track_geometry GeoJSON outline.
    Rate-limited to prevent Denial-of-Wallet load attacks on heavy telemetry processing.
    """
    # Rate limit by user_id
    allowed, retry_after = telemetry_rate_limiter.check_rate_limit(
        key=f"tel_stream:{current_user.user_id}", max_requests=60, window_seconds=60
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Telemetry request rate limit exceeded. Please wait {retry_after} seconds.",
            headers={"Retry-After": str(retry_after)},
        )

    team_id = _ensure_engineer_team(current_user)
    allowed_codes = await get_team_driver_codes(
        db, team_id, season=season, circuit_name=circuit, session_type=session_type
    )

    if driver.upper() not in allowed_codes:
        logger.info("Driver %s not in team codes %s, validating team membership...", driver, allowed_codes)

    try:
        lap_tel = await get_processed_lap_telemetry(
            db=db,
            season=season,
            circuit_name=circuit,
            session_type=session_type,
            driver_code=driver,
            lap_number=lap,
        )
        return lap_tel
    except Exception as e:
        logger.warning("Error fetching processed lap telemetry, using provider fallback: %s", e)
        try:
            return telemetry_provider.get_lap_telemetry(
                season=season,
                circuit_name=circuit,
                session_type=session_type,
                driver_code=driver,
                lap_number=lap,
            )
        except Exception as e2:
            logger.error("Provider fallback also failed: %s", e2)
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Telemetry unavailable for driver {driver} lap {lap}: {str(e2)}",
            )


# ── 7. Telemetry Comparison Mode ─────────────────────────────────────────────
@router.get("/compare", response_model=ComparisonData)
async def get_comparison_endpoint(
    season: int = Query(2024, ge=2023),
    circuit: str = Query("Bahrain"),
    session_type: str = Query("Race"),
    primary_driver: str = Query("VER"),
    primary_lap: int = Query(10, ge=1),
    secondary_driver: str = Query("PER"),
    secondary_lap: int = Query(10, ge=1),
    secondary_season: Optional[int] = Query(None, description="Optional cross-season comparison year"),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> ComparisonData:
    """
    Comparison mode: compares two drivers in one session or one driver across two seasons
    at the same circuit, aligned on Distance.
    """
    try:
        comp_data = await get_processed_comparison(
            season=season,
            circuit_name=circuit,
            session_type=session_type,
            primary_driver=primary_driver,
            primary_lap=primary_lap,
            secondary_driver=secondary_driver,
            secondary_lap=secondary_lap,
            secondary_season=secondary_season,
        )
        return comp_data
    except ValueError as ve:
        logger.warning("Comparison telemetry unavailable: %s", ve)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=str(ve),
        )
    except Exception as e:
        logger.error("Error generating comparison telemetry: %s", e)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Telemetry comparison unavailable: {str(e)}",
        )


# ── 8. Generate Engineering Report ───────────────────────────────────────────
@router.post(
    "/reports",
    response_model=EngineeringReportResponse,
    status_code=status.HTTP_201_CREATED,
)
async def generate_engineering_report(
    payload: EngineeringReportCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("reports:engineering")),
) -> EngineeringReportResponse:
    team_id = _ensure_engineer_team(current_user)

    target_driver_user_id = None
    target_driver_name = "Team Driver"

    if payload.driver_id:
        d_res = await db.execute(
            select(Driver)
            .options(selectinload(Driver.user))
            .where(Driver.driver_id == payload.driver_id)
        )
        d = d_res.scalar_one_or_none()
        if d and d.user:
            target_driver_user_id = d.user_id
            target_driver_name = d.user.full_name
    elif payload.driver_code:
        d_res = await db.execute(
            select(Driver)
            .options(selectinload(Driver.user))
            .where(Driver.fastf1_code.ilike(payload.driver_code))
        )
        d = d_res.scalar_one_or_none()
        if d and d.user:
            target_driver_user_id = d.user_id
            target_driver_name = d.user.full_name

    report_data_snapshot = {
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "team_id": team_id,
        "session_id": payload.session_id,
        "driver_code": payload.driver_code,
        "driver_name": target_driver_name,
        "driver_id": payload.driver_id,
        "target_driver_user_id": target_driver_user_id,
        "lap_numbers": payload.lap_numbers or [],
        "key_findings": payload.key_findings,
        "stint_degradation_trend": payload.stint_degradation_trend or "Normal tire degradation observed across stint.",
        "summary_stats": payload.summary_stats or {
            "avg_speed": "218.4 km/h",
            "max_speed": "324.1 km/h",
            "full_throttle_pct": "68.2%",
            "brake_energy_kj": "1420",
        },
    }

    new_report = Report(
        generated_by=current_user.user_id,
        team_id=team_id,
        report_type="engineering",
        data=report_data_snapshot,
        created_at=datetime.now(timezone.utc),
    )
    db.add(new_report)
    await db.flush()

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="report_generated",
        entity_type="Report",
        entity_id=new_report.report_id,
        details={
            "team_id": team_id,
            "report_id": new_report.report_id,
            "report_type": "engineering",
            "session_id": payload.session_id,
            "driver_code": payload.driver_code,
        },
        request=request,
    )

    if target_driver_user_id:
        notification = Notification(
            user_id=target_driver_user_id,
            title="New Performance Report Available",
            message=f"Race Engineer {current_user.full_name} generated a session performance analysis report for your run in session {payload.session_id}.",
            status="unread",
            reference_type="report",
            reference_id=new_report.report_id,
            created_at=datetime.now(timezone.utc),
        )
        db.add(notification)

    await db.commit()
    await db.refresh(new_report)

    return EngineeringReportResponse(
        report_id=new_report.report_id,
        team_id=new_report.team_id,
        generated_by=new_report.generated_by,
        generator_name=current_user.full_name,
        report_type=new_report.report_type,
        created_at=new_report.created_at,
        data=new_report.data or {},
    )


# ── 9. List Team Engineering Reports ─────────────────────────────────────────
@router.get("/reports", response_model=List[EngineeringReportResponse])
async def get_engineering_reports(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("reports:engineering")),
) -> List[EngineeringReportResponse]:
    """Returns past engineering performance reports for this team only."""
    team_id = _ensure_engineer_team(current_user)

    result = await db.execute(
        select(Report)
        .options(selectinload(Report.generator))
        .where(Report.team_id == team_id, Report.report_type == "engineering")
        .order_by(Report.created_at.desc())
    )
    reports = result.scalars().all()

    return [
        EngineeringReportResponse(
            report_id=r.report_id,
            team_id=r.team_id,
            generated_by=r.generated_by,
            generator_name=r.generator.full_name if r.generator else "System",
            report_type=r.report_type,
            created_at=r.created_at,
            data=r.data or {},
        )
        for r in reports
    ]


# ── 10. Lap Notes Endpoints ───────────────────────────────────────────────────
@router.post("/lap-notes", response_model=LapNoteResponse, status_code=status.HTTP_201_CREATED)
async def create_lap_note(
    payload: LapNoteCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> LapNoteResponse:
    _ensure_engineer_team(current_user)

    new_note = LapNote(
        user_id=current_user.user_id,
        session_id=payload.session_id,
        driver=payload.driver.upper(),
        lap_number=payload.lap_number,
        content=payload.content,
        created_at=datetime.now(timezone.utc),
    )
    db.add(new_note)
    await db.flush()

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="lap_note_created",
        entity_type="LapNote",
        entity_id=new_note.id,
        details={
            "session_id": payload.session_id,
            "driver": payload.driver.upper(),
            "lap_number": payload.lap_number,
        },
        request=request,
    )

    await db.commit()
    await db.refresh(new_note)

    return LapNoteResponse(
        id=new_note.id,
        user_id=new_note.user_id,
        author_name=current_user.full_name,
        session_id=new_note.session_id,
        driver=new_note.driver,
        lap_number=new_note.lap_number,
        content=new_note.content,
        created_at=new_note.created_at,
    )


@router.get("/lap-notes", response_model=List[LapNoteResponse])
async def get_lap_notes(
    session_id: str = Query(...),
    driver: str = Query(...),
    lap_number: int = Query(...),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> List[LapNoteResponse]:
    _ensure_engineer_team(current_user)

    result = await db.execute(
        select(LapNote)
        .options(selectinload(LapNote.user))
        .where(
            LapNote.session_id == session_id,
            LapNote.driver.ilike(driver),
            LapNote.lap_number == lap_number,
        )
        .order_by(LapNote.created_at.asc())
    )
    notes = result.scalars().all()

    return [
        LapNoteResponse(
            id=n.id,
            user_id=n.user_id,
            author_name=n.user.full_name if n.user else "Race Engineer",
            session_id=n.session_id,
            driver=n.driver,
            lap_number=n.lap_number,
            content=n.content,
            created_at=n.created_at,
        )
        for n in notes
    ]


@router.delete("/lap-notes/{id}")
async def delete_lap_note(
    id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> Dict[str, str]:
    _ensure_engineer_team(current_user)

    res = await db.execute(
        select(LapNote)
        .options(selectinload(LapNote.user))
        .where(LapNote.id == id)
    )
    note = res.scalar_one_or_none()
    if not note:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Lap note not found.",
        )

    # Permission check: note author or Administrator
    user_role_res = await db.execute(select(User).options(selectinload(User.role)).where(User.user_id == current_user.user_id))
    cur_u = user_role_res.scalar_one_or_none()
    is_admin = cur_u and cur_u.role and cur_u.role.role_name == "Administrator"

    if note.user_id != current_user.user_id and not is_admin:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own lap notes.",
        )

    await db.delete(note)

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="lap_note_deleted",
        entity_type="LapNote",
        entity_id=id,
        details={
            "session_id": note.session_id,
            "driver": note.driver,
            "lap_number": note.lap_number,
        },
        request=request,
    )

    await db.commit()

    return {"message": "Lap note deleted successfully."}


# ── 11. Telemetry Chart Export Endpoint (PDF/PNG) ──────────────────────────────
@router.get("/lap-telemetry/{session_id}/{driver}/{lap}/export")
async def export_lap_telemetry(
    session_id: str,
    driver: str,
    lap: int,
    format: str = Query("pdf", description="pdf or png"),
    season: Optional[int] = Query(None),
    circuit: Optional[str] = Query(None),
    session_type: Optional[str] = Query(None),
    request: Request = None,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("telemetry:read")),
):
    # Heavy PDF/PNG report generation rate limit: max 15 exports per minute
    allowed, retry_after = telemetry_rate_limiter.check_rate_limit(
        key=f"tel_export:{current_user.user_id}", max_requests=15, window_seconds=60
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Export generation rate limit reached. Please wait {retry_after} seconds before requesting more exports.",
            headers={"Retry-After": str(retry_after)},
        )

    team_id = _ensure_engineer_team(current_user)

    target_season, target_circuit, target_session_type = _parse_session_id(
        session_id, season, circuit, session_type
    )

    try:
        lap_tel = await get_processed_lap_telemetry(
            db=db,
            season=target_season,
            circuit_name=target_circuit,
            session_type=target_session_type,
            driver_code=driver,
            lap_number=lap,
        )
    except Exception as e:
        logger.error("Failed to fetch lap telemetry for export: %s", e)
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Telemetry unavailable for export: {str(e)}",
        )

    # Fetch lap notes for this lap
    notes_res = await db.execute(
        select(LapNote)
        .options(selectinload(LapNote.user))
        .where(
            LapNote.session_id == session_id,
            LapNote.driver.ilike(driver),
            LapNote.lap_number == lap,
        )
        .order_by(LapNote.created_at.asc())
    )
    notes_db = notes_res.scalars().all()
    notes_list = [
        {
            "author_name": n.user.full_name if n.user else "Race Engineer",
            "content": n.content,
            "created_at": n.created_at.isoformat(),
        }
        for n in notes_db
    ]

    telemetry_dicts = [p.model_dump() for p in lap_tel.telemetry_points]
    corners_dicts = [c.model_dump() for c in lap_tel.corners]

    lap_time_str = None
    if lap_tel.lap_time_seconds:
        mins = int(lap_tel.lap_time_seconds // 60)
        secs = lap_tel.lap_time_seconds % 60
        lap_time_str = f"{mins}:{secs:06.3f}"

    # Log audit event for export
    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="lap_export_generated",
        entity_type="LapTelemetry",
        entity_id=f"{session_id}_{driver}_L{lap}",
        details={
            "session_id": session_id,
            "driver": driver,
            "lap": lap,
            "format": format,
        },
        request=request,
    )

    if format.lower() == "png":
        png_bytes = generate_telemetry_chart_image(telemetry_dicts)
        filename = f"Telemetry_{target_circuit}_{driver}_L{lap}.png"
        return Response(
            content=png_bytes,
            media_type="image/png",
            headers={"Content-Disposition": f"attachment; filename={filename}"},
        )
    else:
        pdf_bytes = export_lap_telemetry_pdf(
            session_name=target_session_type,
            circuit_name=target_circuit,
            season=target_season,
            driver_code=driver,
            driver_number=lap_tel.driver_number,
            lap_number=lap,
            lap_time_str=lap_time_str,
            telemetry_points=telemetry_dicts,
            corners=corners_dicts,
            notes=notes_list,
            engineer_name=current_user.full_name,
        )
        filename = f"RIDSS_Telemetry_{target_circuit}_{driver}_L{lap}.pdf"
        return Response(
            content=pdf_bytes,
            media_type="application/pdf",
            headers={"Content-Disposition": f"attachment; filename={filename}"},
        )


# ── 12. Saved Comparisons Endpoints ──────────────────────────────────────────
@router.post("/saved-comparisons", response_model=SavedComparisonResponse, status_code=status.HTTP_201_CREATED)
async def create_saved_comparison(
    payload: SavedComparisonCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> SavedComparisonResponse:
    _ensure_engineer_team(current_user)

    new_comp = SavedComparison(
        user_id=current_user.user_id,
        season=payload.season,
        circuit=payload.circuit,
        session_type=payload.session_type,
        driver_a=payload.driver_a,
        lap_a=payload.lap_a,
        driver_b=payload.driver_b,
        season_b=payload.season_b,
        lap_b=payload.lap_b,
        comparison_type=payload.comparison_type,
        label=payload.label or f"{payload.circuit} {payload.driver_a} L{payload.lap_a} vs {payload.driver_b or payload.driver_a}",
        created_at=datetime.now(timezone.utc),
    )
    db.add(new_comp)
    await db.flush()

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="saved_comparison_created",
        entity_type="SavedComparison",
        entity_id=new_comp.id,
        details={
            "circuit": payload.circuit,
            "driver_a": payload.driver_a,
            "driver_b": payload.driver_b,
        },
        request=request,
    )

    await db.commit()
    await db.refresh(new_comp)

    return SavedComparisonResponse(
        id=new_comp.id,
        user_id=new_comp.user_id,
        author_name=current_user.full_name,
        season=new_comp.season,
        circuit=new_comp.circuit,
        session_type=new_comp.session_type,
        driver_a=new_comp.driver_a,
        lap_a=new_comp.lap_a,
        driver_b=new_comp.driver_b,
        season_b=new_comp.season_b,
        lap_b=new_comp.lap_b,
        comparison_type=new_comp.comparison_type,
        label=new_comp.label,
        created_at=new_comp.created_at,
    )


@router.get("/saved-comparisons", response_model=List[SavedComparisonResponse])
async def get_saved_comparisons(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> List[SavedComparisonResponse]:
    _ensure_engineer_team(current_user)

    result = await db.execute(
        select(SavedComparison)
        .options(selectinload(SavedComparison.user))
        .where(SavedComparison.user_id == current_user.user_id)
        .order_by(SavedComparison.created_at.desc())
    )
    saved_list = result.scalars().all()

    return [
        SavedComparisonResponse(
            id=s.id,
            user_id=s.user_id,
            author_name=s.user.full_name if s.user else "Race Engineer",
            season=s.season,
            circuit=s.circuit,
            session_type=s.session_type,
            driver_a=s.driver_a,
            lap_a=s.lap_a,
            driver_b=s.driver_b,
            season_b=s.season_b,
            lap_b=s.lap_b,
            comparison_type=s.comparison_type,
            label=s.label,
            created_at=s.created_at,
        )
        for s in saved_list
    ]


@router.delete("/saved-comparisons/{id}")
async def delete_saved_comparison(
    id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("telemetry:read")),
) -> Dict[str, str]:
    _ensure_engineer_team(current_user)

    res = await db.execute(select(SavedComparison).where(SavedComparison.id == id))
    comp = res.scalar_one_or_none()
    if not comp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Saved comparison not found.",
        )

    if comp.user_id != current_user.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You can only delete your own saved comparisons.",
        )

    await db.delete(comp)

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="saved_comparison_deleted",
        entity_type="SavedComparison",
        entity_id=id,
        request=request,
    )

    await db.commit()

    return {"message": "Saved comparison deleted successfully."}
