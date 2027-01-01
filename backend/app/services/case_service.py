from datetime import datetime, timezone
from typing import Optional
from fastapi import HTTPException, status
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.models.case import CaseActivity, VerificationCase
from app.models.comparison import Comparison, Finding
from app.models.document import Document
from app.services.lot_detection import active_documents, state as lot_state
from app.models.operations import VerificationChecklistItem
from app.models.user import User
from app.services.case_reference import lookup_roles
from app.services.dofe_open_lot_service import DofeOpenLotService, normalize_lot_number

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

    @staticmethod
    def _current_reference(dofe_db: Session, lot_no: str, job_key: Optional[str] = None,
                           position: Optional[str] = None) -> Optional[dict]:
        detail = DofeOpenLotService.get_lot_detail(dofe_db, lot_no)
        if not detail.get("db_available"):
            raise HTTPException(503, "DOFE verification is temporarily unavailable.")
        for job in detail.get("jobs", []):
            if job.get("deadline_status") != "valid" or job.get("is_officially_closed"):
                continue
            if job_key and job.get("job_key") != job_key:
                continue
            if not job_key and position and position.strip().casefold() != job["skill_name"].strip().casefold():
                continue
            if not job_key:
                return None  # Manually entered lot only, no role selection.
            return {**job, "retrieved_at": detail.get("retrieved_at"), "freshness": detail.get("freshness")}
        raise HTTPException(409, "This DOFE lot or role no longer has a confirmed remaining application deadline.")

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
        *,
        dofe_db: Session,
        job_key: Optional[str] = None,
    ) -> VerificationCase:
        lot = normalize_lot_number(dofe_lot_no or "")
        snapshot = cls._current_reference(dofe_db, lot, job_key, job_position) if job_key else None
        case = VerificationCase(
            selected_reference_snapshot=snapshot,
            selected_reference_job_key=job_key,
            user_id=user.id,
            title=title.strip(),
            destination_country=destination_country.strip() if destination_country else None,
            job_position=job_position.strip() if job_position else None,
            employer_name=employer_name.strip() if employer_name else None,
            recruitment_agency=recruitment_agency.strip() if recruitment_agency else None,
            dofe_lot_no=lot or None,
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
        if snapshot:
            cls.log_activity(
                db, case.id, "case.dofe_linked",
                f"Linked DOFE lot {lot} ({snapshot['skill_name']}).", user_id=user.id,
            )
        db.commit()
        db.refresh(case)
        return case

    @classmethod
    def update_case(cls, db: Session, case: VerificationCase, user: User, updates: dict, dofe_db: Session) -> VerificationCase:
        if updates.get("dofe_lot_no") is not None:
            lot = normalize_lot_number(updates["dofe_lot_no"])
            if lot != (case.dofe_lot_no or ""):
                if case.selected_reference_snapshot:
                    raise HTTPException(409, "Select a new DOFE role to change the linked lot.")
                updates["dofe_lot_no"] = lot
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
    ) -> VerificationCase:
        lot_no = normalize_lot_number(lot_no)
        # The upload may have changed since the preview was shown.
        current = lot_state(case)
        if current["status"] not in ("clear", "none") or any(
            source["number"] and source["number"] != lot_no for source in current["sources"]
        ):
            raise HTTPException(409, "Resolve the document lot numbers before confirming this role.")
        if job_key.startswith("history-"):
            result = lookup_roles(dofe_db, lot_no)
            if result["status"] == "unavailable":
                raise HTTPException(503, "Historical evidence is temporarily unavailable.")
            selected_job = next((j for j in result["jobs"] if j["job_key"] == job_key), None)
            if not selected_job:
                raise HTTPException(409, "Role evidence changed or conflicts. Search and confirm again.")
        else:
            selected_job = cls._current_reference(dofe_db, lot_no, job_key)
        previous = case.selected_reference_snapshot
        case.dofe_lot_no = lot_no
        case.selected_reference_job_key = job_key
        case.selected_reference_snapshot = selected_job
        cls.log_activity(
            db,
            case_id=case.id,
            user_id=user.id,
            action="case.dofe_linked",
            metadata={"previous": previous, "selected": selected_job},
            description=f"Linked DOFE lot {lot_no} ({selected_job.get('skill_name', 'selected position')}).",
        )
        db.flush()  # Commit the selection together with the comparisons.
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
            if not doc_types.intersection({"offer_letter", "contract"}):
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

            pending_reviews = any(
                field.review_status == "pending" and field.field_name not in ("lot_occurrence", "dofe_lot")
                for doc in active_documents(c).values()
                for field in doc.extracted_conditions
            )
            if pending_reviews:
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
            from app.services.comparison_service import obsolete
            if pending_findings > 0 and not obsolete(c):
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
