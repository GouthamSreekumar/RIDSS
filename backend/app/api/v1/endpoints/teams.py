"""
Team and Team Profile Management API endpoints.
Reconciled for single-team architecture.
"""
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.api.v1.endpoints.auth import _get_current_user
from app.core.rbac import require_permission
from app.db.session import get_db
from app.models.role import Role
from app.models.team import Team
from app.models.user import User
from app.schemas.team import TeamProfileResponse, TeamResponse, TeamUpdate
from app.services.audit import log_audit_event
from app.services.team_service import get_team

# General team read router (e.g. for Team Manager and operational views)
router = APIRouter(prefix="/teams", tags=["teams"])

# Admin Team Profile router (strictly Administrator clearance)
admin_team_router = APIRouter(prefix="/admin/team", tags=["admin-team"])


async def require_admin_clearance(current_user: User = Depends(_get_current_user)) -> User:
    """Dependency ensuring caller holds Administrator role."""
    role_name = getattr(current_user.role, "role_name", "") if current_user.role else ""
    if role_name != "Administrator":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Administrator clearance required for team profile configuration.",
        )
    return current_user


# ── Operational Read Access (Team Manager, etc.) ─────────────────────────────

@router.get("/{team_id}", response_model=TeamResponse)
async def get_team_by_id(
    team_id: str,
    db: AsyncSession = Depends(get_db),
    _current_user: User = Depends(require_permission("teams:read")),
) -> TeamResponse:
    """
    Get the operational team details by ID (read-only for authorized crew).
    """
    res = await db.execute(select(Team).where(Team.team_id == team_id))
    team = res.scalar_one_or_none()
    if not team:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Team with ID '{team_id}' not found.",
        )
    return team


# ── Administrator Single-Team Profile Endpoints ──────────────────────────────

@admin_team_router.get("", response_model=TeamProfileResponse)
async def get_admin_team_profile(
    db: AsyncSession = Depends(get_db),
    _admin_user: User = Depends(require_admin_clearance),
) -> TeamProfileResponse:
    """
    Returns the single operational team managed by RIDSS, along with
    read-only aggregate member counts grouped by operational role.
    """
    team = await get_team(db)

    # Compute member counts grouped by role
    counts_res = await db.execute(
        select(Role.role_name, func.count(User.user_id))
        .join(User, Role.role_id == User.role_id)
        .where(User.team_id == team.team_id)
        .group_by(Role.role_name)
    )
    counts = {r_name: cnt for r_name, cnt in counts_res.fetchall()}
    total = sum(counts.values())

    return TeamProfileResponse(
        team_id=team.team_id,
        team_name=team.team_name,
        fastf1_team_name=team.fastf1_team_name,
        principal=team.principal,
        headquarters=team.headquarters,
        member_counts_by_role=counts,
        total_members=total,
    )


@admin_team_router.patch("", response_model=TeamProfileResponse)
async def update_admin_team_profile(
    team_in: TeamUpdate,
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_admin_clearance),
) -> TeamProfileResponse:
    """
    Update team profile attributes: display name, principal, headquarters,
    and FastF1 match identifier.
    Logs audit event 'team_profile_updated' with before and after values.
    """
    team = await get_team(db)

    # Validate fastf1_team_name cannot be empty or whitespace
    if team_in.fastf1_team_name is not None:
        trimmed = team_in.fastf1_team_name.strip()
        if not trimmed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="FastF1 team match name cannot be empty. Telemetry and driver matching depend on this value.",
            )

    before_values = {
        "team_name": team.team_name,
        "principal": team.principal,
        "headquarters": team.headquarters,
        "fastf1_team_name": team.fastf1_team_name,
    }

    if team_in.team_name is not None:
        team.team_name = team_in.team_name.strip()
    if team_in.principal is not None:
        team.principal = team_in.principal.strip() if team_in.principal else None
    if team_in.headquarters is not None:
        team.headquarters = team_in.headquarters.strip() if team_in.headquarters else None
    if team_in.fastf1_team_name is not None:
        team.fastf1_team_name = team_in.fastf1_team_name.strip()

    after_values = {
        "team_name": team.team_name,
        "principal": team.principal,
        "headquarters": team.headquarters,
        "fastf1_team_name": team.fastf1_team_name,
    }

    # Log audit event with before and after values
    await log_audit_event(
        db=db,
        user_id=current_user.user_id,
        action="team_profile_updated",
        entity_type="Team",
        entity_id=team.team_id,
        details={"before": before_values, "after": after_values},
        request=request,
    )

    await db.commit()
    await db.refresh(team)

    # Re-compute member counts
    counts_res = await db.execute(
        select(Role.role_name, func.count(User.user_id))
        .join(User, Role.role_id == User.role_id)
        .where(User.team_id == team.team_id)
        .group_by(Role.role_name)
    )
    counts = {r_name: cnt for r_name, cnt in counts_res.fetchall()}
    total = sum(counts.values())

    return TeamProfileResponse(
        team_id=team.team_id,
        team_name=team.team_name,
        fastf1_team_name=team.fastf1_team_name,
        principal=team.principal,
        headquarters=team.headquarters,
        member_counts_by_role=counts,
        total_members=total,
    )
