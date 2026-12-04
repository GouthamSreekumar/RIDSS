"""
Pydantic schemas for Mechanic Module endpoints.
"""
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, validator

from app.models.component_maintenance import ComponentStatus, MaintenanceStatus
from app.models.spare_part import StockMovementReason
from app.schemas.validation_helpers import normalize_and_validate_text
from app.services.blueprint_registry import BLUEPRINT_PARTS_BY_KEY


class ComponentStatusUpdate(BaseModel):
    status: str = Field(..., description="New component status: good, needs_attention, worn, critical, replaced, new")

    @validator("status")
    def validate_status(cls, v: str) -> str:
        clean = v.strip().lower()
        valid = [s.value for s in ComponentStatus]
        if clean not in valid:
            raise ValueError(f"Invalid status '{v}'. Allowed statuses: {', '.join(valid)}")
        return clean


class ComponentCreate(BaseModel):
    component_name: str = Field(..., description="Name of component")
    status: str = Field("good", description="Initial component status")
    part_key: Optional[str] = Field(None, description="Optional canonical blueprint part_key")

    @validator("status")
    def validate_c_status(cls, v: str) -> str:
        clean = v.strip().lower()
        valid = [s.value for s in ComponentStatus]
        if clean not in valid:
            raise ValueError(f"Invalid status '{v}'. Allowed statuses: {', '.join(valid)}")
        return clean


class ComponentResponse(BaseModel):
    component_id: str
    vehicle_id: str
    component_name: str
    part_key: Optional[str] = None
    status: str

    class Config:
        from_attributes = True


class VehicleHealthSummary(BaseModel):
    vehicle_id: str
    team_id: str
    chassis: str
    engine: str
    status: str
    health_status: str
    critical_count: int = 0
    attention_count: int = 0
    total_components: int = 0
    current_driver_name: Optional[str] = None

    class Config:
        from_attributes = True


class VehicleComponentDetailResponse(BaseModel):
    vehicle_id: str
    team_id: str
    chassis: str
    engine: str
    status: str
    health_status: str
    critical_components: List[str] = []
    needs_attention_components: List[str] = []
    components: List[ComponentResponse] = []

    class Config:
        from_attributes = True


class PlannedPartUsageInput(BaseModel):
    spare_part_id: str = Field(..., min_length=1)
    quantity_planned: int = Field(..., ge=1, le=10000)


class PlannedPartUsageResponse(BaseModel):
    usage_id: str
    spare_part_id: str
    part_name: str
    part_number: Optional[str] = None
    part_key: Optional[str] = None
    quantity_planned: int
    current_stock: int
    low_stock_threshold: int
    is_low_stock: bool
    would_be_short: bool = False


class ShortPartItem(BaseModel):
    spare_part_id: str
    name: str
    part_number: Optional[str] = None
    requested: int
    available: int
    shortfall: int


def _validate_step_texts(
    steps: Optional[List[str]], *, require_nonempty: bool
) -> List[str]:
    if steps is None:
        if require_nonempty:
            raise ValueError("Template must include at least 1 step.")
        return []
    if require_nonempty and len(steps) < 1:
        raise ValueError("Template must include at least 1 step.")
    if len(steps) > 30:
        raise ValueError("Maximum 30 checklist steps allowed.")

    seen_lower = set()
    cleaned_steps: List[str] = []
    for idx, raw in enumerate(steps, start=1):
        txt = normalize_and_validate_text(
            raw if isinstance(raw, str) else str(raw or ""),
            field_label=f"Step {idx}",
            min_len=3,
            max_len=200,
            required=True,
        )
        assert txt is not None
        low = txt.lower()
        if low in seen_lower:
            raise ValueError(f"Duplicate step '{txt}' is not allowed within a template.")
        seen_lower.add(low)
        cleaned_steps.append(txt)
    return cleaned_steps


class TemplateStepResponse(BaseModel):
    step_id: str
    position: int
    text: str

    class Config:
        from_attributes = True


class TemplateDefaultPartResponse(BaseModel):
    template_part_id: str
    spare_part_id: str
    part_name: str
    part_number: Optional[str] = None
    quantity_planned: int
    current_stock: int
    low_stock_threshold: int
    is_low_stock: bool


class MaintenanceTemplateCreate(BaseModel):
    name: str
    description: Optional[str] = None
    part_key: Optional[str] = None
    estimated_minutes: Optional[int] = Field(None, ge=1, le=10080)
    steps: List[str]
    default_parts: List[PlannedPartUsageInput] = Field(default_factory=list)

    @validator("name", pre=True)
    def validate_tpl_name(cls, v: Any) -> str:
        res = normalize_and_validate_text(
            v if isinstance(v, str) else str(v or ""),
            field_label="Template name",
            min_len=3,
            max_len=60,
            required=True,
        )
        assert res is not None
        return res

    @validator("description", pre=True)
    def validate_tpl_desc(cls, v: Optional[str]) -> Optional[str]:
        return normalize_and_validate_text(
            v, field_label="Template description", min_len=1, max_len=300, required=False
        )

    @validator("part_key", pre=True)
    def validate_tpl_part_key(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not str(v).strip():
            return None
        clean = str(v).strip()
        if clean not in BLUEPRINT_PARTS_BY_KEY:
            raise ValueError(f"Unknown blueprint part_key '{clean}'.")
        return clean

    @validator("steps")
    def validate_tpl_steps(cls, v: List[str]) -> List[str]:
        return _validate_step_texts(v, require_nonempty=True)


class MaintenanceTemplateUpdate(BaseModel):
    name: Optional[str] = None
    description: Optional[str] = None
    part_key: Optional[str] = None
    estimated_minutes: Optional[int] = Field(None, ge=1, le=10080)
    steps: Optional[List[str]] = None
    default_parts: Optional[List[PlannedPartUsageInput]] = None

    @validator("name", pre=True)
    def validate_tpl_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return normalize_and_validate_text(
            v, field_label="Template name", min_len=3, max_len=60, required=True
        )

    @validator("description", pre=True)
    def validate_tpl_desc(cls, v: Optional[str]) -> Optional[str]:
        return normalize_and_validate_text(
            v, field_label="Template description", min_len=1, max_len=300, required=False
        )

    @validator("part_key", pre=True)
    def validate_tpl_part_key(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not str(v).strip():
            return None
        clean = str(v).strip()
        if clean not in BLUEPRINT_PARTS_BY_KEY:
            raise ValueError(f"Unknown blueprint part_key '{clean}'.")
        return clean

    @validator("steps")
    def validate_tpl_steps(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        if v is None:
            return None
        return _validate_step_texts(v, require_nonempty=True)


class MaintenanceTemplateResponse(BaseModel):
    template_id: str
    team_id: str
    name: str
    description: Optional[str] = None
    part_key: Optional[str] = None
    estimated_minutes: Optional[int] = None
    active: bool
    step_count: int = 0
    steps: List[TemplateStepResponse] = []
    default_parts: List[TemplateDefaultPartResponse] = []
    created_at: datetime
    updated_at: datetime


class ChecklistItemResponse(BaseModel):
    checklist_item_id: str
    maintenance_id: str
    position: int
    text: str
    done: bool
    done_by_user_id: Optional[str] = None
    done_by_name: Optional[str] = None
    done_at: Optional[datetime] = None


class ChecklistItemToggleRequest(BaseModel):
    done: bool


class MaintenanceCreate(BaseModel):
    vehicle_id: str = Field(..., description="Target vehicle ID")
    component_id: Optional[str] = Field(None, description="Optional target component ID")
    mechanic_id: Optional[str] = Field(None, description="Assigned mechanic user ID (defaults to current mechanic)")
    maintenance_date: datetime = Field(..., description="Scheduled date and time of maintenance")
    description: str = Field(..., description="Description of maintenance work order (1-500 chars)")
    log_as_completed: bool = Field(
        False,
        description="Set True when logging an already-completed past maintenance record",
    )
    planned_parts: List[PlannedPartUsageInput] = Field(default_factory=list)
    source_template_id: Optional[str] = Field(
        None, description="Optional template UUID whose steps are copied on schedule"
    )
    checklist_items: Optional[List[str]] = Field(
        None,
        description="Optional editable checklist step strings (overrides/customizes copied template steps)",
    )

    @validator("checklist_items")
    def validate_checklist_items(cls, v: Optional[List[str]]) -> Optional[List[str]]:
        if v is None:
            return None
        return _validate_step_texts(v, require_nonempty=False)

    @validator("description", pre=True)
    def validate_description(cls, v: Any) -> str:
        res = normalize_and_validate_text(
            v if isinstance(v, str) else str(v or ""),
            field_label="Description",
            min_len=1,
            max_len=500,
            required=True,
        )
        assert res is not None
        return res

    @validator("maintenance_date")
    def validate_future_unless_completed(cls, v: datetime, values: Dict[str, Any]) -> datetime:
        dt = v if v.tzinfo else v.replace(tzinfo=timezone.utc)
        # Check in root validator if log_as_completed appears after; normalize tz here
        return dt

    @validator("log_as_completed", always=True)
    def validate_date_against_completed(cls, log_as_completed: bool, values: Dict[str, Any]) -> bool:
        dt = values.get("maintenance_date")
        if dt is not None and not log_as_completed:
            cutoff = datetime.now(timezone.utc) - timedelta(minutes=2)
            if dt < cutoff:
                raise ValueError("Scheduled maintenance date cannot be in the past unless logging as completed.")
        return log_as_completed


class MaintenanceUpdate(BaseModel):
    status: str = Field(..., description="Updated status: scheduled, in_progress, completed")
    component_id: Optional[str] = Field(None, description="Optional component ID to update status upon completion")
    new_component_status: Optional[str] = Field(None, description="Optional new status for target component")
    override_without_parts: bool = Field(
        False,
        description="Explicit override allowing completion without deducting short spare parts",
    )
    override_reason: Optional[str] = Field(
        None,
        description="Required audited justification when overriding insufficient stock",
    )
    complete_with_unticked_checklist: bool = Field(
        False,
        description="Explicit override allowing completion when checklist items remain unticked",
    )
    unticked_checklist_note: Optional[str] = Field(
        None,
        description="Required audited justification when completing with unticked checklist items",
    )

    @validator("status")
    def validate_m_status(cls, v: str) -> str:
        clean = v.strip().lower()
        valid = [s.value for s in MaintenanceStatus]
        if clean not in valid:
            raise ValueError(f"Invalid status '{v}'. Allowed values: {', '.join(valid)}")
        return clean

    @validator("override_reason", pre=True, always=True)
    def validate_override_reason(cls, v: Optional[str], values: Dict[str, Any]) -> Optional[str]:
        override_flag = values.get("override_without_parts", False)
        return normalize_and_validate_text(
            v,
            field_label="Override reason",
            min_len=3,
            max_len=300,
            required=bool(override_flag),
        )

    @validator("unticked_checklist_note", pre=True, always=True)
    def validate_unticked_note(cls, v: Optional[str], values: Dict[str, Any]) -> Optional[str]:
        unticked_flag = values.get("complete_with_unticked_checklist", False)
        return normalize_and_validate_text(
            v,
            field_label="Unticked checklist note",
            min_len=3,
            max_len=300,
            required=bool(unticked_flag),
        )


class MaintenanceResponse(BaseModel):
    maintenance_id: str
    vehicle_id: str
    component_id: Optional[str] = None
    vehicle_chassis: Optional[str] = None
    mechanic_id: str
    mechanic_name: Optional[str] = None
    maintenance_date: datetime
    description: Optional[str] = None
    status: str
    source_template_id: Optional[str] = None
    source_template_name: Optional[str] = None
    checklist_items: List[ChecklistItemResponse] = []
    checklist_done_count: int = 0
    checklist_total_count: int = 0
    planned_parts: List[PlannedPartUsageResponse] = []

    class Config:
        from_attributes = True


# ── Phase A: Spare Parts Inventory Schemas ───────────────────────────────────

class SparePartCreate(BaseModel):
    name: str
    part_number: Optional[str] = None
    part_key: Optional[str] = None
    quantity: int = Field(0, ge=0, le=100000)
    low_stock_threshold: int = Field(0, ge=0, le=100000)
    supplier: Optional[str] = None
    notes: Optional[str] = None

    @validator("name", pre=True)
    def validate_name(cls, v: Any) -> str:
        res = normalize_and_validate_text(
            v if isinstance(v, str) else str(v or ""),
            field_label="Part name",
            min_len=2,
            max_len=80,
            required=True,
        )
        assert res is not None
        return res

    @validator("part_number", pre=True)
    def validate_part_number(cls, v: Optional[str]) -> Optional[str]:
        return normalize_and_validate_text(
            v, field_label="Part number", min_len=1, max_len=60, required=False
        )

    @validator("part_key", pre=True)
    def validate_part_key(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not str(v).strip():
            return None
        clean = str(v).strip()
        if clean not in BLUEPRINT_PARTS_BY_KEY:
            raise ValueError(f"Unknown blueprint part_key '{clean}'.")
        return clean

    @validator("supplier", pre=True)
    def validate_supplier(cls, v: Optional[str]) -> Optional[str]:
        return normalize_and_validate_text(
            v, field_label="Supplier", min_len=1, max_len=80, required=False
        )

    @validator("notes", pre=True)
    def validate_notes(cls, v: Optional[str]) -> Optional[str]:
        return normalize_and_validate_text(
            v, field_label="Notes", min_len=1, max_len=500, required=False
        )


class SparePartUpdate(BaseModel):
    name: Optional[str] = None
    part_number: Optional[str] = None
    part_key: Optional[str] = None
    low_stock_threshold: Optional[int] = Field(None, ge=0, le=100000)
    supplier: Optional[str] = None
    notes: Optional[str] = None

    @validator("name", pre=True)
    def validate_name(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return normalize_and_validate_text(
            v, field_label="Part name", min_len=2, max_len=80, required=True
        )

    @validator("part_number", pre=True)
    def validate_part_number(cls, v: Optional[str]) -> Optional[str]:
        return normalize_and_validate_text(
            v, field_label="Part number", min_len=1, max_len=60, required=False
        )

    @validator("part_key", pre=True)
    def validate_part_key(cls, v: Optional[str]) -> Optional[str]:
        if v is None or not str(v).strip():
            return None
        clean = str(v).strip()
        if clean not in BLUEPRINT_PARTS_BY_KEY:
            raise ValueError(f"Unknown blueprint part_key '{clean}'.")
        return clean

    @validator("supplier", pre=True)
    def validate_supplier(cls, v: Optional[str]) -> Optional[str]:
        return normalize_and_validate_text(
            v, field_label="Supplier", min_len=1, max_len=80, required=False
        )

    @validator("notes", pre=True)
    def validate_notes(cls, v: Optional[str]) -> Optional[str]:
        return normalize_and_validate_text(
            v, field_label="Notes", min_len=1, max_len=500, required=False
        )


class SparePartReceiveRequest(BaseModel):
    quantity: int = Field(..., ge=1, le=100000, description="Units received (must be >= 1)")
    note: Optional[str] = None

    @validator("note", pre=True)
    def validate_note(cls, v: Optional[str]) -> Optional[str]:
        return normalize_and_validate_text(
            v, field_label="Note", min_len=1, max_len=300, required=False
        )


class SparePartAdjustRequest(BaseModel):
    delta: int = Field(..., description="Signed stock delta (non-zero)")
    reason: str = Field(
        StockMovementReason.ADJUSTMENT.value,
        description="Movement reason: adjustment or correction",
    )
    note: str = Field(..., description="Required audit reason for manual adjustment/correction (3-300 chars)")

    @validator("delta")
    def validate_nonzero(cls, v: int) -> int:
        if v == 0:
            raise ValueError("Adjustment delta cannot be 0.")
        return v

    @validator("reason")
    def validate_reason(cls, v: str) -> str:
        clean = v.strip().lower()
        if clean not in (StockMovementReason.ADJUSTMENT.value, StockMovementReason.CORRECTION.value):
            raise ValueError("Reason must be 'adjustment' or 'correction'.")
        return clean

    @validator("note", pre=True)
    def validate_note(cls, v: Any) -> str:
        res = normalize_and_validate_text(
            v if isinstance(v, str) else str(v or ""),
            field_label="Adjustment reason",
            min_len=3,
            max_len=300,
            required=True,
        )
        assert res is not None
        return res


class SparePartResponse(BaseModel):
    spare_part_id: str
    team_id: str
    name: str
    part_number: Optional[str] = None
    part_key: Optional[str] = None
    quantity: int
    low_stock_threshold: int
    is_low_stock: bool
    supplier: Optional[str] = None
    notes: Optional[str] = None
    active: bool
    created_at: datetime
    updated_at: datetime

    class Config:
        from_attributes = True


class StockMovementResponse(BaseModel):
    movement_id: str
    spare_part_id: str
    delta: int
    reason: str
    note: Optional[str] = None
    maintenance_id: Optional[str] = None
    user_id: str
    user_name: Optional[str] = None
    created_at: datetime

    class Config:
        from_attributes = True


class BlueprintPartResponse(BaseModel):
    part_key: str
    display_name: str
    group: str
    hotspots: Dict[str, str]
    status: str  # good | needs_attention | critical | not_tracked
    is_blocking_assignment: bool = False
    components: List[ComponentResponse] = []
    last_maintenance_date: Optional[datetime] = None
    next_due_date: Optional[datetime] = None
    open_maintenance_count: int = 0
    recent_maintenance: List[MaintenanceResponse] = []
    matching_templates: List[MaintenanceTemplateResponse] = []
    matching_spare_parts: List[SparePartResponse] = []


class VehicleBlueprintResponse(BaseModel):
    vehicle_id: str
    team_id: str
    chassis: str
    engine: str
    vehicle_status: str
    health_status: str
    is_blocking_assignment: bool = False
    critical_components: List[str] = []
    needs_attention_components: List[str] = []
    parts: List[BlueprintPartResponse] = []
    unmapped_components: List[ComponentResponse] = []


class MechanicDashboardSummary(BaseModel):
    total_vehicles: int
    good_count: int
    needs_attention_count: int
    critical_count: int
    upcoming_maintenance_count: int
    low_stock_parts_count: int = 0
    upcoming_maintenance: List[MaintenanceResponse] = []
    recent_activity: List[Dict[str, Any]] = []


# ── Phase C: Maintenance Calendar & Rescheduling ────────────────────────────

class MaintenanceRescheduleRequest(BaseModel):
    maintenance_date: datetime = Field(..., description="New scheduled maintenance date & time (UTC)")
    description: Optional[str] = Field(
        None, description="Optional updated description (1-500 chars)"
    )

    @validator("maintenance_date")
    def validate_reschedule_date_not_past(cls, v: datetime) -> datetime:
        dt = v if v.tzinfo else v.replace(tzinfo=timezone.utc)
        cutoff = datetime.now(timezone.utc) - timedelta(minutes=2)
        if dt < cutoff:
            raise ValueError("Rescheduled maintenance date cannot be in the past.")
        return dt

    @validator("description", pre=True)
    def validate_reschedule_description(cls, v: Optional[str]) -> Optional[str]:
        if v is None:
            return None
        return normalize_and_validate_text(
            v,
            field_label="Description",
            min_len=1,
            max_len=500,
            required=False,
        )


class MaintenanceCalendarItem(MaintenanceResponse):
    component_name: Optional[str] = None
    part_key: Optional[str] = None
    is_overdue: bool = False
    has_short_parts: bool = False


class CalendarRaceMarker(BaseModel):
    race_name: str
    event_date: str  # Full UTC ISO-8601 timestamp with trailing 'Z'
    location: Optional[str] = None
    round_number: Optional[int] = None


class MaintenanceCalendarSummary(BaseModel):
    total_in_range: int = 0
    scheduled_count: int = 0
    in_progress_count: int = 0
    completed_count: int = 0
    overdue_count: int = 0
    short_parts_count: int = 0


class MaintenanceCalendarResponse(BaseModel):
    start: datetime
    end: datetime
    summary: MaintenanceCalendarSummary
    items: List[MaintenanceCalendarItem] = []
    race_events: List[CalendarRaceMarker] = []
