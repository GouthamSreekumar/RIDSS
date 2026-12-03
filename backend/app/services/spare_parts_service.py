"""
Service / repository layer for Phase A Spare Parts Inventory, Stock Movements,
and Maintenance Part Consumption.

Concurrency & data-integrity guarantees:
- Quantity on `SparePart` changes ONLY through `StockMovement` inserts in the same transaction.
- Atomic conditional SQL `UPDATE ... WHERE (quantity + delta) >= 0` prevents negative stock
  and concurrent overselling on both PostgreSQL and SQLite.
- Multi-part completion deduction sorts `spare_part_id` ascending to prevent lock deadlocks.
- Team scoping enforced on every query and mutation (`404` missing, `403` cross-team).
"""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional, Tuple

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import func, or_, select, update
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.rbac import rbac_cache, require_permission
from app.db.session import get_db
from app.models.component_maintenance import MaintenanceStatus
from app.models.role import Role
from app.models.spare_part import MaintenancePartUsage, SparePart, StockMovement, StockMovementReason
from app.models.user import User
from app.schemas.mechanic import (
    PlannedPartUsageInput,
    PlannedPartUsageResponse,
    ShortPartItem,
    SparePartAdjustRequest,
    SparePartCreate,
    SparePartReceiveRequest,
    SparePartResponse,
    SparePartUpdate,
    StockMovementResponse,
)
from app.services.audit import log_audit_event


def require_mechanic_only_permission(permission_key: str):
    """
    Enforces RBAC permission PLUS strict Mechanic-role-only restriction:
    Administrator and all other non-Mechanic roles receive HTTP 403.
    """
    base_checker = require_permission(permission_key)

    async def checker(
        db: AsyncSession = Depends(get_db),
        current_user: User = Depends(base_checker),
    ) -> User:
        mech_role_id = rbac_cache.get_role_id_by_name("Mechanic")
        is_mechanic = False
        if mech_role_id and current_user.role_id == mech_role_id:
            is_mechanic = True
        else:
            # Fallback DB check if cache lacked role_name mapping (e.g. unit test mocks)
            role_obj = getattr(current_user, "role", None)
            if role_obj and getattr(role_obj, "role_name", None) == "Mechanic":
                is_mechanic = True
            else:
                r_res = await db.execute(select(Role).where(Role.role_id == current_user.role_id))
                r_db = r_res.scalar_one_or_none()
                if r_db and r_db.role_name == "Mechanic":
                    is_mechanic = True

        if not is_mechanic:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This endpoint is restricted to the Mechanic role.",
            )
        if not current_user.team_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Mechanic account is not assigned to a team.",
            )
        return current_user

    return checker


def to_spare_part_response(part: SparePart) -> SparePartResponse:
    return SparePartResponse(
        spare_part_id=part.spare_part_id,
        team_id=part.team_id,
        name=part.name,
        part_number=part.part_number,
        part_key=part.part_key,
        quantity=part.quantity,
        low_stock_threshold=part.low_stock_threshold,
        is_low_stock=part.quantity <= part.low_stock_threshold,
        supplier=part.supplier,
        notes=part.notes,
        active=part.active,
        created_at=part.created_at,
        updated_at=part.updated_at,
    )


async def _get_team_spare_part(
    db: AsyncSession, spare_part_id: str, team_id: str
) -> SparePart:
    res = await db.execute(select(SparePart).where(SparePart.spare_part_id == spare_part_id))
    part = res.scalar_one_or_none()
    if not part:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Spare part not found.")
    if part.team_id != team_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: spare part belongs to another team.",
        )
    return part


async def _ensure_unique_part_number(
    db: AsyncSession,
    team_id: str,
    part_number: Optional[str],
    exclude_part_id: Optional[str] = None,
) -> None:
    if not part_number:
        return
    stmt = select(SparePart).where(
        SparePart.team_id == team_id,
        func.lower(SparePart.part_number) == part_number.lower(),
    )
    if exclude_part_id:
        stmt = stmt.where(SparePart.spare_part_id != exclude_part_id)
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"Part number '{part_number}' already exists in your team inventory.",
        )


async def apply_stock_movement(
    db: AsyncSession,
    *,
    spare_part_id: str,
    team_id: str,
    delta: int,
    reason: str,
    user_id: str,
    note: Optional[str] = None,
    maintenance_id: Optional[str] = None,
) -> Tuple[int, StockMovement]:
    """
    Atomically applies `delta` to `SparePart.quantity` using a conditional SQL UPDATE
    (`quantity + delta >= 0`) and records the corresponding `StockMovement` row
    within the caller's database transaction.
    Raises HTTP 400 (negative stock) if conditional update affects 0 rows.
    """
    if delta == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Stock movement delta cannot be zero.")

    now = datetime.now(timezone.utc)
    upd_stmt = (
        update(SparePart)
        .where(
            SparePart.spare_part_id == spare_part_id,
            SparePart.team_id == team_id,
            (SparePart.quantity + delta) >= 0,
        )
        .values(
            quantity=SparePart.quantity + delta,
            updated_at=now,
        )
    )
    upd_res = await db.execute(upd_stmt)
    if (upd_res.rowcount or 0) == 0:
        # Either missing/cross-team or insufficient stock
        part = await _get_team_spare_part(db, spare_part_id, team_id)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Insufficient stock for '{part.name}': available {part.quantity}, requested change {delta}.",
        )

    movement = StockMovement(
        spare_part_id=spare_part_id,
        delta=delta,
        reason=reason,
        note=note,
        maintenance_id=maintenance_id,
        user_id=user_id,
        created_at=now,
    )
    db.add(movement)
    await db.flush()

    qty_res = await db.execute(
        select(SparePart.quantity).where(SparePart.spare_part_id == spare_part_id)
    )
    new_qty = int(qty_res.scalar_one())
    return new_qty, movement


async def list_spare_parts(
    db: AsyncSession,
    *,
    team_id: str,
    search: Optional[str] = None,
    low_stock_only: bool = False,
    part_key: Optional[str] = None,
    include_archived: bool = False,
) -> List[SparePartResponse]:
    stmt = select(SparePart).where(SparePart.team_id == team_id)

    if not include_archived:
        stmt = stmt.where(SparePart.active.is_(True))
    if low_stock_only:
        stmt = stmt.where(SparePart.quantity <= SparePart.low_stock_threshold)
    if part_key and part_key.strip():
        stmt = stmt.where(SparePart.part_key == part_key.strip())
    if search and search.strip():
        q = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                SparePart.name.ilike(q),
                SparePart.part_number.ilike(q),
                SparePart.supplier.ilike(q),
            )
        )

    stmt = stmt.order_by(SparePart.active.desc(), SparePart.name.asc())
    parts = (await db.execute(stmt)).scalars().all()
    return [to_spare_part_response(p) for p in parts]


async def count_low_stock_parts(db: AsyncSession, team_id: Optional[str]) -> int:
    if not team_id:
        return 0
    stmt = select(func.count(SparePart.spare_part_id)).where(
        SparePart.team_id == team_id,
        SparePart.active.is_(True),
        SparePart.quantity <= SparePart.low_stock_threshold,
    )
    return int((await db.execute(stmt)).scalar() or 0)


async def create_spare_part(
    db: AsyncSession,
    *,
    team_id: str,
    payload: SparePartCreate,
    current_user: User,
    request: Optional[Request] = None,
) -> SparePartResponse:
    await _ensure_unique_part_number(db, team_id, payload.part_number)

    now = datetime.now(timezone.utc)
    part = SparePart(
        team_id=team_id,
        name=payload.name,
        part_number=payload.part_number,
        part_key=payload.part_key,
        quantity=0,  # Updated strictly via StockMovement below if quantity > 0
        low_stock_threshold=payload.low_stock_threshold,
        supplier=payload.supplier,
        notes=payload.notes,
        active=True,
        created_at=now,
        updated_at=now,
    )
    db.add(part)
    await db.flush()

    if payload.quantity > 0:
        await apply_stock_movement(
            db,
            spare_part_id=part.spare_part_id,
            team_id=team_id,
            delta=payload.quantity,
            reason=StockMovementReason.RECEIVED.value,
            user_id=current_user.user_id,
            note="Initial stock on spare part creation",
        )

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="spare_part_created",
        entity_type="SparePart",
        entity_id=part.spare_part_id,
        details={
            "name": part.name,
            "part_number": part.part_number,
            "part_key": part.part_key,
            "initial_quantity": payload.quantity,
            "low_stock_threshold": part.low_stock_threshold,
            "supplier": part.supplier,
        },
        request=request,
    )

    await db.commit()
    await db.refresh(part)
    return to_spare_part_response(part)


async def update_spare_part(
    db: AsyncSession,
    *,
    spare_part_id: str,
    team_id: str,
    payload: SparePartUpdate,
    current_user: User,
    request: Optional[Request] = None,
) -> SparePartResponse:
    part = await _get_team_spare_part(db, spare_part_id, team_id)

    fields_set = payload.model_fields_set if hasattr(payload, "model_fields_set") else set()
    changes: Dict[str, Any] = {}

    if "name" in fields_set and payload.name is not None and payload.name != part.name:
        changes["name"] = {"old": part.name, "new": payload.name}
        part.name = payload.name

    if "part_number" in fields_set and payload.part_number != part.part_number:
        await _ensure_unique_part_number(db, team_id, payload.part_number, exclude_part_id=part.spare_part_id)
        changes["part_number"] = {"old": part.part_number, "new": payload.part_number}
        part.part_number = payload.part_number

    if "part_key" in fields_set and payload.part_key != part.part_key:
        changes["part_key"] = {"old": part.part_key, "new": payload.part_key}
        part.part_key = payload.part_key

    if "low_stock_threshold" in fields_set and payload.low_stock_threshold is not None and payload.low_stock_threshold != part.low_stock_threshold:
        changes["low_stock_threshold"] = {"old": part.low_stock_threshold, "new": payload.low_stock_threshold}
        part.low_stock_threshold = payload.low_stock_threshold

    if "supplier" in fields_set and payload.supplier != part.supplier:
        changes["supplier"] = {"old": part.supplier, "new": payload.supplier}
        part.supplier = payload.supplier

    if "notes" in fields_set and payload.notes != part.notes:
        changes["notes"] = {"old": part.notes, "new": payload.notes}
        part.notes = payload.notes

    part.updated_at = datetime.now(timezone.utc)

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="spare_part_updated",
        entity_type="SparePart",
        entity_id=part.spare_part_id,
        details={"name": part.name, "changes": changes},
        request=request,
    )

    await db.commit()
    await db.refresh(part)
    return to_spare_part_response(part)


async def set_spare_part_active(
    db: AsyncSession,
    *,
    spare_part_id: str,
    team_id: str,
    active: bool,
    current_user: User,
    request: Optional[Request] = None,
) -> SparePartResponse:
    part = await _get_team_spare_part(db, spare_part_id, team_id)
    part.active = active
    part.updated_at = datetime.now(timezone.utc)

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="spare_part_restored" if active else "spare_part_archived",
        entity_type="SparePart",
        entity_id=part.spare_part_id,
        details={"name": part.name, "active": active},
        request=request,
    )

    await db.commit()
    await db.refresh(part)
    return to_spare_part_response(part)


async def receive_spare_part_stock(
    db: AsyncSession,
    *,
    spare_part_id: str,
    team_id: str,
    payload: SparePartReceiveRequest,
    current_user: User,
    request: Optional[Request] = None,
) -> SparePartResponse:
    part = await _get_team_spare_part(db, spare_part_id, team_id)
    if not part.active:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot receive stock into an archived spare part. Restore it first.",
        )

    new_qty, movement = await apply_stock_movement(
        db,
        spare_part_id=part.spare_part_id,
        team_id=team_id,
        delta=payload.quantity,
        reason=StockMovementReason.RECEIVED.value,
        user_id=current_user.user_id,
        note=payload.note,
    )

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="spare_part_stock_received",
        entity_type="SparePart",
        entity_id=part.spare_part_id,
        details={
            "name": part.name,
            "delta": payload.quantity,
            "new_quantity": new_qty,
            "note": payload.note,
            "movement_id": movement.movement_id,
        },
        request=request,
    )

    await db.commit()
    await db.refresh(part)
    return to_spare_part_response(part)


async def adjust_spare_part_stock(
    db: AsyncSession,
    *,
    spare_part_id: str,
    team_id: str,
    payload: SparePartAdjustRequest,
    current_user: User,
    request: Optional[Request] = None,
) -> SparePartResponse:
    part = await _get_team_spare_part(db, spare_part_id, team_id)

    new_qty, movement = await apply_stock_movement(
        db,
        spare_part_id=part.spare_part_id,
        team_id=team_id,
        delta=payload.delta,
        reason=payload.reason,
        user_id=current_user.user_id,
        note=payload.note,
    )

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="spare_part_stock_adjusted",
        entity_type="SparePart",
        entity_id=part.spare_part_id,
        details={
            "name": part.name,
            "delta": payload.delta,
            "reason": payload.reason,
            "note": payload.note,
            "new_quantity": new_qty,
            "movement_id": movement.movement_id,
        },
        request=request,
    )

    await db.commit()
    await db.refresh(part)
    return to_spare_part_response(part)


async def list_spare_part_movements(
    db: AsyncSession, *, spare_part_id: str, team_id: str
) -> List[StockMovementResponse]:
    await _get_team_spare_part(db, spare_part_id, team_id)
    res = await db.execute(
        select(StockMovement)
        .options(selectinload(StockMovement.user))
        .where(StockMovement.spare_part_id == spare_part_id)
        .order_by(StockMovement.created_at.desc())
    )
    rows = res.scalars().all()
    return [
        StockMovementResponse(
            movement_id=m.movement_id,
            spare_part_id=m.spare_part_id,
            delta=m.delta,
            reason=m.reason,
            note=m.note,
            maintenance_id=m.maintenance_id,
            user_id=m.user_id,
            user_name=m.user.full_name if m.user else None,
            created_at=m.created_at,
        )
        for m in rows
    ]


async def attach_planned_parts_to_maintenance(
    db: AsyncSession,
    *,
    maintenance_id: str,
    team_id: str,
    planned_parts: List[PlannedPartUsageInput],
) -> List[MaintenancePartUsage]:
    """Validate and store planned parts on scheduling without deducting stock yet."""
    if not planned_parts:
        return []

    # Merge duplicate spare_part_id entries cleanly
    merged: Dict[str, int] = {}
    for item in planned_parts:
        merged[item.spare_part_id] = merged.get(item.spare_part_id, 0) + item.quantity_planned

    created: List[MaintenancePartUsage] = []
    for sp_id, qty in merged.items():
        part = await _get_team_spare_part(db, sp_id, team_id)
        if not part.active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot schedule archived spare part '{part.name}'.",
            )
        usage = MaintenancePartUsage(
            maintenance_id=maintenance_id,
            spare_part_id=sp_id,
            quantity_planned=qty,
        )
        db.add(usage)
        created.append(usage)

    await db.flush()
    return created


async def get_planned_parts_responses(
    db: AsyncSession, maintenance_id: str
) -> List[PlannedPartUsageResponse]:
    res = await db.execute(
        select(MaintenancePartUsage)
        .options(selectinload(MaintenancePartUsage.spare_part))
        .where(MaintenancePartUsage.maintenance_id == maintenance_id)
    )
    usages = res.scalars().all()
    items: List[PlannedPartUsageResponse] = []
    for u in usages:
        sp = u.spare_part
        if not sp:
            continue
        items.append(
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
    return items


async def handle_maintenance_completion_parts(
    db: AsyncSession,
    *,
    maintenance_id: str,
    team_id: str,
    current_user: User,
    override_without_parts: bool,
    override_reason: Optional[str],
) -> Dict[str, Any]:
    """
    Deducts planned parts atomically on transition -> `completed`.
    - Sorts spare_part_id ascending to prevent lock deadlocks.
    - If any part cannot be deducted atomically, checks all short parts and raises HTTP 409
      with `code='INSUFFICIENT_STOCK'` and `short_parts` list.
    - If `override_without_parts=True`, skips deduction and returns override metadata for audit.
    """
    res = await db.execute(
        select(MaintenancePartUsage)
        .options(selectinload(MaintenancePartUsage.spare_part))
        .where(MaintenancePartUsage.maintenance_id == maintenance_id)
        .order_by(MaintenancePartUsage.spare_part_id.asc())
    )
    usages = res.scalars().all()
    if not usages:
        return {"deducted_parts": [], "override": False}

    if override_without_parts:
        return {
            "deducted_parts": [],
            "override": True,
            "override_reason": override_reason,
            "skipped_parts": [
                {
                    "spare_part_id": u.spare_part_id,
                    "name": u.spare_part.name if u.spare_part else u.spare_part_id,
                    "requested": u.quantity_planned,
                    "available": u.spare_part.quantity if u.spare_part else 0,
                }
                for u in usages
            ],
        }

    # Check shortages up front cleanly + perform atomic conditional deduction
    short_parts: List[ShortPartItem] = []
    deducted: List[Dict[str, Any]] = []

    for u in usages:
        part = u.spare_part
        if not part:
            continue
        try:
            new_qty, movement = await apply_stock_movement(
                db,
                spare_part_id=u.spare_part_id,
                team_id=team_id,
                delta=-u.quantity_planned,
                reason=StockMovementReason.USED_IN_MAINTENANCE.value,
                user_id=current_user.user_id,
                note=f"Consumed on maintenance completion ({maintenance_id})",
                maintenance_id=maintenance_id,
            )
            deducted.append(
                {
                    "spare_part_id": part.spare_part_id,
                    "name": part.name,
                    "quantity_deducted": u.quantity_planned,
                    "remaining_quantity": new_qty,
                    "movement_id": movement.movement_id,
                }
            )
        except HTTPException:
            # Re-read latest quantity to report accurate shortfall
            latest_part = await _get_team_spare_part(db, u.spare_part_id, team_id)
            short_parts.append(
                ShortPartItem(
                    spare_part_id=latest_part.spare_part_id,
                    name=latest_part.name,
                    part_number=latest_part.part_number,
                    requested=u.quantity_planned,
                    available=latest_part.quantity,
                    shortfall=max(1, u.quantity_planned - latest_part.quantity),
                )
            )

    if short_parts:
        # Also include any remaining usages that are already short in the full error list
        checked_ids = {s.spare_part_id for s in short_parts}
        for u in usages:
            if u.spare_part_id not in checked_ids:
                p_check = await _get_team_spare_part(db, u.spare_part_id, team_id)
                if p_check.quantity < u.quantity_planned:
                    short_parts.append(
                        ShortPartItem(
                            spare_part_id=p_check.spare_part_id,
                            name=p_check.name,
                            part_number=p_check.part_number,
                            requested=u.quantity_planned,
                            available=p_check.quantity,
                            shortfall=u.quantity_planned - p_check.quantity,
                        )
                    )

        # Roll back partial deductions from this attempt cleanly before returning 409
        await db.rollback()
        summary = ", ".join(
            f"{s.name} (need {s.requested}, available {s.available}, short {s.shortfall})"
            for s in short_parts
        )
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "message": f"Insufficient spare parts stock to complete maintenance: {summary}.",
                "code": "INSUFFICIENT_STOCK",
                "short_parts": [s.model_dump() for s in short_parts],
            },
        )

    return {"deducted_parts": deducted, "override": False}
