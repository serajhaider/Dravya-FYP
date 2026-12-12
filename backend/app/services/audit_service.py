from typing import Any, Optional
from sqlalchemy.orm import Session

from app.models.ai import AuditLog


class AuditLogService:
    @staticmethod
    def record(
        db: Session,
        action: str,
        target_type: str,
        target_id: Optional[str] = None,
        actor_user_id: Optional[int] = None,
        details: Optional[dict[str, Any]] = None,
        ip_address: Optional[str] = None,
    ) -> AuditLog:
        entry = AuditLog(
            actor_user_id=actor_user_id,
            action=action,
            target_type=target_type,
            target_id=str(target_id) if target_id is not None else None,
            details_json=details,
            ip_address=ip_address,
        )
        db.add(entry)
        db.flush()
        return entry
