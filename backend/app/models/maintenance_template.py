"""
Maintenance Templates, Template Steps, Template Default Parts,
and Copied Work-Order Checklist Items (Phase B).
"""
import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    CheckConstraint,
    Column,
    DateTime,
    ForeignKey,
    Index,
    Integer,
    String,
    UniqueConstraint,
    func,
)
from sqlalchemy.orm import relationship

from app.models.base import Base


class MaintenanceTemplate(Base):
    __tablename__ = "maintenance_templates"

    template_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    team_id = Column(String, ForeignKey("teams.team_id"), nullable=False, index=True)
    name = Column(String(60), nullable=False)
    description = Column(String(300), nullable=True)
    part_key = Column(String(64), nullable=True, index=True)
    estimated_minutes = Column(Integer, nullable=True)
    active = Column(Boolean, nullable=False, default=True, index=True)
    created_at = Column(
        DateTime(timezone=True), nullable=False, default=lambda: datetime.now(timezone.utc)
    )
    updated_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
    )

    steps = relationship(
        "MaintenanceTemplateStep",
        back_populates="template",
        order_by="MaintenanceTemplateStep.position.asc()",
        cascade="all, delete-orphan",
    )
    default_parts = relationship(
        "MaintenanceTemplatePart",
        back_populates="template",
        cascade="all, delete-orphan",
    )

    __table_args__ = (
        CheckConstraint(
            "estimated_minutes IS NULL OR estimated_minutes >= 1",
            name="ck_maint_templates_est_mins_pos",
        ),
        Index(
            "uq_maint_templates_team_name_lower",
            "team_id",
            func.lower(name),
            unique=True,
        ),
    )


class MaintenanceTemplateStep(Base):
    __tablename__ = "maintenance_template_steps"

    step_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    template_id = Column(
        String,
        ForeignKey("maintenance_templates.template_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    position = Column(Integer, nullable=False)
    text = Column(String(200), nullable=False)

    template = relationship("MaintenanceTemplate", back_populates="steps")

    __table_args__ = (
        CheckConstraint("position >= 1", name="ck_template_steps_pos_ge1"),
        UniqueConstraint("template_id", "position", name="uq_template_step_position"),
    )


class MaintenanceTemplatePart(Base):
    __tablename__ = "maintenance_template_parts"

    template_part_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    template_id = Column(
        String,
        ForeignKey("maintenance_templates.template_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    spare_part_id = Column(
        String, ForeignKey("spare_parts.spare_part_id"), nullable=False, index=True
    )
    quantity_planned = Column(Integer, nullable=False, default=1)

    template = relationship("MaintenanceTemplate", back_populates="default_parts")
    spare_part = relationship("SparePart")

    __table_args__ = (
        CheckConstraint("quantity_planned >= 1", name="ck_template_parts_qty_pos"),
        UniqueConstraint("template_id", "spare_part_id", name="uq_template_part_unique"),
    )


class MaintenanceChecklistItem(Base):
    __tablename__ = "maintenance_checklist_items"

    checklist_item_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    maintenance_id = Column(
        String,
        ForeignKey("maintenances.maintenance_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    position = Column(Integer, nullable=False)
    text = Column(String(200), nullable=False)
    done = Column(Boolean, nullable=False, default=False)
    done_by_user_id = Column(String, ForeignKey("users.user_id", ondelete="SET NULL"), nullable=True)
    done_at = Column(DateTime(timezone=True), nullable=True)

    maintenance = relationship("Maintenance", back_populates="checklist_items")
    done_by_user = relationship("User")

    __table_args__ = (
        CheckConstraint("position >= 1", name="ck_maint_checklist_pos_ge1"),
        UniqueConstraint("maintenance_id", "position", name="uq_maint_checklist_position"),
    )
