from typing import Literal, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Response, status
from sqlalchemy.orm import Session

from app.core.database import get_db, get_dofe_db
from app.models.operations import Feedback
from app.schemas.all import ContactFeedbackRequest
from app.services.dofe_open_lot_service import DofeOpenLotService
from app.services.dofe_interview_service import InterviewFilter, INTERVIEW_FILTERS, search_interviews

router = APIRouter(tags=["Public & DOFE References"])


@router.get("/health")
def health_check():
    return {"status": "ok", "service": "Dravya API"}


@router.get("/references")
def search_references(
    response: Response,
    lot_no: Optional[str] = None,
    country: Optional[str] = None,
    company: Optional[str] = None,
    skill: Optional[str] = None,
    currency: Optional[str] = None,
    agency: Optional[str] = None,
    page: int = Query(1, ge=1),
    page_size: int = Query(12, ge=1, le=50),
    quick_filter: Literal[
        "all",
        "valid",
        "latest",
        "added_today",
        "closing_today",
        "closing_tomorrow",
        "closing_soon",
    ] | InterviewFilter = "valid",
    dofe_db: Session = Depends(get_dofe_db),
):
    response.headers["Cache-Control"] = "no-store"
    result = DofeOpenLotService.search_lots(
        db=dofe_db,
        lot_no=lot_no,
        country=country,
        company=company,
        skill=skill,
        currency=currency,
        agency=agency,
        page=page,
        page_size=page_size,
        quick_filter=quick_filter,
    )
    if not result.get("db_available"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="DOFE schedules are temporarily unavailable." if quick_filter in INTERVIEW_FILTERS
            else "Verified DOFE deadline information is temporarily unavailable.",
        )
    return result


@router.get("/references/options")
def get_reference_search_options(
    response: Response, dofe_db: Session = Depends(get_dofe_db),
    quick_filter: Literal["valid"] | InterviewFilter = "valid",
):
    response.headers["Cache-Control"] = "no-store"
    if quick_filter in INTERVIEW_FILTERS:
        result = search_interviews(dofe_db, options=True, quick_filter=quick_filter)
    else:
        result = DofeOpenLotService.get_search_options(dofe_db)
    if not result.get("db_available"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Verified DOFE search options are temporarily unavailable.",
        )
    return result


@router.get("/references/{lot_no}")
def get_reference_detail(
    lot_no: str, response: Response, dofe_db: Session = Depends(get_dofe_db)
):
    response.headers["Cache-Control"] = "no-store"
    detail = DofeOpenLotService.get_lot_detail(dofe_db, lot_no)
    if not detail.get("db_available"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=detail.get("notice") or "DOFE database unavailable.",
        )
    if not detail.get("found"):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=detail.get("notice") or "DOFE reference lot not found.",
        )
    return detail


@router.post("/contact", status_code=status.HTTP_201_CREATED)
def submit_contact_feedback(payload: ContactFeedbackRequest, db: Session = Depends(get_db)):
    fb = Feedback(
        name=payload.name.strip(),
        email=payload.email.strip().lower(),
        category=payload.category.strip(),
        subject=payload.subject.strip(),
        message=payload.message.strip(),
        status="new",
    )
    db.add(fb)
    db.commit()
    db.refresh(fb)
    return {"id": fb.id, "message": "Thank you. Your message has been received."}
