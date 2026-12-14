from typing import List, Optional
from sqlalchemy.orm import Session

from app.models.case import VerificationCase


class CaseRepository:
    """Data-access layer for worker verification cases."""

    @staticmethod
    def list_for_user(db: Session, user_id: int) -> List[VerificationCase]:
        return (
            db.query(VerificationCase)
            .filter(VerificationCase.user_id == user_id)
            .order_by(VerificationCase.updated_at.desc())
            .all()
        )

    @staticmethod
    def get_for_user(db: Session, case_id: int, user_id: int) -> Optional[VerificationCase]:
        return (
            db.query(VerificationCase)
            .filter(VerificationCase.id == case_id, VerificationCase.user_id == user_id)
            .first()
        )
