"""
Pydantic schemas for Team Manager module endpoints.
"""
from datetime import date, datetime, timedelta, timezone
from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field, field_validator


def _validate_team_since_not_future(v: Optional[date]) -> Optional[date]:
    """
    Validate that a plain calendar `team_since` date is not in the future.
    Uses UTC date + 1 day tolerance so a browser in any valid timezone up to
    UTC+14 submitting its local 'today' date is accepted cleanly, while
    unambiguously future dates (>= UTC today + 2 days) are rejected.
    """
    if v is None:
        return None
    max_allowed = datetime.now(timezone.utc).date() + timedelta(days=1)
    if v > max_allowed:
        raise ValueError("Team join date cannot be in the future.")
    return v


class AssignmentCreate(BaseModel):
    driver_id: str = Field(..., description="ID of the driver to pair")
    vehicle_id: str = Field(..., description="ID of the vehicle to pair")
    season: Optional[int] = Field(2026, ge=1950, le=2100, description="Competition season year")


class DriverSummary(BaseModel):
    driver_id: str
    user_id: str
    driver_number: int
    full_name: str
    nationality: Optional[str] = None
    team_since: Optional[date] = None

    class Config:
        from_attributes = True


class DriverUpdateSchema(BaseModel):
    driver_number: Optional[int] = Field(None, ge=1, le=99)
    nationality: Optional[str] = Field(None, pattern=r"^[A-Za-z\s'-]*$")
    team_since: Optional[date] = None
    is_active: Optional[bool] = None

    @field_validator("team_since")
    @classmethod
    def check_team_since(cls, v: Optional[date]) -> Optional[date]:
        return _validate_team_since_not_future(v)


class VehicleSummary(BaseModel):
    vehicle_id: str
    chassis: str
    engine: str
    status: str
    health_status: Optional[str] = "good"

    class Config:
        from_attributes = True


class DriverVehicleAssignmentResponse(BaseModel):
    assignment_id: str
    team_id: str
    driver_id: str
    vehicle_id: str
    status: str
    assigned_at: datetime
    unassigned_at: Optional[datetime] = None
    season: Optional[int] = None
    driver: Optional[DriverSummary] = None
    vehicle: Optional[VehicleSummary] = None

    class Config:
        from_attributes = True


class VehiclePairingHistoryItem(BaseModel):
    assignment_id: str
    vehicle_id: str
    driver_id: str
    driver_name: str
    driver_number: int
    assigned_at: datetime
    unassigned_at: Optional[datetime] = None
    status: str
    season: Optional[int] = None


class TeamDriverItem(BaseModel):
    driver_id: str
    user_id: str
    driver_number: int
    nationality: Optional[str] = None
    full_name: str
    email: str
    team_since: Optional[date] = None
    is_active: bool = True
    current_vehicle: Optional[VehicleSummary] = None
    current_assignment_id: Optional[str] = None


class TeamVehicleItem(BaseModel):
    vehicle_id: str
    team_id: str
    chassis: str
    engine: str
    status: str
    health_status: Optional[str] = "good"
    current_driver: Optional[DriverSummary] = None
    current_assignment_id: Optional[str] = None


class RecentActivityItem(BaseModel):
    log_id: str
    user_id: Optional[str] = None
    user_name: Optional[str] = None
    action: str
    entity_type: str
    entity_id: Optional[str] = None
    details: Optional[Dict[str, Any]] = None
    created_at: datetime


class TeamDashboardSummary(BaseModel):
    team_id: str
    team_name: str
    driver_count: int
    vehicle_count: int
    active_pairings_count: int
    unassigned_drivers_count: int
    unassigned_vehicles_count: int
    recent_activity: List[RecentActivityItem] = []


class TeamReportResponse(BaseModel):
    report_id: str
    team_id: Optional[str] = None
    generated_by: str
    generator_name: Optional[str] = None
    report_type: str
    created_at: datetime
    data: Optional[Dict[str, Any]] = None

    class Config:
        from_attributes = True


class CalendarDriverResult(BaseModel):
    driver_code: str
    driver_number: int
    full_name: Optional[str] = None
    position: Optional[int] = None
    position_text: Optional[str] = None
    points: Optional[float] = None
    status: Optional[str] = None


class RaceCalendarEvent(BaseModel):
    round_number: int
    country: str
    location: str
    event_name: str
    official_event_name: Optional[str] = None
    event_date: Optional[str] = None
    format: Optional[str] = None
    is_completed: bool
    driver_results: List[CalendarDriverResult] = []


class TeamManagerCalendarResponse(BaseModel):
    season: int
    available_seasons: List[int]
    team_name: str
    events: List[RaceCalendarEvent] = []


class RacePointsItem(BaseModel):
    round_number: int
    event_name: str
    official_event_name: Optional[str] = None
    event_date: Optional[str] = None
    is_completed: bool
    race_points: float
    cumulative_points: float


class SeasonStats(BaseModel):
    season: int
    total_points: float
    avg_finishing_position: Optional[float] = None
    wins_count: int
    podiums_count: int
    races_completed: int
    total_races: int
    is_partial: bool
    unavailable_rounds: List[int] = Field(default_factory=list)
    race_by_race_points: List[RacePointsItem] = []


class SeasonComparisonResponse(BaseModel):
    team_id: str
    team_name: str
    season_a: int
    season_b: int
    available_seasons: List[int]
    stats_a: SeasonStats
    stats_b: SeasonStats


class RoundPointsItem(BaseModel):
    round: int
    race_name: str
    location: Optional[str] = None
    is_sprint: bool = False
    official_event_name: Optional[str] = None
    event_date: Optional[str] = None
    is_completed: bool = True
    points: float
    cumulative_points: float


class DriverSeasonBreakdown(BaseModel):
    driver_code: str
    full_name: Optional[str] = None
    points: float
    wins: int
    podiums: int


class SeasonSummary(BaseModel):
    season: int
    rounds_completed: int
    total_rounds: int = 0
    total_points: float
    wins: int
    podiums: int
    best_finish: Optional[int] = None
    points_per_round: List[RoundPointsItem] = Field(default_factory=list)
    per_driver: List[DriverSeasonBreakdown] = Field(default_factory=list)
    unavailable_rounds: List[int] = Field(default_factory=list)
    team_match_warning: Optional[str] = None


class SeasonComparison(BaseModel):
    team_id: str
    team_name: str
    fastf1_team_name: str
    available_seasons: List[int] = Field(default_factory=list)
    seasons: List[SeasonSummary] = Field(default_factory=list)
    unavailable_seasons: List[int] = Field(default_factory=list)
    note: Optional[str] = None


class StaffMemberItem(BaseModel):
    user_id: str
    full_name: str
    email: str
    role_id: str
    role_name: str
    status: str
    team_since: Optional[date] = None
    driver_number: Optional[int] = None
    fastf1_code: Optional[str] = None
    nationality: Optional[str] = None

    class Config:
        from_attributes = True


class StaffUpdateSchema(BaseModel):
    team_since: Optional[date] = None
    full_name: Optional[str] = Field(None, min_length=2, max_length=100, pattern=r"^[A-Za-z\s'-]+$")
    status: Optional[str] = None

    @field_validator("team_since")
    @classmethod
    def check_team_since(cls, v: Optional[date]) -> Optional[date]:
        return _validate_team_since_not_future(v)

