from collections import defaultdict
from decimal import Decimal
from pathlib import Path
from typing import Any, Optional
import uuid

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.models.case import CaseActivity, VerificationCase
from app.services.amounts import amount_terms, currency_code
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


def analyse_payments(case, payments):
    """Compare each payment group once, never add stated fees across sources."""
    term = next((x for x in case.comparisons if x.compared_field == "recruitment_charges" and not x.is_outdated), None)
    fees = {"Offer": term.offer_value if term else None, "Contract": term.contract_value if term else None,
            "DOFE": (case.selected_reference_snapshot or {}).get("service_charge")}
    grouped = defaultdict(list)
    for payment in payments:
        grouped[(payment.category, currency_code(payment.currency))].append(payment)
    findings = []
    for (purpose, currency), rows in grouped.items():
        paid = sum((Decimal(str(x.amount)) for x in rows), Decimal(0))
        ids = ", ".join(f"#{x.id}" for x in rows)
        gaps = [str(x.id) for x in rows if not x.receipt_storage_path]
        charges = {k: v for k, v in fees.items() if v is not None and str(v).strip()} if purpose == "recruitment_service_charge" else {}
        stated = ", ".join(f"{k} {v}" for k, v in charges.items())
        terms = [amount_terms(v) for v in charges.values()]
        extra = None
        action = "Ask for an itemised written fee explanation."
        if not terms:
            status, reason = "unsupported", "No written fee is stated for this purpose."
        elif None in terms or len(set(terms)) > 1 or terms[0][1] != currency:
            status, reason = "review", "Amounts or currencies are unclear or disagree. No subtraction applied."
            action = "Confirm the amount, purpose and currency in writing."
        else:
            difference = paid - terms[0][0]
            extra = f"{max(Decimal(0), difference):.2f}"
            status = "clarify" if difference > 0 else "within"
            reason = f"{currency} {paid:.2f} - {terms[0][0]:.2f} = {difference:.2f}. "
            if difference > 0:
                reason += f"{currency} {extra} extra to clarify."
                action = "Ask for an itemised explanation before paying more."
            else:
                reason += "No extra charge recorded."
                action = "Keep the itemised receipt with your case."
        evidence = f"Payments {ids} · {currency} {paid:.2f}" + (f" · {stated}" if stated else "")
        if gaps:
            evidence += " · No receipt on file for #" + ", #".join(gaps) + "."
            if status == "within":
                action = ""
            action = (action + " Request receipts for #" + ", #".join(gaps) + ".").strip()
        findings.append(dict(purpose=purpose, currency=currency, status=status, paid=f"{paid:.2f}",
                             missing_receipts=gaps, stated=stated, extra=extra, evidence=evidence, reason=reason, action=action))
    return findings


class RecruitmentPaymentService:
    @staticmethod
    def snapshot(payment):
        return {k: str(getattr(payment,k) or "") if k != "amount" else f"{payment.amount:.2f}"
                for k in ("amount","currency","payment_date","category","description","recipient","receipt_filename")}

    @classmethod
    def correction(cls,db,payment,before,receipt=False):
        after = cls.snapshot(payment)
        if before != after or receipt:
            VerificationCaseService.log_activity(db,payment.case_id,"payment.corrected",
                "Receipt updated." if receipt else "Payment corrected.",payment.user_id,
                metadata=dict(payment_id=payment.id,before=before,after=after,receipt=receipt))

    @staticmethod
    def get_summary(db: Session, case: VerificationCase) -> dict[str, Any]:
        payments = (
            db.query(RecruitmentPayment)
            .filter(RecruitmentPayment.case_id == case.id)
            .order_by(RecruitmentPayment.payment_date.desc(), RecruitmentPayment.id.desc())
            .all()
        )
        totals_by_currency: dict[str, Decimal] = defaultdict(Decimal)
        with_receipt = 0
        without_receipt = 0
        for p in payments:
            totals_by_currency[currency_code(p.currency)] += Decimal(str(p.amount))
            if p.receipt_storage_path:
                with_receipt += 1
            else:
                without_receipt += 1

        dofe_charge_note = None
        if case.selected_reference_snapshot and case.selected_reference_snapshot.get("service_charge") is not None:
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
            "risks": analyse_payments(case, payments),
            "items": payments,
        }

    @staticmethod
    def create_payment(
        db: Session,
        case: VerificationCase,
        user: User,
        amount: Decimal,
        currency: str,
        payment_date: str,
        category: str,
        description: Optional[str] = None,
        recipient: Optional[str] = None,
        request_id: Optional[str] = None,
    ) -> RecruitmentPayment:
        if request_id:
            # Serialise retries for this case, including simultaneous double submissions.
            db.query(VerificationCase).filter_by(id=case.id, user_id=user.id).with_for_update().one()
            activity = db.query(CaseActivity).filter_by(case_id=case.id, user_id=user.id, action="payment.recorded").filter(
                CaseActivity.metadata_json["request_id"].as_string() == request_id
            ).first()
            if activity:
                existing = db.query(RecruitmentPayment).filter_by(
                    id=activity.metadata_json["payment_id"], case_id=case.id, user_id=user.id).first()
                if (not existing or existing.amount != amount or existing.currency != currency.strip().upper()
                        or existing.category != category or existing.payment_date != payment_date.strip()
                        or (existing.description or "") != (description or "").strip()
                        or (existing.recipient or "") != (recipient or "").strip()):
                    raise HTTPException(409, "Payment changed. Refresh and check the saved payments.")
                return existing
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
        db.flush()
        VerificationCaseService.log_activity(
            db,
            case_id=case.id,
            user_id=user.id,
            action="payment.recorded",
            metadata={"request_id": request_id, "payment_id": payment.id} if request_id else None,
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

        db.refresh(payment,with_for_update=True)
        before = RecruitmentPaymentService.snapshot(payment)
        previous = Path(payment.receipt_storage_path) if payment.receipt_storage_path else None
        payment.receipt_filename = Path(upload_file.filename or f"receipt{ext}").name[:255]
        payment.receipt_storage_path = str(dest_path)
        payment.receipt_mime_type = safe_mime
        RecruitmentPaymentService.correction(db,payment,before,receipt=True)
        try:
            db.commit()
        except Exception:
            db.rollback()
            dest_path.unlink(missing_ok=True)
            raise
        if previous and previous.parent.resolve() == dest_dir.resolve():
            try:
                previous.unlink(missing_ok=True)
            except OSError:
                pass
        db.refresh(payment)
        return payment
