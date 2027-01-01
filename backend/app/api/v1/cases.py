from datetime import datetime, timezone
from pathlib import Path
from typing import Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, Form, HTTPException, Response, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.database import get_db, get_dofe_db
from app.core.security import get_current_user
from app.models.case import VerificationCase
from app.models.comparison import Comparison, Finding
from app.models.document import Document, ExtractedCondition
from app.models.operations import VerificationChecklistItem
from app.models.user import User
from app.schemas.all import (
    CaseCreateRequest,
    CaseUpdateRequest,
    ChecklistToggleRequest,
    ConditionReviewRequest,
    FindingReviewRequest,
    LinkDofeReferenceRequest,
    PaymentCreateRequest,
)
from app.services.case_reference import lookup_roles
from app.services.case_service import VerificationCaseService
from app.services.comparison_service import ComparisonService, obsolete, source_state
from app.services.lot_detection import lot_value, suggestion, sync_lookup, record_detection
from app.services.document_extraction_service import DocumentService, run_document_processing_job
from app.services.payment_service import RecruitmentPaymentService
from app.services.report_service import CaseReportService, nepali_finding

router = APIRouter(tags=["Worker Cases"])


@router.get("/dashboard")
def get_dashboard(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return VerificationCaseService.get_dashboard_summary(db, current_user)


@router.get("/cases")
def list_cases(
    status_filter: Optional[str] = None,
    q: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    query = db.query(VerificationCase).filter(VerificationCase.user_id == current_user.id)
    if status_filter:
        query = query.filter(VerificationCase.status == status_filter)
    if q:
        term = f"%{q.strip()}%"
        query = query.filter(
            VerificationCase.title.ilike(term)
            | VerificationCase.destination_country.ilike(term)
            | VerificationCase.job_position.ilike(term)
            | VerificationCase.employer_name.ilike(term)
        )
    cases = query.order_by(desc(VerificationCase.updated_at)).all()
    return [
        {
            "id": c.id,
            "title": c.title,
            "destination_country": c.destination_country,
            "job_position": c.job_position,
            "employer_name": c.employer_name,
            "recruitment_agency": c.recruitment_agency,
            "dofe_lot_no": c.dofe_lot_no,
            "status": c.status,
            "document_count": len(c.documents),
            "finding_count": 0 if obsolete(c) else len(c.findings),
            "created_at": c.created_at.isoformat(),
            "updated_at": c.updated_at.isoformat(),
        }
        for c in cases
    ]


@router.post("/cases", status_code=status.HTTP_201_CREATED)
def create_case(
    payload: CaseCreateRequest,
    dofe_db: Session = Depends(get_dofe_db),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    case = VerificationCaseService.create_case(
        db=db,
        user=current_user,
        title=payload.title,
        destination_country=payload.destination_country,
        job_position=payload.job_position,
        employer_name=payload.employer_name,
        recruitment_agency=payload.recruitment_agency,
        dofe_lot_no=payload.dofe_lot_no,
        dofe_db=dofe_db,
        job_key=payload.job_key,
        notes=payload.notes,
    )
    return {"id": case.id, "title": case.title, "status": case.status}


@router.get("/cases/{case_id}")
def get_case(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    checked = sum(1 for item in c.checklist_items if item.is_checked)
    return {
        "id": c.id,
        "title": c.title,
        "destination_country": c.destination_country,
        "job_position": c.job_position,
        "employer_name": c.employer_name,
        "recruitment_agency": c.recruitment_agency,
        "dofe_lot_no": c.dofe_lot_no,
        "selected_reference_job_key": c.selected_reference_job_key,
        "selected_reference_snapshot": c.selected_reference_snapshot,
        "status": c.status,
        "notes": c.notes,
        "created_at": c.created_at.isoformat(),
        "updated_at": c.updated_at.isoformat(),
        "counts": {
            "documents": len(c.documents),
            "comparisons": 0 if obsolete(c) else sum(x.outcome != "pending" for x in c.comparisons),
            "findings": 0 if obsolete(c) else len(c.findings),
            "payments": len(c.payments),
            "checklist_checked": checked,
            "checklist_total": len(c.checklist_items),
        },
        "comparison_state": {**source_state(c), "requires_recalculation": obsolete(c)},
        "activities": [
            {
                "id": a.id,
                "action": a.action,
                "description": a.description,
                "created_at": a.created_at.isoformat(),
            }
            for a in c.activities[:20]
        ],
    }


@router.patch("/cases/{case_id}")
def update_case(
    case_id: int,
    payload: CaseUpdateRequest,
    dofe_db: Session = Depends(get_dofe_db),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    updated = VerificationCaseService.update_case(db, c, current_user, payload.model_dump(exclude_unset=True), dofe_db)
    return {"id": updated.id, "title": updated.title, "status": updated.status}


@router.post("/cases/{case_id}/archive")
def archive_case(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    c.status = "archived"
    VerificationCaseService.log_activity(db, c.id, "case.archived", "Case archived.", user_id=current_user.id)
    db.commit()
    return {"id": c.id, "status": c.status}


@router.post("/cases/{case_id}/reopen")
def reopen_case(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    c.status = "in_review"
    VerificationCaseService.log_activity(db, c.id, "case.reopened", "Case reopened for review.", user_id=current_user.id)
    db.commit()
    return {"id": c.id, "status": c.status}


@router.get("/cases/{case_id}/lot-review")
def lot_review(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    case = VerificationCaseService.get_owned_case(db, case_id, current_user)
    return suggestion(db, case, fresh=True)


@router.post("/cases/{case_id}/lot-review")
def refresh_lot(case_id: int, skip: bool = False, current_user: User = Depends(get_current_user),
                db: Session = Depends(get_db)):
    case = VerificationCaseService.get_owned_case(db, case_id, current_user)
    db.refresh(case, with_for_update=True)
    sync_lookup(db, case, refresh=True, skip=skip)
    db.commit()
    return suggestion(db, case)


@router.get("/cases/{case_id}/reference/{lot_no}")
def exact_reference(case_id: int, lot_no: str, current_user: User = Depends(get_current_user),
                    db: Session = Depends(get_db), dofe_db: Session = Depends(get_dofe_db)):
    VerificationCaseService.get_owned_case(db, case_id, current_user)
    return lookup_roles(dofe_db, lot_no.strip())


@router.delete("/cases/{case_id}/reference")
def unlink_reference(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    case = VerificationCaseService.get_owned_case(db, case_id, current_user)
    db.refresh(case, with_for_update=True)
    previous = case.selected_reference_snapshot
    case.selected_reference_snapshot = case.selected_reference_job_key = case.dofe_lot_no = None
    VerificationCaseService.log_activity(db, case.id, "case.dofe_unlinked", "Removed DOFE role.", current_user.id, metadata=previous)
    ComparisonService.recalculate_case_comparisons(db, case)
    return {"id": case.id, "selected_reference": None}


@router.post("/cases/{case_id}/reference")
def link_dofe_reference(
    case_id: int,
    payload: LinkDofeReferenceRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
    dofe_db: Session = Depends(get_dofe_db),
):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    db.refresh(c, with_for_update=True)
    if payload.previous_job_key != c.selected_reference_job_key:
        raise HTTPException(409, "The linked role has changed. Refresh the case before confirming.")
    updated = VerificationCaseService.link_dofe_reference(
        db=db,
        dofe_db=dofe_db,
        case=c,
        user=current_user,
        lot_no=payload.lot_no,
        job_key=payload.job_key,
    )
    ComparisonService.recalculate_case_comparisons(db, updated)
    return {"id": updated.id, "dofe_lot_no": updated.dofe_lot_no, "selected_reference": updated.selected_reference_snapshot}


# --- Documents & Extraction ---

@router.get("/cases/{case_id}/documents")
def list_case_documents(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    docs = (
        db.query(Document)
        .filter(Document.case_id == c.id)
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
            "extraction_status": d.extraction_status,
            "ocr_engine": d.ocr_engine,
            "extraction_error": d.extraction_error,
            "page_count": d.page_count,
            "created_at": d.created_at.isoformat(),
        }
        for d in docs
    ]


@router.post("/cases/{case_id}/documents", status_code=status.HTTP_201_CREATED)
async def upload_case_document(
    case_id: int,
    background_tasks: BackgroundTasks,
    document_type: str = Form(...),
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    doc = await DocumentService.save_uploaded_document(db, c, current_user, document_type, file)
    background_tasks.add_task(run_document_processing_job, doc.id)
    return {
        "id": doc.id,
        "document_type": doc.document_type,
        "original_filename": doc.original_filename,
        "processing_status": doc.processing_status,
        "extraction_status": doc.extraction_status,
    }


@router.get("/cases/{case_id}/extraction")
def get_case_extraction(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    docs = db.query(Document).filter(Document.case_id == c.id).order_by(Document.created_at.desc()).all()
    return [
        {
            "document_id": d.id,
            "document_type": d.document_type,
            "original_filename": d.original_filename,
            "processing_status": d.processing_status,
            "ocr_engine": d.ocr_engine,
            "extraction_error": d.extraction_error,
            "extracted_text": d.extracted_text,
            "conditions": [
                {
                    "id": cond.id,
                    "field_name": cond.field_name,
                    "extracted_value": cond.extracted_value,
                    "normalized_value": cond.normalized_value,
                    "confidence": cond.confidence,
                    "source_page": cond.source_page,
                    "source_location": cond.source_location,
                    "user_reviewed_value": cond.user_reviewed_value,
                    "review_status": cond.review_status,
                    "reviewed_at": cond.reviewed_at.isoformat() if cond.reviewed_at else None,
                }
                for cond in d.extracted_conditions if cond.field_name not in ("lot_occurrence", "dofe_lot")
            ],
        }
        for d in docs
    ]


@router.patch("/extraction-conditions/{condition_id}")
def review_extracted_condition(
    condition_id: int,
    payload: ConditionReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    cond = (db.query(ExtractedCondition).join(Document)
            .filter(ExtractedCondition.id == condition_id, Document.user_id == current_user.id).first())
    if not cond:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Extracted condition not found.")
    doc = DocumentService.get_owned_document(db, cond.document_id, current_user)

    # Retain original extracted_value intact; store human correction separately
    if cond.field_name == "lot_occurrence":
        raise HTTPException(404, "Extracted condition not found.")
    if payload.user_reviewed_value is not None:
        value = payload.user_reviewed_value.strip()
        if cond.field_name == "dofe_lot" and value and not lot_value(value):
            raise HTTPException(422, "Check the six digits of the lot number.")
        # Empty string means deliberately cleared. None means never edited.
        cond.user_reviewed_value = value
    elif cond.user_reviewed_value is None:
        cond.user_reviewed_value = cond.extracted_value

    cond.review_status = payload.review_status if payload.review_status in ("confirmed", "edited") else "confirmed"
    cond.reviewed_at = datetime.now(timezone.utc)
    cond.reviewed_by_user_id = current_user.id

    # If all conditions on this document are reviewed, mark document confirmed
    all_reviewed = all(c.review_status in ("confirmed", "edited") for c in doc.extracted_conditions if c.field_name not in ("lot_occurrence", "dofe_lot"))
    if all_reviewed:
        doc.processing_status = "confirmed"

    db.flush()

    case = db.get(VerificationCase, doc.case_id)
    if case:
        ComparisonService.recalculate_case_comparisons(db, case)

    db.refresh(cond)
    return {
        "id": cond.id,
        "field_name": cond.field_name,
        "extracted_value": cond.extracted_value,
        "user_reviewed_value": cond.user_reviewed_value,
        "review_status": cond.review_status,
    }


# --- Comparison & Findings ---

@router.get("/cases/{case_id}/comparison")
def get_case_comparison(
    case_id: int,
    outcome_filter: Optional[str] = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    legacy = obsolete(c)
    all_comps = [] if legacy else db.query(Comparison).filter(Comparison.case_id == c.id).order_by(Comparison.id).all()
    counts = {
        "total": sum(x.outcome != "pending" for x in all_comps),
        "pending": sum(x.outcome == "pending" for x in all_comps),
        "unavailable": sum(x.outcome == "reference_unavailable" for x in all_comps),
        "matches": sum(1 for x in all_comps if x.outcome == "match"),
        "differences": sum(1 for x in all_comps if x.outcome == "difference"),
        "missing": sum(
            1 for x in all_comps if x.outcome in ("missing_from_offer", "missing_from_contract", "missing_from_both")
        ),
        "needs_review": sum(1 for x in all_comps if x.outcome in ("needs_review", "insufficient_information")),
    }

    filtered = all_comps
    if outcome_filter == "matches":
        filtered = [x for x in all_comps if x.outcome == "match"]
    elif outcome_filter == "differences":
        filtered = [x for x in all_comps if x.outcome == "difference"]
    elif outcome_filter == "missing":
        filtered = [
            x for x in all_comps if x.outcome in ("missing_from_offer", "missing_from_contract", "missing_from_both")
        ]
    elif outcome_filter == "needs_review":
        filtered = [x for x in all_comps if x.outcome in ("needs_review", "insufficient_information")]

    elif outcome_filter == "unavailable":
        filtered = [x for x in all_comps if x.outcome == "reference_unavailable"]

    return {
        **source_state(c), "requires_recalculation": legacy,
        "case_id": c.id,
        "dofe_reference": c.selected_reference_snapshot,
        "counts": counts,
        "items": [
            {
                "id": comp.id,
                "compared_field": comp.compared_field,
                "offer_value": comp.offer_value,
                "contract_value": comp.contract_value,
                "reference_value": comp.reference_value,
                "outcome": comp.outcome,
                "calculation_details": comp.calculation_details,
                "is_outdated": comp.is_outdated,
                "updated_at": comp.updated_at.isoformat(),
            }
            for comp in filtered
        ],
    }


@router.post("/cases/{case_id}/comparison/recalculate")
def recalculate_comparison(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    db.refresh(c, with_for_update=True)
    for d in c.documents:
        if d.extraction_status == "completed" and not any(x.field_name == "dofe_lot" for x in d.extracted_conditions):
            # The saved concatenated text loses blank pages and paragraph boundaries.
            pages = [{"page": 1 if d.page_count == 1 else None, "text": d.extracted_text or ""}]
            record_detection(db, d, pages)
            db.flush()
            db.expire(d, ["extracted_conditions"])
    ComparisonService.recalculate_case_comparisons(db, c)
    return {"message": "Comparisons recalculated."}


@router.get("/cases/{case_id}/findings")
def list_findings(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    findings = [] if obsolete(c) else db.query(Finding).filter(Finding.case_id == c.id).order_by(Finding.id.asc()).all()
    return [
        {
            "id": f.id,
            "comparison_id": f.comparison_id,
            "finding_type": f.finding_type,
            "title": f.title,
            "description": f.description, "summary_ne": nepali_finding(f),
            "evidence_json": f.evidence_json,
            "review_status": f.review_status,
            "user_notes": f.user_notes,
            "reviewed_at": f.reviewed_at.isoformat() if f.reviewed_at else None,
            "created_at": f.created_at.isoformat(),
        }
        for f in findings
    ]


@router.get("/cases/{case_id}/findings/{finding_id}")
def get_finding_detail(
    case_id: int,
    finding_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    f = db.get(Finding, finding_id)
    if not f or f.case_id != c.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Finding not found.")
    if obsolete(c):
        raise HTTPException(409, "Recalculate this case before inspecting earlier findings.")
    comp = f.comparison
    return {
        "id": f.id,
        "case_id": c.id,
        "finding_type": f.finding_type,
        "title": f.title,
        "description": f.description, "summary_ne": nepali_finding(f),
        "evidence_json": f.evidence_json,
        "review_status": f.review_status,
        "user_notes": f.user_notes,
        "comparison": (
            {
                "compared_field": comp.compared_field,
                "offer_value": comp.offer_value,
                "contract_value": comp.contract_value,
                "reference_value": comp.reference_value,
                "outcome": comp.outcome,
                "calculation_details": comp.calculation_details,
            }
            if comp
            else None
        ),
    }


@router.patch("/cases/{case_id}/findings/{finding_id}")
def review_finding(
    case_id: int,
    finding_id: int,
    payload: FindingReviewRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    f = db.get(Finding, finding_id)
    if not f or f.case_id != c.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Finding not found.")
    if payload.review_status in ("pending", "reviewed", "dismissed"):
        f.review_status = payload.review_status
        f.reviewed_at = datetime.now(timezone.utc) if payload.review_status != "pending" else None
    if payload.user_notes is not None:
        f.user_notes = payload.user_notes
    db.commit()
    db.refresh(f)
    return {"id": f.id, "review_status": f.review_status, "user_notes": f.user_notes}


# --- Recruitment Payments ---

@router.get("/cases/{case_id}/payments")
def get_case_payments(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    summary = RecruitmentPaymentService.get_summary(db, c)
    return {
        "history": [{**event.metadata_json, "at": event.created_at.isoformat()}
                    for event in c.activities if event.action == "payment.corrected" and event.metadata_json],
        "risks": summary["risks"],
        "count": summary["count"],
        "totals_by_currency": summary["totals_by_currency"],
        "with_receipt": summary["with_receipt"],
        "without_receipt": summary["without_receipt"],
        "reference_charge": (c.selected_reference_snapshot or {}).get("service_charge"),
        "dofe_reference_charge_note": summary["dofe_reference_charge_note"],
        "items": [
            {
                "id": p.id,
                "amount_text": f"{p.amount:.2f}",
                "amount": float(p.amount),
                "currency": p.currency,
                "payment_date": p.payment_date,
                "category": p.category,
                "description": p.description,
                "recipient": p.recipient,
                "receipt_filename": p.receipt_filename,
                "has_receipt": bool(p.receipt_storage_path),
                "created_at": p.created_at.isoformat(),
            }
            for p in summary["items"]
        ],
    }


@router.post("/cases/{case_id}/payments", status_code=status.HTTP_201_CREATED)
def create_case_payment(
    case_id: int,
    payload: PaymentCreateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    p = RecruitmentPaymentService.create_payment(
        db=db,
        case=c,
        user=current_user,
        amount=payload.amount,
        currency=payload.currency,
        payment_date=payload.payment_date,
        category=payload.category,
        description=payload.description,
        request_id=payload.request_id,
        recipient=payload.recipient,
    )
    return {"id": p.id, "amount": float(p.amount), "currency": p.currency}


# --- Checklist ---

@router.get("/cases/{case_id}/checklist")
def get_case_checklist(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    items = (
        db.query(VerificationChecklistItem)
        .filter(VerificationChecklistItem.case_id == c.id)
        .order_by(VerificationChecklistItem.id.asc())
        .all()
    )
    checked = sum(1 for i in items if i.is_checked)
    return {
        "checked": checked,
        "total": len(items),
        "items": [
            {
                "id": i.id,
                "checklist_key": i.checklist_key,
                "is_checked": i.is_checked,
                "reviewed_at": i.reviewed_at.isoformat() if i.reviewed_at else None,
            }
            for i in items
        ],
    }


@router.patch("/cases/{case_id}/checklist/{item_id}")
def toggle_checklist_item(
    case_id: int,
    item_id: int,
    payload: ChecklistToggleRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    item = db.get(VerificationChecklistItem, item_id)
    if not item or item.case_id != c.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Checklist item not found.")
    item.is_checked = payload.is_checked
    item.reviewed_at = datetime.now(timezone.utc) if payload.is_checked else None
    item.reviewed_by_user_id = current_user.id if payload.is_checked else None
    db.commit()
    db.refresh(item)
    return {"id": item.id, "checklist_key": item.checklist_key, "is_checked": item.is_checked}


# --- Case Report ---

@router.get("/cases/{case_id}/report")
def get_case_report(case_id: int, current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    return CaseReportService.build_report_data(db, c)


@router.get("/cases/{case_id}/report/pdf")
def download_case_report_pdf(case_id: int, language: str = "en", current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    c = VerificationCaseService.get_owned_case(db, case_id, current_user)
    pdf_bytes = CaseReportService.generate_pdf_bytes(db, c, language)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Cache-Control": "private, no-store", "Content-Disposition": f'attachment; filename="dravya-case-{c.id}-report.pdf"'},
    )
