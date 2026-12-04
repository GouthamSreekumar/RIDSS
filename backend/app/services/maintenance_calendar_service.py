"""
Service layer for Phase C:
- Mechanic Maintenance Calendar aggregation across teams, vehicles, statuses, and blueprint subsystems
- Rescheduling non-completed maintenance work orders with audit logging & team scoping
"""
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.component_maintenance import Component, Maintenance, MaintenanceStatus
from app.models.maintenance_template import MaintenanceChecklistItem
from app.models.race_circuit import Race
from app.models.spare_part import MaintenancePartUsage
from app.models.user import User
from app.models.vehicle import Vehicle
from app.schemas.mechanic import (
    CalendarRaceMarker,
    ChecklistItemResponse,
    MaintenanceCalendarItem,
    MaintenanceCalendarResponse,
    MaintenanceCalendarSummary,
    MaintenanceRescheduleRequest,
    PlannedPartUsageResponse,
)
from app.services.audit import log_audit_event
from app.services.blueprint_registry import BLUEPRINT_PARTS_BY_KEY


def _ensure_utc(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def parse_calendar_range(
    start_str: Optional[str], end_str: Optional[str]
) -> Tuple[datetime, datetime]:
    now = datetime.now(timezone.utc)
    if not start_str and not end_str:
        month_start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        if month_start.month == 12:
            next_month = month_start.replace(year=month_start.year + 1, month=1)
        else:
            next_month = month_start.replace(month=month_start.month + 1)
        return month_start, next_month - timedelta(microseconds=1)

    def _parse_iso(val: str, is_end: bool) -> datetime:
        raw = val.strip()
        try:
            if len(raw) == 10:
                dt = datetime.strptime(raw, "%Y-%m-%d").replace(tzinfo=timezone.utc)
                if is_end:
                    dt = dt + timedelta(days=1) - timedelta(microseconds=1)
                return dt
            parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
            return _ensure_utc(parsed)
        except Exception:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Invalid calendar date format '{val}'. Expected ISO-8601 date or datetime.",
            )

    if start_str and not end_str:
        s_dt = _parse_iso(start_str, False)
        return s_dt, s_dt + timedelta(days=31)
    if end_str and not start_str:
        e_dt = _parse_iso(end_str, True)
        return e_dt - timedelta(days=31), e_dt

    assert start_str is not None and end_str is not None
    s_dt = _parse_iso(start_str, False)
    e_dt = _parse_iso(end_str, True)
    if e_dt < s_dt:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Calendar 'end' date must be on or after 'start' date.",
        )
    if (e_dt - s_dt).days > 366:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Calendar query range cannot exceed 366 days.",
        )
    return s_dt, e_dt


def _build_calendar_item(m: Maintenance, now_utc: datetime) -> MaintenanceCalendarItem:
    m_date = _ensure_utc(m.maintenance_date)
    is_overdue = (
        m.status != MaintenanceStatus.COMPLETED.value and m_date < now_utc
    )

    planned: List[PlannedPartUsageResponse] = []
    has_short = False
    for pu in sorted(m.part_usages or [], key=lambda x: x.usage_id):
        sp = pu.spare_part
        if not sp:
            continue
        would_be_short = (
            m.status != MaintenanceStatus.COMPLETED.value
            and sp.quantity < pu.quantity_planned
        )
        if would_be_short:
            has_short = True
        planned.append(
            PlannedPartUsageResponse(
                usage_id=pu.usage_id,
                spare_part_id=sp.spare_part_id,
                part_name=sp.name,
                part_number=sp.part_number,
                part_key=sp.part_key,
                quantity_planned=pu.quantity_planned,
                current_stock=sp.quantity,
                low_stock_threshold=sp.low_stock_threshold,
                is_low_stock=sp.quantity <= sp.low_stock_threshold,
                would_be_short=would_be_short,
            )
        )

    checklist: List[ChecklistItemResponse] = []
    done_count = 0
    for ci in sorted(m.checklist_items or [], key=lambda x: x.position):
        if ci.done:
            done_count += 1
        checklist.append(
            ChecklistItemResponse(
                checklist_item_id=ci.checklist_item_id,
                maintenance_id=ci.maintenance_id,
                position=ci.position,
                text=ci.text,
                done=ci.done,
                done_by_user_id=ci.done_by_user_id,
                done_by_name=ci.done_by_user.full_name if ci.done_by_user else None,
                done_at=ci.done_at,
            )
        )

    comp = m.component
    return MaintenanceCalendarItem(
        maintenance_id=m.maintenance_id,
        vehicle_id=m.vehicle_id,
        component_id=m.component_id,
        component_name=comp.component_name if comp else None,
        part_key=comp.part_key if comp else None,
        vehicle_chassis=m.vehicle.chassis if m.vehicle else None,
        mechanic_id=m.mechanic_id,
        mechanic_name=m.mechanic.full_name if m.mechanic else None,
        maintenance_date=m.maintenance_date,
        description=m.description,
        status=m.status,
        source_template_id=m.source_template_id,
        source_template_name=m.source_template_name,
        checklist_items=checklist,
        checklist_done_count=done_count,
        checklist_total_count=len(checklist),
        planned_parts=planned,
        is_overdue=is_overdue,
        has_short_parts=has_short,
    )


async def get_mechanic_calendar(
    db: AsyncSession,
    *,
    team_id: Optional[str],
    start: datetime,
    end: datetime,
    vehicle_id: Optional[str] = None,
    status_filter: Optional[str] = None,
    part_key: Optional[str] = None,
) -> MaintenanceCalendarResponse:
    if part_key and part_key not in BLUEPRINT_PARTS_BY_KEY:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Unknown blueprint part_key '{part_key}'.",
        )

    valid_statuses = {
        MaintenanceStatus.SCHEDULED.value,
        MaintenanceStatus.IN_PROGRESS.value,
        MaintenanceStatus.COMPLETED.value,
        "overdue",
    }
    norm_status = status_filter.strip().lower() if status_filter else None
    if norm_status and norm_status != "all" and norm_status not in valid_statuses:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Invalid calendar status filter '{status_filter}'.",
        )

    query = (
        select(Maintenance)
        .join(Vehicle, Maintenance.vehicle_id == Vehicle.vehicle_id)
        .options(
            selectinload(Maintenance.vehicle),
            selectinload(Maintenance.mechanic),
            selectinload(Maintenance.component),
            selectinload(Maintenance.part_usages).selectinload(MaintenancePartUsage.spare_part),
            selectinload(Maintenance.checklist_items).selectinload(MaintenanceChecklistItem.done_by_user),
        )
        .where(
            Maintenance.maintenance_date >= start,
            Maintenance.maintenance_date <= end,
        )
    )

    if team_id:
        query = query.where(Vehicle.team_id == team_id)
    if vehicle_id:
        query = query.where(Maintenance.vehicle_id == vehicle_id)
    if part_key:
        query = query.join(Component, Maintenance.component_id == Component.component_id).where(
            Component.part_key == part_key
        )

    query = query.order_by(Maintenance.maintenance_date.asc())
    res = await db.execute(query)
    rows = res.scalars().all()

    now_utc = datetime.now(timezone.utc)
    all_items = [_build_calendar_item(m, now_utc) for m in rows]

    summary = MaintenanceCalendarSummary(
        total_in_range=len(all_items),
        scheduled_count=sum(
            1 for i in all_items if i.status == MaintenanceStatus.SCHEDULED.value
        ),
        in_progress_count=sum(
            1 for i in all_items if i.status == MaintenanceStatus.IN_PROGRESS.value
        ),
        completed_count=sum(
            1 for i in all_items if i.status == MaintenanceStatus.COMPLETED.value
        ),
        overdue_count=sum(1 for i in all_items if i.is_overdue),
        short_parts_count=sum(1 for i in all_items if i.has_short_parts),
    )

    if norm_status and norm_status != "all":
        if norm_status == "overdue":
            filtered_items = [i for i in all_items if i.is_overdue]
        else:
            filtered_items = [i for i in all_items if i.status == norm_status]
    else:
        filtered_items = all_items

    # Load DB Race calendar markers inside the visible range (non-blocking)
    race_markers: List[CalendarRaceMarker] = []
    try:
        race_res = await db.execute(
            select(Race)
            .where(Race.race_date >= start, Race.race_date <= end)
            .order_by(Race.race_date.asc())
        )
        for r in race_res.scalars().all():
            r_dt = _ensure_utc(r.race_date).astimezone(timezone.utc)
            race_markers.append(
                CalendarRaceMarker(
                    race_name=r.race_name,
                    event_date=r_dt.isoformat().replace("+00:00", "Z"),
                )
            )
    except Exception:
        race_markers = []

    return MaintenanceCalendarResponse(
        start=start,
        end=end,
        summary=summary,
        items=filtered_items,
        race_events=race_markers,
    )


async def reschedule_maintenance_work_order(
    db: AsyncSession,
    *,
    maintenance_id: str,
    team_id: Optional[str],
    payload: MaintenanceRescheduleRequest,
    current_user: User,
    request: Optional[Request] = None,
) -> MaintenanceCalendarItem:
    res = await db.execute(
        select(Maintenance)
        .options(
            selectinload(Maintenance.vehicle),
            selectinload(Maintenance.mechanic),
            selectinload(Maintenance.component),
            selectinload(Maintenance.part_usages).selectinload(MaintenancePartUsage.spare_part),
            selectinload(Maintenance.checklist_items).selectinload(MaintenanceChecklistItem.done_by_user),
        )
        .where(Maintenance.maintenance_id == maintenance_id)
    )
    maint = res.scalar_one_or_none()
    if not maint:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Maintenance work order not found.",
        )
    if team_id and maint.vehicle and maint.vehicle.team_id != team_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: work order belongs to another team.",
        )
    if maint.status == MaintenanceStatus.COMPLETED.value:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Completed maintenance records cannot be rescheduled.",
        )

    old_date_iso = _ensure_utc(maint.maintenance_date).isoformat()
    old_desc = maint.description
    new_date = _ensure_utc(payload.maintenance_date)
    maint.maintenance_date = new_date
    if payload.description is not None:
        maint.description = payload.description

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="maintenance_rescheduled",
        entity_type="Maintenance",
        entity_id=maint.maintenance_id,
        details={
            "vehicle_id": maint.vehicle_id,
            "old_date": old_date_iso,
            "new_date": new_date.isoformat(),
            "old_description": old_desc,
            "new_description": maint.description,
        },
        request=request,
    )

    await db.commit()
    await db.refresh(maint)
    return _build_calendar_item(maint, datetime.now(timezone.utc))
