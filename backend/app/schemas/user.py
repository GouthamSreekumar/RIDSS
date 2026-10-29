"""
Pydantic v2 schemas for User management.
"""
import re
from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, EmailStr, Field, field_validator


class UserCreate(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=100, pattern=r"^[A-Za-z\s'-]+$")
    email: EmailStr
    password: str = Field(..., min_length=8)
    role_id: str
    team_id: Optional[str] = None

    @field_validator("password")
    @classmethod
    def validate_password_strength(cls, v: str) -> str:
        if len(v) < 8:
            raise ValueError("Password must be at least 8 characters long.")
        if not re.search(r"[A-Z]", v):
            raise ValueError("Password must contain at least one uppercase letter (A-Z).")
        if not re.search(r"[a-z]", v):
            raise ValueError("Password must contain at least one lowercase letter (a-z).")
        if not re.search(r"[\d!@#$%^&*(),.?\":{}|<>\-_=+]", v):
            raise ValueError("Password must contain at least one number or special character.")
        return v


class UserUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=100, pattern=r"^[A-Za-z\s'-]+$")
    email: Optional[EmailStr] = None
    role_id: Optional[str] = None
    team_id: Optional[str] = None
    status: Optional[str] = None


class UserStatusUpdate(BaseModel):
    status: str = Field(..., pattern="^(active|disabled)$")


class BulkUserStatusUpdate(BaseModel):
    user_ids: List[str] = Field(..., min_length=1)
    status: str = Field(..., pattern="^(active|disabled)$")



class UserRoleResponse(BaseModel):
    role_id: str
    role_name: str

    model_config = ConfigDict(from_attributes=True)


class UserTeamResponse(BaseModel):
    team_id: str
    team_name: str

    model_config = ConfigDict(from_attributes=True)


class UserResponse(BaseModel):
    user_id: str
    full_name: str
    email: EmailStr
    role_id: str
    team_id: Optional[str] = None
    status: str
    created_at: datetime
    role: Optional[UserRoleResponse] = None
    team: Optional[UserTeamResponse] = None

    model_config = ConfigDict(from_attributes=True)
