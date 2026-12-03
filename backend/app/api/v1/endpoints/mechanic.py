"""
FastAPI endpoints for Mechanic Module workspace.
Prefix: /api/v1/mechanic
"""
import json
import logging
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.rbac import require_permission
from app.db.session import get_db
from app.models.audit import AuditLog
from app.models.component_maintenance import Component, Maintenance, MaintenanceStatus
from app.models.driver import Driver
from app.models.driver_vehicle_assignment import DriverVehicleAssignment
from app.models.maintenance_template import MaintenanceChecklistItem
from app.models.spare_part import MaintenancePartUsage
from app.models.user import User
from app.models.vehicle import Vehicle
from app.schemas.mechanic import (
    BlueprintPartResponse,
    ChecklistItemResponse,
    ChecklistItemToggleRequest,
    ComponentCreate,
    ComponentResponse,
    ComponentStatusUpdate,
    MaintenanceCreate,
    MaintenanceCalendarItem,
    MaintenanceCalendarResponse,
    MaintenanceRescheduleRequest,
    MaintenanceResponse,
    MaintenanceTemplateCreate,
    MaintenanceTemplateResponse,
    MaintenanceTemplateUpdate,
    MaintenanceUpdate,
    MechanicDashboardSummary,
    PlannedPartUsageResponse,
    SparePartAdjustRequest,
    SparePartCreate,
    SparePartReceiveRequest,
    SparePartResponse,
    SparePartUpdate,
    StockMovementResponse,
    VehicleBlueprintResponse,
    VehicleComponentDetailResponse,
    VehicleHealthSummary,
)
from app.services.audit import log_audit_event
from app.services.blueprint_registry import (
    BLUEPRINT_PARTS,
    BLUEPRINT_PARTS_BY_KEY,
    map_component_name_to_part_key,
    rollup_part_status,
)
from app.services.maintenance_calendar_service import (
    get_mechanic_calendar,
    parse_calendar_range,
    reschedule_maintenance_work_order,
)
from app.services.maintenance_templates_service import (
    copy_checklist_to_maintenance,
    create_template,
    duplicate_template,
    list_templates,
    set_template_active,
    toggle_checklist_item,
    update_template,
    validate_checklist_before_completion,
)
from app.services.mechanic_health import (
    get_vehicle_health,
    notify_team_managers_on_critical_health,
)
from app.services.spare_parts_service import (
    adjust_spare_part_stock,
    attach_planned_parts_to_maintenance,
    count_low_stock_parts,
    create_spare_part,
    get_planned_parts_responses,
    handle_maintenance_completion_parts,
    list_spare_part_movements,
    list_spare_parts,
    receive_spare_part_stock,
    require_mechanic_only_permission,
    set_spare_part_active,
    update_spare_part,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/mechanic", tags=["mechanic"])


# ── Helper ───────────────────────────────────────────────────────────────────
def _get_user_team_filter(user: User):
    """Returns team_id if set on user, or None."""
    return user.team_id


def _verify_vehicle_team_access(vehicle: Optional[Vehicle], current_user: User) -> Vehicle:
    """Ensure the target vehicle exists (404) and belongs to the user's team (403)."""
    if not vehicle:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Vehicle not found.")
    if current_user.team_id and vehicle.team_id != current_user.team_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied. Vehicle belongs to a different team.",
        )
    return vehicle


def _maintenance_to_response(
    m: Maintenance,
    vehicle_chassis: Optional[str] = None,
    planned_parts: Optional[List[PlannedPartUsageResponse]] = None,
) -> MaintenanceResponse:
    parts_out: List[PlannedPartUsageResponse] = planned_parts or []
    if not parts_out and "part_usages" in m.__dict__ and m.part_usages:
        for u in m.part_usages:
            sp = u.spare_part
            if sp:
                parts_out.append(
                    PlannedPartUsageResponse(
                        usage_id=u.usage_id,
                        spare_part_id=sp.spare_part_id,
                        part_name=sp.name,
                        part_number=sp.part_number,
                        part_key=sp.part_key,
                        quantity_planned=u.quantity_planned,
                        current_stock=sp.quantity,
                        low_stock_threshold=sp.low_stock_threshold,
                        is_low_stock=sp.quantity <= sp.low_stock_threshold,
                        would_be_short=sp.quantity < u.quantity_planned,
                    )
                )

    checklist_out: List[ChecklistItemResponse] = []
    if "checklist_items" in m.__dict__ and m.checklist_items:
        for ci in sorted(m.checklist_items, key=lambda x: x.position):
            done_user = ci.done_by_user if "done_by_user" in ci.__dict__ else None
            checklist_out.append(
                ChecklistItemResponse(
                    checklist_item_id=ci.checklist_item_id,
                    maintenance_id=ci.maintenance_id,
                    position=ci.position,
                    text=ci.text,
                    done=bool(ci.done),
                    done_by_user_id=ci.done_by_user_id,
                    done_by_name=done_user.full_name if done_user else None,
                    done_at=ci.done_at,
                )
            )
    done_cnt = sum(1 for item in checklist_out if item.done)

    return MaintenanceResponse(
        maintenance_id=m.maintenance_id,
        vehicle_id=m.vehicle_id,
        component_id=m.component_id,
        vehicle_chassis=vehicle_chassis or (m.vehicle.chassis if m.vehicle else None),
        mechanic_id=m.mechanic_id,
        mechanic_name=m.mechanic.full_name if m.mechanic else None,
        maintenance_date=m.maintenance_date,
        description=m.description,
        status=m.status,
        source_template_id=getattr(m, "source_template_id", None),
        source_template_name=getattr(m, "source_template_name", None),
        checklist_items=checklist_out,
        checklist_done_count=done_cnt,
        checklist_total_count=len(checklist_out),
        planned_parts=parts_out,
    )


# ── 1. Dashboard Endpoint ───────────────────────────────────────────────────
@router.get("/dashboard", response_model=MechanicDashboardSummary)
async def get_mechanic_dashboard(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("vehicles:read")),
) -> MechanicDashboardSummary:
    team_id = _get_user_team_filter(current_user)

    # Fetch vehicles
    veh_query = select(Vehicle)
    if team_id:
        veh_query = veh_query.where(Vehicle.team_id == team_id)
    veh_res = await db.execute(veh_query)
    vehicles = veh_res.scalars().all()

    total_vehicles = len(vehicles)
    good_count = 0
    needs_attention_count = 0
    critical_count = 0

    for v in vehicles:
        health_info = await get_vehicle_health(db, v.vehicle_id)
        hs = health_info["health_status"]
        if hs == "critical":
            critical_count += 1
        elif hs == "needs_attention":
            needs_attention_count += 1
        else:
            good_count += 1

    # Fetch upcoming maintenance (scheduled or in_progress)
    maint_query = (
        select(Maintenance)
        .options(selectinload(Maintenance.vehicle), selectinload(Maintenance.mechanic))
        .where(Maintenance.status.in_([MaintenanceStatus.SCHEDULED.value, MaintenanceStatus.IN_PROGRESS.value]))
    )
    if team_id:
        maint_query = maint_query.join(Vehicle).where(Vehicle.team_id == team_id)

    maint_query = maint_query.order_by(Maintenance.maintenance_date.asc()).limit(10)
    maint_res = await db.execute(maint_query)
    maintenances = maint_res.scalars().all()

    upcoming_list = [
        MaintenanceResponse(
            maintenance_id=m.maintenance_id,
            vehicle_id=m.vehicle_id,
            vehicle_chassis=m.vehicle.chassis if m.vehicle else None,
            mechanic_id=m.mechanic_id,
            mechanic_name=m.mechanic.full_name if m.mechanic else None,
            maintenance_date=m.maintenance_date,
            description=m.description,
            status=m.status,
        )
        for m in maintenances
    ]

    # Recent Audit Log Activity
    audit_query = (
        select(AuditLog)
        .options(selectinload(AuditLog.user))
        .where(
            or_(
                AuditLog.entity_type.in_(["Component", "Maintenance", "Vehicle", "SparePart"]),
                AuditLog.user_id == current_user.user_id,
            )
        )
        .order_by(AuditLog.created_at.desc())
        .limit(10)
    )
    audit_res = await db.execute(audit_query)
    logs = audit_res.scalars().all()

    recent_activity = []
    for log in logs:
        parsed = None
        if log.details:
            try:
                parsed = json.loads(log.details)
            except Exception:
                parsed = {"raw": log.details}
        recent_activity.append(
            {
                "log_id": log.log_id,
                "user_name": log.user.full_name if log.user else "System",
                "action": log.action,
                "entity_type": log.entity_type,
                "entity_id": log.entity_id,
                "details": parsed,
                "created_at": log.created_at.isoformat(),
            }
        )

    low_stock_parts_count = await count_low_stock_parts(db, team_id)

    return MechanicDashboardSummary(
        total_vehicles=total_vehicles,
        good_count=good_count,
        needs_attention_count=needs_attention_count,
        critical_count=critical_count,
        upcoming_maintenance_count=len(upcoming_list),
        low_stock_parts_count=low_stock_parts_count,
        upcoming_maintenance=upcoming_list,
        recent_activity=recent_activity,
    )


# ── 2. Team Vehicles with Computed Health ──────────────────────────────────
@router.get("/vehicles", response_model=List[VehicleHealthSummary])
async def get_mechanic_vehicles(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("vehicles:read")),
) -> List[VehicleHealthSummary]:
    team_id = _get_user_team_filter(current_user)

    query = select(Vehicle)
    if team_id:
        query = query.where(Vehicle.team_id == team_id)
    veh_res = await db.execute(query)
    vehicles = veh_res.scalars().all()

    # Query active assignments for driver names
    assignments_res = await db.execute(
        select(DriverVehicleAssignment)
        .options(selectinload(DriverVehicleAssignment.driver).selectinload(Driver.user))
        .where(DriverVehicleAssignment.status == "active")
    )
    active_assignments = {a.vehicle_id: a for a in assignments_res.scalars().all()}

    items: List[VehicleHealthSummary] = []
    for v in vehicles:
        health_info = await get_vehicle_health(db, v.vehicle_id)
        assignment = active_assignments.get(v.vehicle_id)
        driver_name = (
            assignment.driver.user.full_name
            if assignment and assignment.driver and assignment.driver.user
            else None
        )

        items.append(
            VehicleHealthSummary(
                vehicle_id=v.vehicle_id,
                team_id=v.team_id,
                chassis=v.chassis,
                engine=v.engine,
                status=v.status,
                health_status=health_info["health_status"],
                critical_count=len(health_info["critical_components"]),
                attention_count=len(health_info["needs_attention_components"]),
                total_components=health_info["total_components"],
                current_driver_name=driver_name,
            )
        )

    return items


# ── 3. Vehicle Components Detail Endpoint ───────────────────────────────────
@router.get("/vehicles/{vehicle_id}/components", response_model=VehicleComponentDetailResponse)
async def get_vehicle_components(
    vehicle_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("components:read")),
) -> VehicleComponentDetailResponse:
    veh_res = await db.execute(select(Vehicle).where(Vehicle.vehicle_id == vehicle_id))
    vehicle = _verify_vehicle_team_access(veh_res.scalar_one_or_none(), current_user)

    health_info = await get_vehicle_health(db, vehicle_id)

    component_items = [
        ComponentResponse(
            component_id=c.component_id,
            vehicle_id=c.vehicle_id,
            component_name=c.component_name,
            part_key=c.part_key,
            status=c.status,
        )
        for c in health_info["components"]
    ]

    return VehicleComponentDetailResponse(
        vehicle_id=vehicle.vehicle_id,
        team_id=vehicle.team_id,
        chassis=vehicle.chassis,
        engine=vehicle.engine,
        status=vehicle.status,
        health_status=health_info["health_status"],
        critical_components=health_info["critical_components"],
        needs_attention_components=health_info["needs_attention_components"],
        components=component_items,
    )


# ── 3a. Vehicle Interactive Blueprint Endpoint ──────────────────────────────
@router.get("/vehicles/{vehicle_id}/blueprint", response_model=VehicleBlueprintResponse)
async def get_vehicle_blueprint(
    vehicle_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("components:read")),
) -> VehicleBlueprintResponse:
    """
    Returns blueprint parts synced with live `Component` rows and vehicle health roll-up.
    Unmapped registry parts return status='not_tracked'.
    """
    veh_res = await db.execute(select(Vehicle).where(Vehicle.vehicle_id == vehicle_id))
    vehicle = _verify_vehicle_team_access(veh_res.scalar_one_or_none(), current_user)

    # Reuse single health roll-up service
    health_info = await get_vehicle_health(db, vehicle_id)
    components = health_info["components"]

    maint_res = await db.execute(
        select(Maintenance)
        .options(selectinload(Maintenance.vehicle), selectinload(Maintenance.mechanic))
        .where(Maintenance.vehicle_id == vehicle_id)
        .order_by(Maintenance.maintenance_date.desc())
    )
    maintenances = maint_res.scalars().all()

    by_part_key: Dict[str, List[Component]] = {spec.part_key: [] for spec in BLUEPRINT_PARTS}
    unmapped_components: List[ComponentResponse] = []

    for comp in components:
        resolved_key = comp.part_key or map_component_name_to_part_key(comp.component_name)
        if resolved_key and resolved_key in BLUEPRINT_PARTS_BY_KEY:
            by_part_key[resolved_key].append(comp)
        else:
            unmapped_components.append(
                ComponentResponse(
                    component_id=comp.component_id,
                    vehicle_id=comp.vehicle_id,
                    component_name=comp.component_name,
                    part_key=comp.part_key,
                    status=comp.status,
                )
            )

    all_team_parts = await list_spare_parts(db, team_id=vehicle.team_id, include_archived=False)
    parts_by_bp_key: Dict[str, List[SparePartResponse]] = {}
    for sp in all_team_parts:
        if sp.part_key:
            parts_by_bp_key.setdefault(sp.part_key, []).append(sp)

    all_team_templates = await list_templates(db, team_id=vehicle.team_id, include_archived=False)
    templates_by_bp_key: Dict[str, List[MaintenanceTemplateResponse]] = {}
    for tpl in all_team_templates:
        if tpl.part_key:
            templates_by_bp_key.setdefault(tpl.part_key, []).append(tpl)

    parts_payload: List[BlueprintPartResponse] = []
    for spec in BLUEPRINT_PARTS:
        matched = by_part_key.get(spec.part_key, [])
        matched_ids = {c.component_id for c in matched}
        part_status = rollup_part_status([c.status for c in matched])

        part_maints = [
            m for m in maintenances
            if m.component_id and m.component_id in matched_ids
        ]
        completed_dates = [
            m.maintenance_date
            for m in part_maints
            if (m.status or "").lower() == MaintenanceStatus.COMPLETED.value
        ]
        open_maints = [
            m
            for m in part_maints
            if (m.status or "").lower() in (MaintenanceStatus.SCHEDULED.value, MaintenanceStatus.IN_PROGRESS.value)
        ]

        last_maint_date = max(completed_dates) if completed_dates else None
        next_due_date = min((m.maintenance_date for m in open_maints), default=None)

        comp_responses = [
            ComponentResponse(
                component_id=c.component_id,
                vehicle_id=c.vehicle_id,
                component_name=c.component_name,
                part_key=c.part_key or spec.part_key,
                status=c.status,
            )
            for c in matched
        ]

        parts_payload.append(
            BlueprintPartResponse(
                part_key=spec.part_key,
                display_name=spec.display_name,
                group=spec.group,
                hotspots={
                    "side": spec.side_hotspot_id,
                    "top": spec.top_hotspot_id,
                },
                status=part_status,
                is_blocking_assignment=(part_status == "critical"),
                components=comp_responses,
                last_maintenance_date=last_maint_date,
                next_due_date=next_due_date,
                open_maintenance_count=len(open_maints),
                recent_maintenance=[_maintenance_to_response(m, vehicle.chassis) for m in part_maints[:5]],
                matching_templates=templates_by_bp_key.get(spec.part_key, []),
                matching_spare_parts=parts_by_bp_key.get(spec.part_key, []),
            )
        )

    return VehicleBlueprintResponse(
        vehicle_id=vehicle.vehicle_id,
        team_id=vehicle.team_id,
        chassis=vehicle.chassis,
        engine=vehicle.engine,
        vehicle_status=vehicle.status,
        health_status=health_info["health_status"],
        is_blocking_assignment=(health_info["health_status"] == "critical"),
        critical_components=health_info["critical_components"],
        needs_attention_components=health_info["needs_attention_components"],
        parts=parts_payload,
        unmapped_components=unmapped_components,
    )


# ── 3b. Add Component to Vehicle Endpoint ──────────────────────────────────
@router.post("/vehicles/{vehicle_id}/components", response_model=ComponentResponse, status_code=status.HTTP_201_CREATED)
async def create_vehicle_component(
    vehicle_id: str,
    payload: ComponentCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("components:update")),
) -> ComponentResponse:
    veh_res = await db.execute(select(Vehicle).where(Vehicle.vehicle_id == vehicle_id))
    vehicle = _verify_vehicle_team_access(veh_res.scalar_one_or_none(), current_user)

    resolved_part_key = payload.part_key or map_component_name_to_part_key(payload.component_name)
    component = Component(
        vehicle_id=vehicle_id,
        component_name=payload.component_name,
        part_key=resolved_part_key,
        status=payload.status,
    )
    db.add(component)
    await db.flush()

    health_info = await get_vehicle_health(db, vehicle_id)

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="component_created",
        entity_type="Component",
        entity_id=component.component_id,
        details={
            "component_name": component.component_name,
            "part_key": component.part_key,
            "vehicle_id": vehicle_id,
            "vehicle_chassis": vehicle.chassis,
            "status": component.status,
            "rolled_up_vehicle_health": health_info["health_status"],
        },
        request=request,
    )

    if health_info["health_status"] == "critical":
        await notify_team_managers_on_critical_health(
            db=db,
            vehicle_id=vehicle_id,
            critical_component_names=health_info["critical_components"],
        )

    await db.commit()
    await db.refresh(component)

    return ComponentResponse(
        component_id=component.component_id,
        vehicle_id=component.vehicle_id,
        component_name=component.component_name,
        part_key=component.part_key,
        status=component.status,
    )


# ── 4. Update Component Status Endpoint ──────────────────────────────────────
@router.patch("/components/{component_id}/status", response_model=ComponentResponse)
async def update_component_status(
    component_id: str,
    payload: ComponentStatusUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("components:update")),
) -> ComponentResponse:
    comp_res = await db.execute(
        select(Component).options(selectinload(Component.vehicle)).where(Component.component_id == component_id)
    )
    component = comp_res.scalar_one_or_none()
    if not component:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Component not found.")
    _verify_vehicle_team_access(component.vehicle, current_user)

    old_status = component.status
    new_status = payload.status
    component.status = new_status

    await db.flush()

    # Recalculate Vehicle Health
    health_info = await get_vehicle_health(db, component.vehicle_id)

    # Log Audit Event
    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="component_status_updated",
        entity_type="Component",
        entity_id=component.component_id,
        details={
            "component_name": component.component_name,
            "vehicle_id": component.vehicle_id,
            "old_status": old_status,
            "new_status": new_status,
            "rolled_up_vehicle_health": health_info["health_status"],
        },
        request=request,
    )

    # Trigger Notification to Team Manager if vehicle health reaches CRITICAL
    if health_info["health_status"] == "critical":
        await notify_team_managers_on_critical_health(
            db=db,
            vehicle_id=component.vehicle_id,
            critical_component_names=health_info["critical_components"],
        )

    await db.commit()
    await db.refresh(component)

    return ComponentResponse(
        component_id=component.component_id,
        vehicle_id=component.vehicle_id,
        component_name=component.component_name,
        part_key=component.part_key,
        status=component.status,
    )


# ── 5. Schedule Maintenance Endpoint ─────────────────────────────────────────
@router.post("/maintenance", response_model=MaintenanceResponse, status_code=status.HTTP_201_CREATED)
async def schedule_maintenance(
    payload: MaintenanceCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("maintenance:create")),
) -> MaintenanceResponse:
    # Verify vehicle exists and belongs to user's team
    veh_res = await db.execute(select(Vehicle).where(Vehicle.vehicle_id == payload.vehicle_id))
    vehicle = _verify_vehicle_team_access(veh_res.scalar_one_or_none(), current_user)

    if payload.component_id:
        c_res = await db.execute(
            select(Component).where(
                Component.component_id == payload.component_id,
                Component.vehicle_id == payload.vehicle_id,
            )
        )
        if not c_res.scalar_one_or_none():
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Component not found for target vehicle.",
            )

    mechanic_id = payload.mechanic_id or current_user.user_id

    # Verify mechanic exists
    mech_res = await db.execute(select(User).where(User.user_id == mechanic_id))
    mechanic = mech_res.scalar_one_or_none()
    if not mechanic:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Mechanic user not found.")

    initial_status = (
        MaintenanceStatus.COMPLETED.value
        if payload.log_as_completed
        else MaintenanceStatus.SCHEDULED.value
    )
    maintenance = Maintenance(
        vehicle_id=payload.vehicle_id,
        component_id=payload.component_id,
        mechanic_id=mechanic_id,
        maintenance_date=payload.maintenance_date,
        description=payload.description,
        status=initial_status,
    )
    db.add(maintenance)
    await db.flush()

    if payload.source_template_id or payload.checklist_items is not None:
        await copy_checklist_to_maintenance(
            db,
            maintenance=maintenance,
            team_id=vehicle.team_id,
            source_template_id=payload.source_template_id,
            custom_checklist_items=payload.checklist_items,
        )

    if payload.planned_parts:
        await attach_planned_parts_to_maintenance(
            db,
            maintenance_id=maintenance.maintenance_id,
            team_id=vehicle.team_id,
            planned_parts=payload.planned_parts,
        )

    completion_parts_info: Dict[str, Any] = {}
    if payload.log_as_completed and payload.planned_parts:
        completion_parts_info = await handle_maintenance_completion_parts(
            db,
            maintenance_id=maintenance.maintenance_id,
            team_id=vehicle.team_id,
            current_user=current_user,
            override_without_parts=False,
            override_reason=None,
        )

    # Log Audit Event
    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="maintenance_scheduled",
        entity_type="Maintenance",
        entity_id=maintenance.maintenance_id,
        details={
            "vehicle_id": payload.vehicle_id,
            "component_id": payload.component_id,
            "vehicle_chassis": vehicle.chassis,
            "mechanic_id": mechanic_id,
            "maintenance_date": payload.maintenance_date.isoformat(),
            "description": payload.description,
            "status": initial_status,
            "source_template_id": maintenance.source_template_id,
            "source_template_name": maintenance.source_template_name,
            "planned_parts": [p.model_dump() for p in payload.planned_parts],
            "parts_result": completion_parts_info or None,
        },
        request=request,
    )

    await db.commit()
    full_m_res = await db.execute(
        select(Maintenance)
        .options(
            selectinload(Maintenance.vehicle),
            selectinload(Maintenance.mechanic),
            selectinload(Maintenance.part_usages).selectinload(MaintenancePartUsage.spare_part),
            selectinload(Maintenance.checklist_items).selectinload(MaintenanceChecklistItem.done_by_user),
        )
        .where(Maintenance.maintenance_id == maintenance.maintenance_id)
    )
    return _maintenance_to_response(full_m_res.scalar_one())


# ── 6. Update Maintenance Status Endpoint ───────────────────────────────────
@router.patch("/maintenance/{maintenance_id}", response_model=MaintenanceResponse)
async def update_maintenance(
    maintenance_id: str,
    payload: MaintenanceUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("maintenance:update")),
) -> MaintenanceResponse:
    maint_res = await db.execute(
        select(Maintenance)
        .options(selectinload(Maintenance.vehicle), selectinload(Maintenance.mechanic))
        .where(Maintenance.maintenance_id == maintenance_id)
    )
    maintenance = maint_res.scalar_one_or_none()
    if not maintenance:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Maintenance log not found.")
    vehicle = _verify_vehicle_team_access(maintenance.vehicle, current_user)

    old_status = maintenance.status
    parts_completion_info: Dict[str, Any] = {"deducted_parts": [], "override": False}
    checklist_completion_info: Dict[str, Any] = {"unticked_override": False, "unticked_count": 0}

    # Check unticked checklist items + deduct planned spare parts when transitioning into `completed`
    if (
        old_status != MaintenanceStatus.COMPLETED.value
        and payload.status == MaintenanceStatus.COMPLETED.value
    ):
        checklist_completion_info = await validate_checklist_before_completion(
            db,
            maintenance_id=maintenance.maintenance_id,
            complete_with_unticked_checklist=payload.complete_with_unticked_checklist,
            unticked_checklist_note=payload.unticked_checklist_note,
        )
        parts_completion_info = await handle_maintenance_completion_parts(
            db,
            maintenance_id=maintenance.maintenance_id,
            team_id=vehicle.team_id,
            current_user=current_user,
            override_without_parts=payload.override_without_parts,
            override_reason=payload.override_reason,
        )

    maintenance.status = payload.status

    updated_comp_info = None

    # Optionally update component status upon completing maintenance
    if payload.component_id and payload.new_component_status:
        comp_res = await db.execute(
            select(Component).where(Component.component_id == payload.component_id)
        )
        component = comp_res.scalar_one_or_none()
        if component:
            old_c_status = component.status
            component.status = payload.new_component_status
            updated_comp_info = {
                "component_id": component.component_id,
                "component_name": component.component_name,
                "old_status": old_c_status,
                "new_status": payload.new_component_status,
            }

    await db.flush()

    # Recalculate vehicle health
    health_info = await get_vehicle_health(db, maintenance.vehicle_id)

    if checklist_completion_info.get("unticked_override"):
        await log_audit_event(
            db=db,
            user_id=current_user.user_id,
            action="maintenance_completed_with_unticked_checklist",
            entity_type="Maintenance",
            entity_id=maintenance.maintenance_id,
            details={
                "vehicle_id": maintenance.vehicle_id,
                "unticked_checklist_note": checklist_completion_info.get("unticked_checklist_note"),
                "unticked_items": checklist_completion_info.get("unticked_items"),
            },
            request=request,
        )

    if parts_completion_info.get("override"):
        await log_audit_event(
            db=db,
            user_id=current_user.user_id,
            action="maintenance_completed_without_parts",
            entity_type="Maintenance",
            entity_id=maintenance.maintenance_id,
            details={
                "vehicle_id": maintenance.vehicle_id,
                "override_reason": parts_completion_info.get("override_reason"),
                "skipped_parts": parts_completion_info.get("skipped_parts"),
            },
            request=request,
        )

    # Log Audit Event
    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="maintenance_status_updated",
        entity_type="Maintenance",
        entity_id=maintenance.maintenance_id,
        details={
            "vehicle_id": maintenance.vehicle_id,
            "old_status": old_status,
            "new_status": maintenance.status,
            "updated_component": updated_comp_info,
            "rolled_up_vehicle_health": health_info["health_status"],
            "parts_result": parts_completion_info,
            "checklist_result": checklist_completion_info,
        },
        request=request,
    )

    if health_info["health_status"] == "critical":
        await notify_team_managers_on_critical_health(
            db=db,
            vehicle_id=maintenance.vehicle_id,
            critical_component_names=health_info["critical_components"],
        )

    await db.commit()
    full_m_res = await db.execute(
        select(Maintenance)
        .options(
            selectinload(Maintenance.vehicle),
            selectinload(Maintenance.mechanic),
            selectinload(Maintenance.part_usages).selectinload(MaintenancePartUsage.spare_part),
            selectinload(Maintenance.checklist_items).selectinload(MaintenanceChecklistItem.done_by_user),
        )
        .where(Maintenance.maintenance_id == maintenance.maintenance_id)
    )
    return _maintenance_to_response(full_m_res.scalar_one())


# ── 7. Maintenance History & Detail Endpoints ────────────────────────────────
@router.get("/maintenance/history", response_model=List[MaintenanceResponse])
async def get_maintenance_history(
    vehicle_id: Optional[str] = Query(None, description="Filter maintenance by vehicle ID"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_permission("maintenance:read")),
) -> List[MaintenanceResponse]:
    team_id = _get_user_team_filter(current_user)

    query = (
        select(Maintenance)
        .options(
            selectinload(Maintenance.vehicle),
            selectinload(Maintenance.mechanic),
            selectinload(Maintenance.part_usages).selectinload(MaintenancePartUsage.spare_part),
            selectinload(Maintenance.checklist_items).selectinload(MaintenanceChecklistItem.done_by_user),
        )
    )

    if vehicle_id:
        veh_res = await db.execute(select(Vehicle).where(Vehicle.vehicle_id == vehicle_id))
        _verify_vehicle_team_access(veh_res.scalar_one_or_none(), current_user)
        query = query.where(Maintenance.vehicle_id == vehicle_id)
    elif team_id:
        query = query.join(Vehicle).where(Vehicle.team_id == team_id)

    query = query.order_by(Maintenance.maintenance_date.desc())

    res = await db.execute(query)
    maintenances = res.scalars().all()

    return [_maintenance_to_response(m) for m in maintenances]


@router.get("/maintenance/{maintenance_id}", response_model=MaintenanceResponse)
async def get_maintenance_detail(
    maintenance_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("maintenance:read")),
) -> MaintenanceResponse:
    res = await db.execute(
        select(Maintenance)
        .options(
            selectinload(Maintenance.vehicle),
            selectinload(Maintenance.mechanic),
            selectinload(Maintenance.part_usages).selectinload(MaintenancePartUsage.spare_part),
            selectinload(Maintenance.checklist_items).selectinload(MaintenanceChecklistItem.done_by_user),
        )
        .where(Maintenance.maintenance_id == maintenance_id)
    )
    maint = res.scalar_one_or_none()
    if not maint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Maintenance work order not found.")
    _verify_vehicle_team_access(maint.vehicle, current_user)
    return _maintenance_to_response(maint)


@router.patch(
    "/maintenance/{maintenance_id}/checklist/{checklist_item_id}",
    response_model=ChecklistItemResponse,
)
async def toggle_maintenance_checklist_item_endpoint(
    maintenance_id: str,
    checklist_item_id: str,
    payload: ChecklistItemToggleRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("maintenance:update")),
) -> ChecklistItemResponse:
    m_res = await db.execute(
        select(Maintenance).options(selectinload(Maintenance.vehicle)).where(Maintenance.maintenance_id == maintenance_id)
    )
    maint = m_res.scalar_one_or_none()
    if not maint:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Maintenance work order not found.")
    _verify_vehicle_team_access(maint.vehicle, current_user)

    return await toggle_checklist_item(
        db,
        maintenance_id=maintenance_id,
        checklist_item_id=checklist_item_id,
        done=payload.done,
        current_user=current_user,
        request=request,
    )


# ── 8. Spare Parts Inventory Endpoints (Phase A — Mechanic Role Only) ───────
@router.get("/spare-parts", response_model=List[SparePartResponse])
async def get_spare_parts_endpoint(
    search: Optional[str] = Query(None),
    low_stock_only: bool = Query(False),
    part_key: Optional[str] = Query(None),
    include_archived: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("spare_parts:manage")),
) -> List[SparePartResponse]:
    return await list_spare_parts(
        db,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        search=search,
        low_stock_only=low_stock_only,
        part_key=part_key,
        include_archived=include_archived,
    )


@router.post("/spare-parts", response_model=SparePartResponse, status_code=status.HTTP_201_CREATED)
async def create_spare_part_endpoint(
    payload: SparePartCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("spare_parts:manage")),
) -> SparePartResponse:
    return await create_spare_part(
        db,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        payload=payload,
        current_user=current_user,
        request=request,
    )


@router.patch("/spare-parts/{spare_part_id}", response_model=SparePartResponse)
async def update_spare_part_endpoint(
    spare_part_id: str,
    payload: SparePartUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("spare_parts:manage")),
) -> SparePartResponse:
    return await update_spare_part(
        db,
        spare_part_id=spare_part_id,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        payload=payload,
        current_user=current_user,
        request=request,
    )


@router.post("/spare-parts/{spare_part_id}/archive", response_model=SparePartResponse)
async def archive_spare_part_endpoint(
    spare_part_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("spare_parts:manage")),
) -> SparePartResponse:
    return await set_spare_part_active(
        db,
        spare_part_id=spare_part_id,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        active=False,
        current_user=current_user,
        request=request,
    )


@router.post("/spare-parts/{spare_part_id}/restore", response_model=SparePartResponse)
async def restore_spare_part_endpoint(
    spare_part_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("spare_parts:manage")),
) -> SparePartResponse:
    return await set_spare_part_active(
        db,
        spare_part_id=spare_part_id,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        active=True,
        current_user=current_user,
        request=request,
    )


@router.post("/spare-parts/{spare_part_id}/receive", response_model=SparePartResponse)
async def receive_spare_part_stock_endpoint(
    spare_part_id: str,
    payload: SparePartReceiveRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("spare_parts:manage")),
) -> SparePartResponse:
    return await receive_spare_part_stock(
        db,
        spare_part_id=spare_part_id,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        payload=payload,
        current_user=current_user,
        request=request,
    )


@router.post("/spare-parts/{spare_part_id}/adjust", response_model=SparePartResponse)
async def adjust_spare_part_stock_endpoint(
    spare_part_id: str,
    payload: SparePartAdjustRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("spare_parts:manage")),
) -> SparePartResponse:
    return await adjust_spare_part_stock(
        db,
        spare_part_id=spare_part_id,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        payload=payload,
        current_user=current_user,
        request=request,
    )


@router.get("/spare-parts/{spare_part_id}/movements", response_model=List[StockMovementResponse])
async def get_spare_part_movements_endpoint(
    spare_part_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("spare_parts:manage")),
) -> List[StockMovementResponse]:
    return await list_spare_part_movements(
        db,
        spare_part_id=spare_part_id,
        team_id=current_user.team_id,  # type: ignore[arg-type]
    )


# ── 9. Maintenance Templates Endpoints (Phase B — Mechanic Role Only) ───────
@router.get("/templates", response_model=List[MaintenanceTemplateResponse])
async def get_maintenance_templates_endpoint(
    search: Optional[str] = Query(None),
    part_key: Optional[str] = Query(None),
    include_archived: bool = Query(False),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("maintenance_templates:manage")),
) -> List[MaintenanceTemplateResponse]:
    return await list_templates(
        db,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        search=search,
        part_key=part_key,
        include_archived=include_archived,
    )


@router.post("/templates", response_model=MaintenanceTemplateResponse, status_code=status.HTTP_201_CREATED)
async def create_maintenance_template_endpoint(
    payload: MaintenanceTemplateCreate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("maintenance_templates:manage")),
) -> MaintenanceTemplateResponse:
    return await create_template(
        db,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        payload=payload,
        current_user=current_user,
        request=request,
    )


@router.patch("/templates/{template_id}", response_model=MaintenanceTemplateResponse)
async def update_maintenance_template_endpoint(
    template_id: str,
    payload: MaintenanceTemplateUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("maintenance_templates:manage")),
) -> MaintenanceTemplateResponse:
    return await update_template(
        db,
        template_id=template_id,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        payload=payload,
        current_user=current_user,
        request=request,
    )


@router.post("/templates/{template_id}/duplicate", response_model=MaintenanceTemplateResponse, status_code=status.HTTP_201_CREATED)
async def duplicate_maintenance_template_endpoint(
    template_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("maintenance_templates:manage")),
) -> MaintenanceTemplateResponse:
    return await duplicate_template(
        db,
        template_id=template_id,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        current_user=current_user,
        request=request,
    )


@router.post("/templates/{template_id}/archive", response_model=MaintenanceTemplateResponse)
async def archive_maintenance_template_endpoint(
    template_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("maintenance_templates:manage")),
) -> MaintenanceTemplateResponse:
    return await set_template_active(
        db,
        template_id=template_id,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        active=False,
        current_user=current_user,
        request=request,
    )


@router.post("/templates/{template_id}/restore", response_model=MaintenanceTemplateResponse)
async def restore_maintenance_template_endpoint(
    template_id: str,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("maintenance_templates:manage")),
) -> MaintenanceTemplateResponse:
    return await set_template_active(
        db,
        template_id=template_id,
        team_id=current_user.team_id,  # type: ignore[arg-type]
        active=True,
        current_user=current_user,
        request=request,
    )


# ── 10. Maintenance Calendar Endpoints (Phase C — Mechanic Role Only) ─────────
@router.get("/calendar", response_model=MaintenanceCalendarResponse)
async def get_mechanic_calendar_endpoint(
    start: Optional[str] = Query(None, description="ISO start date/datetime"),
    end: Optional[str] = Query(None, description="ISO end date/datetime"),
    vehicle_id: Optional[str] = Query(None, description="Filter by vehicle ID"),
    status_filter: Optional[str] = Query(None, alias="status", description="scheduled | in_progress | completed | overdue | all"),
    part_key: Optional[str] = Query(None, description="Filter by component part_key"),
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("maintenance:read")),
) -> MaintenanceCalendarResponse:
    s_dt, e_dt = parse_calendar_range(start, end)
    if vehicle_id:
        v_res = await db.execute(select(Vehicle).where(Vehicle.vehicle_id == vehicle_id))
        _verify_vehicle_team_access(v_res.scalar_one_or_none(), current_user)

    return await get_mechanic_calendar(
        db,
        team_id=_get_user_team_filter(current_user),
        start=s_dt,
        end=e_dt,
        vehicle_id=vehicle_id,
        status_filter=status_filter,
        part_key=part_key,
    )


@router.patch("/maintenance/{maintenance_id}/reschedule", response_model=MaintenanceCalendarItem)
async def reschedule_maintenance_endpoint(
    maintenance_id: str,
    payload: MaintenanceRescheduleRequest,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_mechanic_only_permission("maintenance:update")),
) -> MaintenanceCalendarItem:
    return await reschedule_maintenance_work_order(
        db,
        maintenance_id=maintenance_id,
        team_id=_get_user_team_filter(current_user),
        payload=payload,
        current_user=current_user,
        request=request,
    )
