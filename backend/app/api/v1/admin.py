from typing import Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.database import get_db, get_dofe_db
from app.core.security import require_admin
from app.models.ai import AuditLog
from app.models.case import VerificationCase
from app.models.document import Document
from app.models.operations import Feedback, ReferenceSource
from app.models.user import User
from app.schemas.all import (
    AdminFeedbackUpdateRequest,
    ReferenceSourceCreateRequest,
    ReferenceSourceUpdateRequest,
)
from app.services.audit_service import AuditLogService
from app.services.dofe_reference_service import DofeReferenceService

router = APIRouter(prefix="/admin", tags=["Administration"])


@router.get("/overview")
def admin_overview(
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
    dofe_db: Session = Depends(get_dofe_db),
):
    dofe_summary = DofeReferenceService.get_collection_monitoring_summary(dofe_db)
    return {
        "metrics": {
            "registered_users": db.query(User).count(),
            "verification_cases": db.query(VerificationCase).count(),
            "uploaded_documents": db.query(Document).count(),
            "cases_requiring_review": db.query(VerificationCase).filter(VerificationCase.status == "in_review").count(),
            "curated_reference_sources": db.query(ReferenceSource).count(),
            "feedback_open": db.query(Feedback).filter(Feedback.status.in_(["new", "in_review"])).count(),
        },
        "dofe_monitoring": dofe_summary,
    }


@router.get("/users")
def list_users(admin_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    users = db.query(User).order_by(desc(User.created_at)).limit(200).all()
    return [
        {
            "id": u.id,
            "full_name": u.full_name,
            "email": u.email,
            "role": u.role,
            "preferred_language": u.preferred_language,
            "is_active": u.is_active,
            "created_at": u.created_at.isoformat(),
        }
        for u in users
    ]


@router.patch("/users/{user_id}/toggle-active")
def toggle_user_active(
    user_id: int,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    target = db.get(User, user_id)
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if target.id == admin_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot deactivate your own admin account.")
    target.is_active = not target.is_active
    AuditLogService.record(
        db,
        action="admin.user_active_toggled",
        target_type="user",
        target_id=str(target.id),
        actor_user_id=admin_user.id,
        details={"is_active": target.is_active},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    return {"id": target.id, "is_active": target.is_active}


@router.get("/cases")
def admin_list_cases(admin_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    cases = db.query(VerificationCase).order_by(desc(VerificationCase.updated_at)).limit(200).all()
    return [
        {
            "id": c.id,
            "user_id": c.user_id,
            "title": c.title,
            "destination_country": c.destination_country,
            "dofe_lot_no": c.dofe_lot_no,
            "status": c.status,
            "document_count": len(c.documents),
            "updated_at": c.updated_at.isoformat(),
        }
        for c in cases
    ]


@router.get("/dofe-monitoring")
def admin_dofe_monitoring(
    admin_user: User = Depends(require_admin),
    dofe_db: Session = Depends(get_dofe_db),
):
    return DofeReferenceService.get_collection_monitoring_summary(dofe_db)


@router.get("/sources")
def list_reference_sources(admin_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    return db.query(ReferenceSource).order_by(desc(ReferenceSource.updated_at)).all()


@router.post("/sources", status_code=status.HTTP_201_CREATED)
def create_reference_source(
    payload: ReferenceSourceCreateRequest,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    src = ReferenceSource(**payload.model_dump())
    db.add(src)
    db.flush()
    AuditLogService.record(
        db,
        action="admin.reference_source_created",
        target_type="reference_source",
        target_id=str(src.id),
        actor_user_id=admin_user.id,
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(src)
    return src


@router.patch("/sources/{source_id}")
def update_reference_source(
    source_id: int,
    payload: ReferenceSourceUpdateRequest,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    src = db.get(ReferenceSource, source_id)
    if not src:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Reference source not found.")
    for k, v in payload.model_dump(exclude_unset=True).items():
        setattr(src, k, v)
    AuditLogService.record(
        db,
        action="admin.reference_source_updated",
        target_type="reference_source",
        target_id=str(src.id),
        actor_user_id=admin_user.id,
        details=payload.model_dump(exclude_unset=True),
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(src)
    return src


@router.get("/feedback")
def list_feedback(
    category: Optional[str] = None,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    q = db.query(Feedback)
    if category:
        q = q.filter(Feedback.category == category)
    return q.order_by(desc(Feedback.created_at)).limit(200).all()


@router.patch("/feedback/{feedback_id}")
def update_feedback(
    feedback_id: int,
    payload: AdminFeedbackUpdateRequest,
    request: Request,
    admin_user: User = Depends(require_admin),
    db: Session = Depends(get_db),
):
    fb = db.get(Feedback, feedback_id)
    if not fb:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Feedback not found.")
    if payload.status in ("new", "in_review", "resolved", "closed"):
        fb.status = payload.status
    if payload.admin_response is not None:
        fb.admin_response = payload.admin_response
        fb.responded_by_user_id = admin_user.id
    AuditLogService.record(
        db,
        action="admin.feedback_updated",
        target_type="feedback",
        target_id=str(fb.id),
        actor_user_id=admin_user.id,
        details={"status": fb.status},
        ip_address=request.client.host if request.client else None,
    )
    db.commit()
    db.refresh(fb)
    return fb


@router.get("/audit-logs")
def list_audit_logs(admin_user: User = Depends(require_admin), db: Session = Depends(get_db)):
    logs = db.query(AuditLog).order_by(desc(AuditLog.created_at)).limit(200).all()
    return [
        {
            "id": l.id,
            "actor_user_id": l.actor_user_id,
            "action": l.action,
            "target_type": l.target_type,
            "target_id": l.target_id,
            "details": l.details_json,
            "ip_address": l.ip_address,
            "created_at": l.created_at.isoformat(),
        }
        for l in logs
    ]
