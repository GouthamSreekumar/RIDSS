"""
Pydantic v2 schemas for Team and Team Profile management.
"""
from typing import Dict, List, Optional
from pydantic import BaseModel, ConfigDict, Field, field_validator

from app.schemas.user import UserResponse


class TeamCreate(BaseModel):
    team_name: str = Field(..., min_length=2, max_length=100)
    principal: Optional[str] = Field(None, pattern=r"^[A-Za-z\s'-]*$")
    headquarters: Optional[str] = None
    fastf1_team_name: Optional[str] = Field(None, min_length=1, max_length=255)


class TeamUpdate(BaseModel):
    team_name: Optional[str] = Field(None, min_length=2, max_length=100)
    principal: Optional[str] = Field(None, pattern=r"^[A-Za-z\s'-]*$")
    headquarters: Optional[str] = None
    fastf1_team_name: Optional[str] = Field(None, min_length=1, max_length=255)

    @field_validator("fastf1_team_name")
    @classmethod
    def validate_fastf1_name(cls, v: Optional[str]) -> Optional[str]:
        if v is not None:
            v = v.strip()
            if not v:
                raise ValueError("FastF1 team match name cannot be empty or whitespace.")
        return v


class TeamResponse(BaseModel):
    team_id: str
    team_name: str
    fastf1_team_name: str = "Oracle Red Bull Racing"
    principal: Optional[str] = None
    headquarters: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)


class TeamProfileResponse(TeamResponse):
    member_counts_by_role: Dict[str, int] = Field(default_factory=dict)
    total_members: int = 0

    model_config = ConfigDict(from_attributes=True)


class TeamDetailResponse(TeamResponse):
    members: List[UserResponse] = []

    model_config = ConfigDict(from_attributes=True)


class AssignTeamMemberRequest(BaseModel):
    user_id: str
