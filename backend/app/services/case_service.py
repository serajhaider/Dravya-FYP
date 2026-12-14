from datetime import datetime, timezone
from typing import Optional
from fastapi import HTTPException, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.models.case import CaseActivity, VerificationCase
from app.models.comparison import Comparison, Finding
from app.models.document import Document, ExtractedCondition
from app.models.operations import VerificationChecklistItem
from app.models.user import User
from app.services.dofe_reference_service import DofeReferenceService

DEFAULT_CHECKLIST_KEYS = [
    "job_position_checked",
    "salary_checked",
    "working_hours_reviewed",
    "overtime_terms_reviewed",
    "accommodation_reviewed",
    "food_information_reviewed",
    "contract_duration_checked",
    "recruitment_payments_recorded",
    "dofe_reference_reviewed",
    "outstanding_discrepancies_reviewed",
]


class VerificationCaseService:
    @staticmethod
    def get_owned_case(db: Session, case_id: int, user: User, allow_admin: bool = False) -> VerificationCase:
        case = db.get(VerificationCase, case_id)
        if not case:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verification case not found.")
        if case.user_id != user.id and not (allow_admin and user.role == "admin"):
            # Return 404/403 consistently without leaking existence of other users' cases
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Verification case not found.")
        return case

    @staticmethod
    def log_activity(
        db: Session,
        case_id: int,
        action: str,
        description: str,
        user_id: Optional[int] = None,
        metadata: Optional[dict] = None,
    ) -> None:
        db.add(
            CaseActivity(
                case_id=case_id,
                user_id=user_id,
                action=action,
                description=description,
                metadata_json=metadata,
            )
        )

    @classmethod
    def create_case(
        cls,
        db: Session,
        user: User,
        title: str,
        destination_country: Optional[str] = None,
        job_position: Optional[str] = None,
        employer_name: Optional[str] = None,
        recruitment_agency: Optional[str] = None,
        dofe_lot_no: Optional[str] = None,
        notes: Optional[str] = None,
    ) -> VerificationCase:
        case = VerificationCase(
            user_id=user.id,
            title=title.strip(),
            destination_country=destination_country.strip() if destination_country else None,
            job_position=job_position.strip() if job_position else None,
            employer_name=employer_name.strip() if employer_name else None,
            recruitment_agency=recruitment_agency.strip() if recruitment_agency else None,
            dofe_lot_no=dofe_lot_no.strip() if dofe_lot_no else None,
            status="draft",
            notes=notes.strip() if notes else None,
        )
        db.add(case)
        db.flush()

        for key in DEFAULT_CHECKLIST_KEYS:
            db.add(VerificationChecklistItem(case_id=case.id, checklist_key=key, is_checked=False))

        cls.log_activity(
            db,
            case_id=case.id,
            user_id=user.id,
            action="case.created",
            description=f"Verification case '{case.title}' created.",
        )
        db.commit()
        db.refresh(case)
        return case

    @classmethod
    def update_case(cls, db: Session, case: VerificationCase, user: User, updates: dict) -> VerificationCase:
        for field in [
            "title",
            "destination_country",
            "job_position",
            "employer_name",
            "recruitment_agency",
            "dofe_lot_no",
            "notes",
            "status",
        ]:
            if field in updates and updates[field] is not None:
                val = updates[field]
                setattr(case, field, val.strip() if isinstance(val, str) else val)

        cls.log_activity(
            db,
            case_id=case.id,
            user_id=user.id,
            action="case.updated",
            description="Case details updated.",
        )
        db.commit()
        db.refresh(case)
        return case

    @classmethod
    def link_dofe_reference(
        cls,
        db: Session,
        dofe_db: Session,
        case: VerificationCase,
        user: User,
        lot_no: str,
        job_key: str,
        custom_snapshot: Optional[dict] = None,
    ) -> VerificationCase:
        selected_job = custom_snapshot
        if selected_job is None:
            detail = DofeReferenceService.get_lot_detail(dofe_db, lot_no)
            if not detail.get("found"):
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=detail.get("notice") or f"DOFE lot {lot_no} not found.",
                )
            matching = [j for j in detail.get("jobs", []) if j.get("job_key") == job_key]
            if not matching:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Selected job position was not found inside this DOFE lot.",
                )
            selected_job = {
                **matching[0],
                "company_name": matching[0].get("company_name") or detail.get("company_name"),
                "country_name": matching[0].get("country_name") or detail.get("country_name"),
                "recruitment_agency": matching[0].get("recruitment_agency") or detail.get("recruitment_agency"),
                "source_url": detail.get("source_url"),
                "retrieved_at": detail.get("retrieved_at"),
                "freshness": detail.get("freshness"),
            }

        case.dofe_lot_no = str(lot_no).strip()
        case.selected_reference_job_key = job_key
        case.selected_reference_snapshot = selected_job
        cls.log_activity(
            db,
            case_id=case.id,
            user_id=user.id,
            action="case.dofe_linked",
            description=f"Linked DOFE lot {lot_no} ({selected_job.get('skill_name', 'selected position')}).",
        )
        db.commit()
        db.refresh(case)
        return case

    @staticmethod
    def get_dashboard_summary(db: Session, user: User) -> dict:
        cases = (
            db.query(VerificationCase)
            .filter(VerificationCase.user_id == user.id)
            .order_by(desc(VerificationCase.updated_at))
            .all()
        )
        total_cases = len(cases)
        active_cases = sum(1 for c in cases if c.status in ("draft", "in_review"))
        review_required_cases = sum(1 for c in cases if c.status == "in_review")
        completed_cases = sum(1 for c in cases if c.status == "completed")
        uploaded_documents = db.query(Document).filter(Document.user_id == user.id).count()

        recommendations = []
        for c in cases:
            if c.status == "archived":
                continue
            doc_types = {d.document_type for d in c.documents}
            if "offer_letter" not in doc_types or "contract" not in doc_types:
                recommendations.append(
                    {
                        "case_id": c.id,
                        "case_title": c.title,
                        "action_key": "upload_missing_documents",
                        "priority": "high",
                        "target_path": f"/cases/{c.id}/documents",
                    }
                )
                continue

            pending_reviews = (
                db.query(ExtractedCondition)
                .join(Document, Document.id == ExtractedCondition.document_id)
                .filter(Document.case_id == c.id, ExtractedCondition.review_status == "pending")
                .count()
            )
            if pending_reviews > 0:
                recommendations.append(
                    {
                        "case_id": c.id,
                        "case_title": c.title,
                        "action_key": "review_extracted_fields",
                        "priority": "high",
                        "target_path": f"/cases/{c.id}/extraction",
                    }
                )

            pending_findings = (
                db.query(Finding)
                .filter(Finding.case_id == c.id, Finding.review_status == "pending")
                .count()
            )
            if pending_findings > 0:
                recommendations.append(
                    {
                        "case_id": c.id,
                        "case_title": c.title,
                        "action_key": "review_comparison_findings",
                        "priority": "medium",
                        "target_path": f"/cases/{c.id}/findings",
                    }
                )

            if not c.selected_reference_snapshot:
                recommendations.append(
                    {
                        "case_id": c.id,
                        "case_title": c.title,
                        "action_key": "check_dofe_reference",
                        "priority": "medium",
                        "target_path": f"/cases/{c.id}/references",
                    }
                )

            unchecked = (
                db.query(VerificationChecklistItem)
                .filter(
                    VerificationChecklistItem.case_id == c.id,
                    VerificationChecklistItem.is_checked.is_(False),
                )
                .count()
            )
            if unchecked > 0:
                recommendations.append(
                    {
                        "case_id": c.id,
                        "case_title": c.title,
                        "action_key": "complete_checklist",
                        "priority": "low",
                        "target_path": f"/cases/{c.id}/checklist",
                    }
                )

        recent_cases = [
            {
                "id": c.id,
                "title": c.title,
                "destination_country": c.destination_country,
                "employer_name": c.employer_name,
                "job_position": c.job_position,
                "status": c.status,
                "updated_at": c.updated_at.isoformat() if c.updated_at else None,
            }
            for c in cases[:6]
        ]

        return {
            "counts": {
                "total_cases": total_cases,
                "active_cases": active_cases,
                "review_required_cases": review_required_cases,
                "completed_cases": completed_cases,
                "uploaded_documents": uploaded_documents,
            },
            "recent_cases": recent_cases,
            "recommended_actions": recommendations[:8],
        }
