"""
Team service layer — provides singleton team retrieval for new code.
"""
from typing import Optional
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from app.models.team import Team


async def get_team(db: AsyncSession) -> Team:
    """
    Returns the single operational team managed by RIDSS.
    Raises RuntimeError if no team record exists in database.
    """
    res = await db.execute(select(Team).limit(1))
    team = res.scalar_one_or_none()
    if not team:
        raise RuntimeError("RIDSS database error: No operational team record located.")
    return team
