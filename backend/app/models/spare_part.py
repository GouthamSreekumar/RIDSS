"""
Spare Parts Inventory, Stock Movements, and Maintenance Part Usage models (Phase A).
"""
import enum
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
    Text,
    UniqueConstraint,
    func,
    text,
)
from sqlalchemy.orm import relationship

from app.models.base import Base


class StockMovementReason(str, enum.Enum):
    RECEIVED = "received"
    USED_IN_MAINTENANCE = "used_in_maintenance"
    ADJUSTMENT = "adjustment"
    CORRECTION = "correction"


class SparePart(Base):
    __tablename__ = "spare_parts"

    spare_part_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    team_id = Column(String, ForeignKey("teams.team_id"), nullable=False, index=True)
    name = Column(String(80), nullable=False)
    part_number = Column(String(60), nullable=True)
    part_key = Column(String(64), nullable=True, index=True)
    quantity = Column(Integer, nullable=False, default=0)
    low_stock_threshold = Column(Integer, nullable=False, default=0)
    supplier = Column(String(80), nullable=True)
    notes = Column(Text, nullable=True)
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

    team = relationship("Team")
    movements = relationship(
        "StockMovement",
        back_populates="spare_part",
        order_by="StockMovement.created_at.desc()",
    )
    maintenance_usages = relationship("MaintenancePartUsage", back_populates="spare_part")

    __table_args__ = (
        CheckConstraint("quantity >= 0", name="ck_spare_parts_quantity_nonneg"),
        CheckConstraint("low_stock_threshold >= 0", name="ck_spare_parts_threshold_nonneg"),
        Index(
            "uq_spare_parts_team_part_number_lower",
            "team_id",
            func.lower(part_number),
            unique=True,
            postgresql_where=text("part_number IS NOT NULL"),
            sqlite_where=text("part_number IS NOT NULL"),
        ),
    )


class StockMovement(Base):
    __tablename__ = "stock_movements"

    movement_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    spare_part_id = Column(
        String, ForeignKey("spare_parts.spare_part_id"), nullable=False, index=True
    )
    delta = Column(Integer, nullable=False)
    reason = Column(String(32), nullable=False)
    note = Column(String(300), nullable=True)
    maintenance_id = Column(
        String,
        ForeignKey("maintenances.maintenance_id", ondelete="SET NULL"),
        nullable=True,
        index=True,
    )
    user_id = Column(String, ForeignKey("users.user_id"), nullable=False, index=True)
    created_at = Column(
        DateTime(timezone=True),
        nullable=False,
        default=lambda: datetime.now(timezone.utc),
        index=True,
    )

    spare_part = relationship("SparePart", back_populates="movements")
    maintenance = relationship("Maintenance")
    user = relationship("User")

    __table_args__ = (
        CheckConstraint("delta != 0", name="ck_stock_movements_delta_nonzero"),
    )


class MaintenancePartUsage(Base):
    __tablename__ = "maintenance_part_usages"

    usage_id = Column(String, primary_key=True, default=lambda: str(uuid.uuid4()))
    maintenance_id = Column(
        String,
        ForeignKey("maintenances.maintenance_id", ondelete="CASCADE"),
        nullable=False,
        index=True,
    )
    spare_part_id = Column(
        String, ForeignKey("spare_parts.spare_part_id"), nullable=False, index=True
    )
    quantity_planned = Column(Integer, nullable=False)

    maintenance = relationship("Maintenance", back_populates="part_usages")
    spare_part = relationship("SparePart", back_populates="maintenance_usages")

    __table_args__ = (
        CheckConstraint("quantity_planned >= 1", name="ck_maint_part_usage_qty_pos"),
        UniqueConstraint("maintenance_id", "spare_part_id", name="uq_maint_part_usage_unique"),
    )
