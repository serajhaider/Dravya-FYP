from pathlib import Path
from typing import Optional

from fastapi import APIRouter, Depends, File, HTTPException, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.security import get_current_user
from app.models.document import Document
from app.models.operations import RecruitmentPayment
from app.models.user import User
from app.schemas.all import PaymentUpdateRequest
from app.services.ai_conversation_service import AiConversationService
from app.services.document_extraction_service import DocumentService
from app.services.payment_service import RecruitmentPaymentService

router = APIRouter(tags=["Documents & Payments"])


@router.get("/documents")
def list_my_documents(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    docs = (
        db.query(Document)
        .filter(Document.user_id == current_user.id)
        .order_by(Document.created_at.desc())
        .all()
    )
    return [
        {
            "id": d.id,
            "case_id": d.case_id,
            "document_type": d.document_type,
            "original_filename": d.original_filename,
            "mime_type": d.mime_type,
            "file_size": d.file_size,
            "processing_status": d.processing_status,
            "ocr_engine": d.ocr_engine,
            "created_at": d.created_at.isoformat(),
        }
        for d in docs
    ]


@router.get("/documents/{document_id}/download")
def download_document(
    document_id: int,
    inline: bool = False,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = DocumentService.get_owned_document(db, document_id, current_user)
    file_path = Path(doc.storage_path)
    if not file_path.exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Stored file not found.")
    disposition = "inline" if inline else "attachment"
    return FileResponse(
        path=str(file_path),
        media_type=doc.mime_type,
        filename=doc.original_filename,
        content_disposition_type=disposition,
        headers={"Cache-Control": "private, no-store"},
    )


@router.post("/documents/{document_id}/summarize")
def summarize_document(
    document_id: int,
    language: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = DocumentService.get_owned_document(db, document_id, current_user)
    lang = language if language in ("en", "ne") else current_user.preferred_language
    return AiConversationService.summarize_document(db, current_user, doc, language=lang)


@router.delete("/documents/{document_id}")
def delete_document(
    document_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    doc = DocumentService.get_owned_document(db, document_id, current_user)
    DocumentService.delete_document(db, doc, current_user)
    return {"message": "Document deleted."}


@router.patch("/payments/{payment_id}")
def update_payment(
    payment_id: int,
    payload: PaymentUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    p = db.get(RecruitmentPayment, payment_id)
    if not p or p.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found.")
    db.refresh(p, with_for_update=True)
    before = RecruitmentPaymentService.snapshot(p)
    data = payload.model_dump(exclude_unset=True)
    from app.services.payment_service import ALLOWED_PAYMENT_CATEGORIES
    if data.get("category") is not None and data["category"] not in ALLOWED_PAYMENT_CATEGORIES:
        raise HTTPException(422, "Invalid payment category.")
    for k, v in data.items():
        if v is not None:
            setattr(p, k, v.strip().upper() if k == "currency" else v)
    RecruitmentPaymentService.correction(db,p,before)
    db.commit()
    db.refresh(p)
    return {"id": p.id, "amount": float(p.amount), "currency": p.currency}


@router.delete("/payments/{payment_id}")
def delete_payment(
    payment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    p = db.get(RecruitmentPayment, payment_id)
    if not p or p.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found.")
    if p.receipt_storage_path and Path(p.receipt_storage_path).exists():
        try:
            Path(p.receipt_storage_path).unlink()
        except OSError:
            pass
    db.delete(p)
    db.commit()
    return {"message": "Payment deleted."}


@router.post("/payments/{payment_id}/receipt")
async def upload_payment_receipt(
    payment_id: int,
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    p = db.get(RecruitmentPayment, payment_id)
    if not p or p.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Payment not found.")
    updated = await RecruitmentPaymentService.attach_receipt(db, p, current_user, file)
    return {"id": updated.id, "receipt_filename": updated.receipt_filename, "has_receipt": True}


@router.get("/payments/{payment_id}/receipt")
def download_payment_receipt(
    payment_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    p = db.get(RecruitmentPayment, payment_id)
    if not p or p.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Receipt not found.")
    if not p.receipt_storage_path or not Path(p.receipt_storage_path).exists():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Receipt file not found.")
    return FileResponse(
        path=p.receipt_storage_path,
        media_type=p.receipt_mime_type or "application/octet-stream",
        filename=p.receipt_filename or "receipt",
        headers={"Cache-Control": "private, no-store"},
    )
