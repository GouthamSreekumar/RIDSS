"""
Team SQLAlchemy model.
"""
import uuid
from sqlalchemy import Boolean, CheckConstraint, Column, String, UniqueConstraint
from sqlalchemy.orm import relationship

from app.models.base import Base


class Team(Base):
    __tablename__ = "teams"

    team_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    team_name = Column(String, nullable=False, index=True)
    fastf1_team_name = Column(String(255), nullable=False, default="Oracle Red Bull Racing")
    principal = Column(String, nullable=True)
    headquarters = Column(String, nullable=True)
    singleton = Column(Boolean, nullable=False, default=True)

    __table_args__ = (
        CheckConstraint("singleton = true", name="ck_teams_singleton"),
        UniqueConstraint("singleton", name="uq_teams_singleton"),
    )

    users = relationship("User", back_populates="team")
    vehicles = relationship("Vehicle", back_populates="team")
