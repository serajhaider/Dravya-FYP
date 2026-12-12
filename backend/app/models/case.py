from datetime import datetime, timezone
from sqlalchemy import DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base
from app.models.types import JSONBCompat


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


class VerificationCase(Base):
    __tablename__ = "verification_cases"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    title: Mapped[str] = mapped_column(String(200), nullable=False)
    destination_country: Mapped[str | None] = mapped_column(String(120), nullable=True, index=True)
    job_position: Mapped[str | None] = mapped_column(String(150), nullable=True)
    employer_name: Mapped[str | None] = mapped_column(String(200), nullable=True)
    recruitment_agency: Mapped[str | None] = mapped_column(String(200), nullable=True)
    dofe_lot_no: Mapped[str | None] = mapped_column(String(80), nullable=True, index=True)
    selected_reference_job_key: Mapped[str | None] = mapped_column(String(200), nullable=True)
    selected_reference_snapshot: Mapped[dict | None] = mapped_column(JSONBCompat, nullable=True)
    status: Mapped[str] = mapped_column(
        String(40), nullable=False, default="draft", index=True
    )  # draft | in_review | completed | archived
    notes: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow, onupdate=utcnow)

    user = relationship("User", back_populates="cases")
    documents = relationship("Document", back_populates="case", cascade="all, delete-orphan")
    comparisons = relationship("Comparison", back_populates="case", cascade="all, delete-orphan")
    findings = relationship("Finding", back_populates="case", cascade="all, delete-orphan")
    payments = relationship("RecruitmentPayment", back_populates="case", cascade="all, delete-orphan")
    checklist_items = relationship("VerificationChecklistItem", back_populates="case", cascade="all, delete-orphan")
    activities = relationship("CaseActivity", back_populates="case", cascade="all, delete-orphan", order_by="desc(CaseActivity.created_at)")


class CaseActivity(Base):
    __tablename__ = "case_activities"

    id: Mapped[int] = mapped_column(Integer, primary_key=True, index=True)
    case_id: Mapped[int] = mapped_column(ForeignKey("verification_cases.id", ondelete="CASCADE"), nullable=False, index=True)
    user_id: Mapped[int | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    action: Mapped[str] = mapped_column(String(80), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    metadata_json: Mapped[dict | None] = mapped_column(JSONBCompat, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False, default=utcnow)

    case = relationship("VerificationCase", back_populates="activities")
