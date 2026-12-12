from collections import defaultdict
from pathlib import Path
from typing import Any, Optional
import uuid

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.case import VerificationCase
from app.models.operations import RecruitmentPayment
from app.models.user import User
from app.services.case_service import VerificationCaseService
from app.services.document_extraction_service import _detect_magic_mime

ALLOWED_PAYMENT_CATEGORIES = {
    "recruitment_service_charge",
    "medical_examination",
    "insurance",
    "document_preparation",
    "visa_related",
    "travel_expense",
    "other",
}


class RecruitmentPaymentService:
    @staticmethod
    def get_summary(db: Session, case: VerificationCase) -> dict[str, Any]:
        payments = (
            db.query(RecruitmentPayment)
            .filter(RecruitmentPayment.case_id == case.id)
            .order_by(RecruitmentPayment.payment_date.desc(), RecruitmentPayment.id.desc())
            .all()
        )
        totals_by_currency: dict[str, float] = defaultdict(float)
        with_receipt = 0
        without_receipt = 0
        for p in payments:
            totals_by_currency[p.currency] = round(totals_by_currency[p.currency] + float(p.amount), 2)
            if p.receipt_storage_path:
                with_receipt += 1
            else:
                without_receipt += 1

        dofe_charge_note = None
        if case.selected_reference_snapshot and case.selected_reference_snapshot.get("service_charge"):
            dofe_charge_note = (
                f"Linked DOFE lot {case.dofe_lot_no} lists service/recruitment charge info: "
                f"'{case.selected_reference_snapshot.get('service_charge')}'. "
                "Compare your recorded payments carefully against official receipts; Dravya does not make legal determinations."
            )

        return {
            "count": len(payments),
            "totals_by_currency": dict(totals_by_currency),
            "with_receipt": with_receipt,
            "without_receipt": without_receipt,
            "dofe_reference_charge_note": dofe_charge_note,
            "items": payments,
        }

    @staticmethod
    def create_payment(
        db: Session,
        case: VerificationCase,
        user: User,
        amount: float,
        currency: str,
        payment_date: str,
        category: str,
        description: Optional[str] = None,
        recipient: Optional[str] = None,
    ) -> RecruitmentPayment:
        if amount <= 0:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Payment amount must be greater than zero.")
        cat = category if category in ALLOWED_PAYMENT_CATEGORIES else "other"
        payment = RecruitmentPayment(
            case_id=case.id,
            user_id=user.id,
            amount=amount,
            currency=currency.strip().upper()[:12],
            payment_date=payment_date.strip(),
            category=cat,
            description=description.strip() if description else None,
            recipient=recipient.strip() if recipient else None,
        )
        db.add(payment)
        VerificationCaseService.log_activity(
            db,
            case_id=case.id,
            user_id=user.id,
            action="payment.recorded",
            description=f"Recorded recruitment payment: {amount:g} {payment.currency} ({cat.replace('_', ' ')}).",
        )
        db.commit()
        db.refresh(payment)
        return payment

    @staticmethod
    async def attach_receipt(
        db: Session,
        payment: RecruitmentPayment,
        user: User,
        upload_file: UploadFile,
    ) -> RecruitmentPayment:
        settings = get_settings()
        content = await upload_file.read()
        if not content:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Receipt file is empty.")
        if len(content) > settings.max_upload_bytes:
            raise HTTPException(status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE, detail="Receipt file too large.")

        safe_mime = _detect_magic_mime(
            content[:16],
            upload_file.content_type or "",
            upload_file.filename or "receipt.bin",
        )
        ext = ".pdf" if safe_mime == "application/pdf" else "." + safe_mime.split("/")[1].replace("jpeg", "jpg")
        dest_dir = settings.storage_path / f"user_{user.id}" / "receipts"
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest_path = dest_dir / f"payment_{payment.id}_{uuid.uuid4().hex}{ext}"
        dest_path.write_bytes(content)

        # Delete old receipt file if replacing
        if payment.receipt_storage_path and Path(payment.receipt_storage_path).exists():
            try:
                Path(payment.receipt_storage_path).unlink()
            except OSError:
                pass

        payment.receipt_filename = Path(upload_file.filename or f"receipt{ext}").name[:255]
        payment.receipt_storage_path = str(dest_path)
        payment.receipt_mime_type = safe_mime
        db.commit()
        db.refresh(payment)
        return payment
