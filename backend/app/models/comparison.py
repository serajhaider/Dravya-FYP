from datetime import datetime, timezone
from sqlalchemy import Boolean, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.types import JSONBCompat


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class Comparison(Base):
    __tablename__ = "comparisons"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    case_id: Mapped[int] = mapped_column(ForeignKey("verification_cases.id", ondelete="CASCADE"), nullable=False, index=True)
    compared_field: Mapped[str] = mapped_column(String(80), nullable=False, index=True)
    offer_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    contract_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    reference_value: Mapped[str | None] = mapped_column(Text, nullable=True)
    outcome: Mapped[str] = mapped_column(
        String(50), nullable=False, index=True
    )  # match | difference | missing_from_offer | missing_from_contract | missing_from_both | needs_review | insufficient_information
    calculation_details: Mapped[dict | None] = mapped_column(JSONBCompat, nullable=True)
    is_outdated: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    case = relationship("VerificationCase", back_populates="comparisons")
    findings = relationship("Finding", back_populates="comparison", cascade="all, delete-orphan")


class Finding(Base):
    __tablename__ = "findings"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    comparison_id: Mapped[int] = mapped_column(ForeignKey("comparisons.id", ondelete="CASCADE"), nullable=False, index=True)
    case_id: Mapped[int] = mapped_column(ForeignKey("verification_cases.id", ondelete="CASCADE"), nullable=False, index=True)
    finding_type: Mapped[str] = mapped_column(String(60), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    evidence_json: Mapped[dict | None] = mapped_column(JSONBCompat, nullable=True)
    review_status: Mapped[str] = mapped_column(
        String(30), nullable=False, default="pending"
    )  # pending | reviewed | dismissed
    user_notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    reviewed_at: Mapped[datetime | None] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    comparison = relationship("Comparison", back_populates="findings")
    case = relationship("VerificationCase", back_populates="findings")
