"""
Service / repository layer for Phase B:
- Maintenance Templates (CRUD, duplicate, archive/restore, reorderable steps, default spare parts)
- Copied Work-Order Checklist Items (snapshot copied at scheduling time; template edits never touch existing work)
- Checklist item tick/untick with user/timestamp attribution & completion warning override
"""
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

from fastapi import HTTPException, Request, status
from sqlalchemy import delete, func, or_, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.models.component_maintenance import Maintenance
from app.models.maintenance_template import (
    MaintenanceChecklistItem,
    MaintenanceTemplate,
    MaintenanceTemplatePart,
    MaintenanceTemplateStep,
)
from app.models.spare_part import SparePart
from app.models.user import User
from app.schemas.mechanic import (
    ChecklistItemResponse,
    MaintenanceTemplateCreate,
    MaintenanceTemplateResponse,
    MaintenanceTemplateUpdate,
    PlannedPartUsageInput,
    TemplateDefaultPartResponse,
    TemplateStepResponse,
)
from app.services.audit import log_audit_event
from app.services.spare_parts_service import _get_team_spare_part


def to_template_response(tpl: MaintenanceTemplate) -> MaintenanceTemplateResponse:
    steps = [
        TemplateStepResponse(
            step_id=s.step_id,
            position=s.position,
            text=s.text,
        )
        for s in sorted(tpl.steps or [], key=lambda x: x.position)
    ]
    default_parts: List[TemplateDefaultPartResponse] = []
    for dp in tpl.default_parts or []:
        sp = dp.spare_part
        if not sp:
            continue
        default_parts.append(
            TemplateDefaultPartResponse(
                template_part_id=dp.template_part_id,
                spare_part_id=sp.spare_part_id,
                part_name=sp.name,
                part_number=sp.part_number,
                quantity_planned=dp.quantity_planned,
                current_stock=sp.quantity,
                low_stock_threshold=sp.low_stock_threshold,
                is_low_stock=sp.quantity <= sp.low_stock_threshold,
            )
        )

    return MaintenanceTemplateResponse(
        template_id=tpl.template_id,
        team_id=tpl.team_id,
        name=tpl.name,
        description=tpl.description,
        part_key=tpl.part_key,
        estimated_minutes=tpl.estimated_minutes,
        active=tpl.active,
        step_count=len(steps),
        steps=steps,
        default_parts=default_parts,
        created_at=tpl.created_at,
        updated_at=tpl.updated_at,
    )


async def _get_team_template(
    db: AsyncSession, template_id: str, team_id: str
) -> MaintenanceTemplate:
    res = await db.execute(
        select(MaintenanceTemplate)
        .options(
            selectinload(MaintenanceTemplate.steps),
            selectinload(MaintenanceTemplate.default_parts).selectinload(
                MaintenanceTemplatePart.spare_part
            ),
        )
        .where(MaintenanceTemplate.template_id == template_id)
    )
    tpl = res.scalar_one_or_none()
    if not tpl:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Maintenance template not found."
        )
    if tpl.team_id != team_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access denied: template belongs to another team.",
        )
    return tpl


async def _ensure_unique_template_name(
    db: AsyncSession, team_id: str, name: str, exclude_id: Optional[str] = None
) -> None:
    stmt = select(MaintenanceTemplate).where(
        MaintenanceTemplate.team_id == team_id,
        func.lower(MaintenanceTemplate.name) == name.lower(),
    )
    if exclude_id:
        stmt = stmt.where(MaintenanceTemplate.template_id != exclude_id)
    existing = (await db.execute(stmt)).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail=f"A maintenance template named '{name}' already exists for your team.",
        )


async def _replace_template_parts(
    db: AsyncSession,
    *,
    template_id: str,
    team_id: str,
    default_parts: List[PlannedPartUsageInput],
) -> None:
    await db.execute(
        delete(MaintenanceTemplatePart).where(
            MaintenanceTemplatePart.template_id == template_id
        )
    )
    await db.flush()
    if not default_parts:
        return

    merged: Dict[str, int] = {}
    for item in default_parts:
        merged[item.spare_part_id] = merged.get(item.spare_part_id, 0) + item.quantity_planned

    for sp_id, qty in merged.items():
        part = await _get_team_spare_part(db, sp_id, team_id)
        if not part.active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot attach archived spare part '{part.name}' to a template.",
            )
        db.add(
            MaintenanceTemplatePart(
                template_id=template_id,
                spare_part_id=sp_id,
                quantity_planned=qty,
            )
        )


async def _replace_template_steps(
    db: AsyncSession, *, template_id: str, steps: List[str]
) -> None:
    await db.execute(
        delete(MaintenanceTemplateStep).where(
            MaintenanceTemplateStep.template_id == template_id
        )
    )
    await db.flush()
    for idx, txt in enumerate(steps, start=1):
        db.add(
            MaintenanceTemplateStep(
                template_id=template_id,
                position=idx,
                text=txt,
            )
        )


async def list_templates(
    db: AsyncSession,
    *,
    team_id: str,
    search: Optional[str] = None,
    part_key: Optional[str] = None,
    include_archived: bool = False,
) -> List[MaintenanceTemplateResponse]:
    stmt = (
        select(MaintenanceTemplate)
        .options(
            selectinload(MaintenanceTemplate.steps),
            selectinload(MaintenanceTemplate.default_parts).selectinload(
                MaintenanceTemplatePart.spare_part
            ),
        )
        .where(MaintenanceTemplate.team_id == team_id)
    )
    if not include_archived:
        stmt = stmt.where(MaintenanceTemplate.active.is_(True))
    if part_key and part_key.strip():
        stmt = stmt.where(MaintenanceTemplate.part_key == part_key.strip())
    if search and search.strip():
        q = f"%{search.strip()}%"
        stmt = stmt.where(
            or_(
                MaintenanceTemplate.name.ilike(q),
                MaintenanceTemplate.description.ilike(q),
            )
        )

    stmt = stmt.order_by(MaintenanceTemplate.active.desc(), MaintenanceTemplate.name.asc())
    rows = (await db.execute(stmt)).scalars().all()
    return [to_template_response(r) for r in rows]


async def create_template(
    db: AsyncSession,
    *,
    team_id: str,
    payload: MaintenanceTemplateCreate,
    current_user: User,
    request: Optional[Request] = None,
) -> MaintenanceTemplateResponse:
    await _ensure_unique_template_name(db, team_id, payload.name)

    now = datetime.now(timezone.utc)
    tpl = MaintenanceTemplate(
        team_id=team_id,
        name=payload.name,
        description=payload.description,
        part_key=payload.part_key,
        estimated_minutes=payload.estimated_minutes,
        active=True,
        created_at=now,
        updated_at=now,
    )
    db.add(tpl)
    await db.flush()

    await _replace_template_steps(db, template_id=tpl.template_id, steps=payload.steps)
    await _replace_template_parts(
        db,
        template_id=tpl.template_id,
        team_id=team_id,
        default_parts=payload.default_parts,
    )

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="maintenance_template_created",
        entity_type="MaintenanceTemplate",
        entity_id=tpl.template_id,
        details={
            "name": tpl.name,
            "part_key": tpl.part_key,
            "step_count": len(payload.steps),
            "default_parts_count": len(payload.default_parts),
        },
        request=request,
    )

    await db.commit()
    tpl = await _get_team_template(db, tpl.template_id, team_id)
    return to_template_response(tpl)


async def update_template(
    db: AsyncSession,
    *,
    template_id: str,
    team_id: str,
    payload: MaintenanceTemplateUpdate,
    current_user: User,
    request: Optional[Request] = None,
) -> MaintenanceTemplateResponse:
    tpl = await _get_team_template(db, template_id, team_id)
    fields_set = payload.model_fields_set if hasattr(payload, "model_fields_set") else set()

    if "name" in fields_set and payload.name is not None and payload.name != tpl.name:
        await _ensure_unique_template_name(db, team_id, payload.name, exclude_id=tpl.template_id)
        tpl.name = payload.name
    if "description" in fields_set:
        tpl.description = payload.description
    if "part_key" in fields_set:
        tpl.part_key = payload.part_key
    if "estimated_minutes" in fields_set:
        tpl.estimated_minutes = payload.estimated_minutes

    if payload.steps is not None:
        await _replace_template_steps(db, template_id=tpl.template_id, steps=payload.steps)
    if payload.default_parts is not None:
        await _replace_template_parts(
            db,
            template_id=tpl.template_id,
            team_id=team_id,
            default_parts=payload.default_parts,
        )

    tpl.updated_at = datetime.now(timezone.utc)

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="maintenance_template_updated",
        entity_type="MaintenanceTemplate",
        entity_id=tpl.template_id,
        details={
            "name": tpl.name,
            "steps_updated": payload.steps is not None,
            "default_parts_updated": payload.default_parts is not None,
        },
        request=request,
    )

    await db.commit()
    tpl = await _get_team_template(db, tpl.template_id, team_id)
    return to_template_response(tpl)


async def duplicate_template(
    db: AsyncSession,
    *,
    template_id: str,
    team_id: str,
    current_user: User,
    request: Optional[Request] = None,
) -> MaintenanceTemplateResponse:
    src = await _get_team_template(db, template_id, team_id)

    # Generate unique name within 60-character limit
    suffix_idx = 1
    while True:
        suffix = " (Copy)" if suffix_idx == 1 else f" (Copy {suffix_idx})"
        base_limit = 60 - len(suffix)
        candidate = f"{src.name[:base_limit].rstrip()}{suffix}"
        existing = (
            await db.execute(
                select(MaintenanceTemplate).where(
                    MaintenanceTemplate.team_id == team_id,
                    func.lower(MaintenanceTemplate.name) == candidate.lower(),
                )
            )
        ).scalar_one_or_none()
        if not existing:
            break
        suffix_idx += 1

    now = datetime.now(timezone.utc)
    clone = MaintenanceTemplate(
        team_id=team_id,
        name=candidate,
        description=src.description,
        part_key=src.part_key,
        estimated_minutes=src.estimated_minutes,
        active=True,
        created_at=now,
        updated_at=now,
    )
    db.add(clone)
    await db.flush()

    for s in sorted(src.steps or [], key=lambda x: x.position):
        db.add(
            MaintenanceTemplateStep(
                template_id=clone.template_id,
                position=s.position,
                text=s.text,
            )
        )
    for dp in src.default_parts or []:
        if dp.spare_part and dp.spare_part.active:
            db.add(
                MaintenanceTemplatePart(
                    template_id=clone.template_id,
                    spare_part_id=dp.spare_part_id,
                    quantity_planned=dp.quantity_planned,
                )
            )

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="maintenance_template_duplicated",
        entity_type="MaintenanceTemplate",
        entity_id=clone.template_id,
        details={"source_template_id": src.template_id, "name": clone.name},
        request=request,
    )

    await db.commit()
    clone = await _get_team_template(db, clone.template_id, team_id)
    return to_template_response(clone)


async def set_template_active(
    db: AsyncSession,
    *,
    template_id: str,
    team_id: str,
    active: bool,
    current_user: User,
    request: Optional[Request] = None,
) -> MaintenanceTemplateResponse:
    tpl = await _get_team_template(db, template_id, team_id)
    tpl.active = active
    tpl.updated_at = datetime.now(timezone.utc)

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="maintenance_template_restored" if active else "maintenance_template_archived",
        entity_type="MaintenanceTemplate",
        entity_id=tpl.template_id,
        details={"name": tpl.name, "active": active},
        request=request,
    )

    await db.commit()
    tpl = await _get_team_template(db, tpl.template_id, team_id)
    return to_template_response(tpl)


async def copy_checklist_to_maintenance(
    db: AsyncSession,
    *,
    maintenance: Maintenance,
    team_id: str,
    source_template_id: Optional[str],
    custom_checklist_items: Optional[List[str]],
) -> None:
    """
    Snapshot checklist steps onto `MaintenanceChecklistItem` at schedule time so later
    edits to a template never alter existing work-in-progress maintenance tasks.
    """
    steps_to_copy: List[str] = []
    if source_template_id:
        tpl = await _get_team_template(db, source_template_id, team_id)
        if not tpl.active:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Cannot schedule maintenance from an archived template.",
            )
        maintenance.source_template_id = tpl.template_id
        maintenance.source_template_name = tpl.name
        steps_to_copy = [s.text for s in sorted(tpl.steps or [], key=lambda x: x.position)]

    if custom_checklist_items is not None:
        steps_to_copy = custom_checklist_items

    for idx, txt in enumerate(steps_to_copy, start=1):
        db.add(
            MaintenanceChecklistItem(
                maintenance_id=maintenance.maintenance_id,
                position=idx,
                text=txt,
                done=False,
            )
        )
    await db.flush()


async def toggle_checklist_item(
    db: AsyncSession,
    *,
    maintenance_id: str,
    checklist_item_id: str,
    done: bool,
    current_user: User,
    request: Optional[Request] = None,
) -> ChecklistItemResponse:
    res = await db.execute(
        select(MaintenanceChecklistItem)
        .options(
            selectinload(MaintenanceChecklistItem.done_by_user),
            selectinload(MaintenanceChecklistItem.maintenance),
        )
        .where(
            MaintenanceChecklistItem.checklist_item_id == checklist_item_id,
            MaintenanceChecklistItem.maintenance_id == maintenance_id,
        )
    )
    item = res.scalar_one_or_none()
    if not item:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND, detail="Checklist item not found."
        )
    if item.maintenance and item.maintenance.status == "completed":
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Cannot modify checklist steps after maintenance is completed.",
        )

    now = datetime.now(timezone.utc)
    item.done = done
    if done:
        item.done_by_user_id = current_user.user_id
        item.done_at = now
    else:
        item.done_by_user_id = None
        item.done_at = None

    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="maintenance_checklist_item_toggled",
        entity_type="Maintenance",
        entity_id=maintenance_id,
        details={
            "checklist_item_id": item.checklist_item_id,
            "position": item.position,
            "text": item.text,
            "done": done,
        },
        request=request,
    )

    await db.commit()
    await db.refresh(item)
    return ChecklistItemResponse(
        checklist_item_id=item.checklist_item_id,
        maintenance_id=item.maintenance_id,
        position=item.position,
        text=item.text,
        done=item.done,
        done_by_user_id=item.done_by_user_id,
        done_by_name=getattr(current_user, "full_name", None) if done else None,
        done_at=item.done_at,
    )


async def validate_checklist_before_completion(
    db: AsyncSession,
    *,
    maintenance_id: str,
    complete_with_unticked_checklist: bool,
    unticked_checklist_note: Optional[str],
) -> Dict[str, Any]:
    res = await db.execute(
        select(MaintenanceChecklistItem)
        .where(MaintenanceChecklistItem.maintenance_id == maintenance_id)
        .order_by(MaintenanceChecklistItem.position.asc())
    )
    items = res.scalars().all()
    unticked = [it for it in items if not it.done]
    if not unticked:
        return {"unticked_override": False, "unticked_count": 0}

    if not complete_with_unticked_checklist:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "message": (
                    f"{len(unticked)} checklist item(s) remain unticked. "
                    "Complete the checklist or confirm completion with an audited note."
                ),
                "code": "UNTICKED_CHECKLIST",
                "unticked_count": len(unticked),
                "unticked_items": [
                    {"checklist_item_id": it.checklist_item_id, "position": it.position, "text": it.text}
                    for it in unticked
                ],
            },
        )

    return {
        "unticked_override": True,
        "unticked_count": len(unticked),
        "unticked_checklist_note": unticked_checklist_note,
        "unticked_items": [it.text for it in unticked],
    }
