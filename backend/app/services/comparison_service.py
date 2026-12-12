from datetime import datetime, timezone
import re
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.case import VerificationCase
from app.models.comparison import Comparison, Finding
from app.models.document import Document, ExtractedCondition
from app.services.case_service import VerificationCaseService

COMPARISON_FIELDS = [
    "job_position",
    "employer",
    "destination_country",
    "salary",
    "currency",
    "salary_frequency",
    "working_hours",
    "overtime",
    "accommodation",
    "food",
    "contract_duration",
    "recruitment_charges",
    "other_conditions",
]

DOFE_FIELD_MAP = {
    "job_position": "skill_name",
    "employer": "company_name",
    "destination_country": "country_name",
    "salary": "salary_text",
    "currency": "currency",
    "working_hours": "working_hours",
    "overtime": "overtime",
    "accommodation": "accommodation",
    "food": "food",
    "contract_duration": "contract_period",
    "recruitment_charges": "service_charge",
}


def _effective_condition_value(cond: Optional[ExtractedCondition]) -> Optional[str]:
    if not cond:
        return None
    val = cond.user_reviewed_value if cond.user_reviewed_value is not None else cond.extracted_value
    if val is None:
        return None
    cleaned = str(val).strip()
    return cleaned if cleaned else None


def _parse_numeric_amount(raw: Optional[str]) -> Optional[float]:
    if not raw:
        return None
    cleaned = raw.replace(",", "")
    m = re.search(r"(\d+(?:\.\d+)?)", cleaned)
    if not m:
        return None
    try:
        return float(m.group(1))
    except ValueError:
        return None


def _normalize_text(val: str) -> str:
    return re.sub(r"\s+", " ", val.strip().lower())


def _build_evidence_payload(
    field_name: str,
    offer_cond: Optional[ExtractedCondition],
    offer_doc: Optional[Document],
    contract_cond: Optional[ExtractedCondition],
    contract_doc: Optional[Document],
    case: VerificationCase,
) -> dict[str, Any]:
    return {
        "field_name": field_name,
        "offer_document": (
            {
                "document_id": offer_doc.id,
                "filename": offer_doc.original_filename,
                "source_page": offer_cond.source_page if offer_cond else None,
                "source_location": offer_cond.source_location if offer_cond else None,
                "extracted_value": offer_cond.extracted_value if offer_cond else None,
                "reviewed_value": offer_cond.user_reviewed_value if offer_cond else None,
            }
            if offer_doc
            else None
        ),
        "contract_document": (
            {
                "document_id": contract_doc.id,
                "filename": contract_doc.original_filename,
                "source_page": contract_cond.source_page if contract_cond else None,
                "source_location": contract_cond.source_location if contract_cond else None,
                "extracted_value": contract_cond.extracted_value if contract_cond else None,
                "reviewed_value": contract_cond.user_reviewed_value if contract_cond else None,
            }
            if contract_doc
            else None
        ),
        "dofe_reference": (
            {
                "lot_no": case.dofe_lot_no,
                "job_key": case.selected_reference_job_key,
                "source_url": case.selected_reference_snapshot.get("source_url"),
                "retrieved_at": case.selected_reference_snapshot.get("retrieved_at"),
            }
            if case.selected_reference_snapshot
            else None
        ),
    }


def _evaluate_field(
    field_name: str,
    offer_val: Optional[str],
    contract_val: Optional[str],
    offer_currency: Optional[str],
    contract_currency: Optional[str],
    offer_freq: Optional[str],
    contract_freq: Optional[str],
    reference_val: Optional[str],
) -> tuple[str, dict[str, Any], Optional[tuple[str, str, str]]]:
    """
    Deterministic evaluation returning:
    (outcome, calculation_details, optional (finding_type, title, description))
    """
    if offer_val is None and contract_val is None:
        return (
            "missing_from_both",
            {"reason": "Neither the offer letter nor the employment contract states this condition."},
            (
                "missing_information",
                f"{field_name.replace('_', ' ').title()} Missing From Both Documents",
                "This condition was not found in either your offer letter or your employment contract. Ask for written clarification before signing or paying fees.",
            ),
        )

    if offer_val is None and contract_val is not None:
        return (
            "missing_from_offer",
            {"reason": "Present in contract but missing from offer letter."},
            (
                "missing_from_offer",
                f"{field_name.replace('_', ' ').title()} Missing From Offer Letter",
                f"The contract states '{contract_val}', but this condition was not found in the offer letter.",
            ),
        )

    if offer_val is not None and contract_val is None:
        return (
            "missing_from_contract",
            {"reason": "Present in offer letter but missing from contract."},
            (
                "missing_from_contract",
                f"{field_name.replace('_', ' ').title()} Missing From Contract",
                f"The offer letter states '{offer_val}', but this condition was not found in the employment contract.",
            ),
        )

    assert offer_val is not None and contract_val is not None

    # Special deterministic handling for salary comparison
    if field_name == "salary":
        offer_num = _parse_numeric_amount(offer_val)
        contract_num = _parse_numeric_amount(contract_val)

        cur_mismatch = (
            offer_currency
            and contract_currency
            and _normalize_text(offer_currency) != _normalize_text(contract_currency)
        )
        freq_mismatch = (
            offer_freq
            and contract_freq
            and _normalize_text(offer_freq) != _normalize_text(contract_freq)
        )

        if cur_mismatch or freq_mismatch:
            return (
                "needs_review",
                {
                    "offer_numeric": offer_num,
                    "contract_numeric": contract_num,
                    "offer_currency": offer_currency,
                    "contract_currency": contract_currency,
                    "offer_frequency": offer_freq,
                    "contract_frequency": contract_freq,
                    "reason": "Currencies or payment frequencies differ; do not compare numbers directly without confirmation.",
                },
                (
                    "needs_review",
                    "Salary Requires Currency or Period Review",
                    "Your offer letter and contract list salaries with different currencies or payment periods. Review both original documents to confirm the exact monthly amount.",
                ),
            )

        if offer_num is not None and contract_num is not None:
            diff = round(offer_num - contract_num, 2)
            cur_label = offer_currency or contract_currency or ""
            freq_label = offer_freq or contract_freq or ""
            suffix = f" {cur_label}".rstrip() + (f"/{freq_label}" if freq_label else "")
            if abs(diff) < 0.01:
                if reference_val:
                    ref_num = _parse_numeric_amount(reference_val)
                    if ref_num is not None and abs(contract_num - ref_num) >= 0.01:
                        return (
                            "needs_review",
                            {
                                "offer_numeric": offer_num,
                                "contract_numeric": contract_num,
                                "reference_numeric": ref_num,
                                "currency": cur_label,
                                "note": "Documents agree with each other, but differ from linked DOFE reference.",
                            },
                            (
                                "reference_mismatch",
                                "Salary Matches Between Documents But Differs From DOFE Reference",
                                f"Both documents state {contract_num:g}{suffix}, while the linked DOFE reference lists '{reference_val}'. Verify which figure applies to your exact role.",
                            ),
                        )
                return (
                    "match",
                    {"offer_numeric": offer_num, "contract_numeric": contract_num, "difference": 0},
                    None,
                )

            abs_diff = abs(diff)
            direction = "higher in offer" if diff > 0 else "higher in contract"
            return (
                "difference",
                {
                    "offer_numeric": offer_num,
                    "contract_numeric": contract_num,
                    "difference": abs_diff,
                    "signed_difference": diff,
                    "direction": direction,
                    "currency": cur_label,
                    "frequency": freq_label,
                },
                (
                    "salary_difference",
                    "Salary Difference",
                    f"The documents contain different salary amounts (Offer: {offer_val}, Contract: {contract_val}, Difference: {abs_diff:g}{suffix}). Review the original values and confirm the agreed salary before proceeding.",
                ),
            )

        return (
            "insufficient_information",
            {"reason": "Could not parse numeric salary values from one or both documents."},
            (
                "insufficient_information",
                "Salary Values Need Manual Clarification",
                f"Offer states '{offer_val}' and contract states '{contract_val}', which could not be compared numerically.",
            ),
        )

    # Standard deterministic text comparison
    if _normalize_text(offer_val) == _normalize_text(contract_val):
        return ("match", {"normalized": _normalize_text(offer_val)}, None)

    return (
        "difference",
        {
            "offer_normalized": _normalize_text(offer_val),
            "contract_normalized": _normalize_text(contract_val),
        },
        (
            "condition_difference",
            f"{field_name.replace('_', ' ').title()} Difference",
            f"Your offer letter states '{offer_val}', whereas your contract states '{contract_val}'. Review both original clauses carefully.",
        ),
    )


class ComparisonService:
    @staticmethod
    def mark_outdated(db: Session, case_id: int) -> None:
        db.query(Comparison).filter(Comparison.case_id == case_id).update({"is_outdated": True})
        db.flush()

    @classmethod
    def recalculate_case_comparisons(cls, db: Session, case: VerificationCase) -> list[Comparison]:
        # Pick the latest offer_letter and latest contract for this case
        docs = (
            db.query(Document)
            .filter(Document.case_id == case.id)
            .order_by(Document.created_at.desc())
            .all()
        )
        offer_doc = next((d for d in docs if d.document_type == "offer_letter"), None)
        contract_doc = next((d for d in docs if d.document_type == "contract"), None)

        offer_map: dict[str, ExtractedCondition] = {}
        if offer_doc:
            for c in offer_doc.extracted_conditions:
                offer_map[c.field_name] = c

        contract_map: dict[str, ExtractedCondition] = {}
        if contract_doc:
            for c in contract_doc.extracted_conditions:
                contract_map[c.field_name] = c

        offer_currency = _effective_condition_value(offer_map.get("currency"))
        contract_currency = _effective_condition_value(contract_map.get("currency"))
        offer_freq = _effective_condition_value(offer_map.get("salary_frequency"))
        contract_freq = _effective_condition_value(contract_map.get("salary_frequency"))
        ref_snapshot = case.selected_reference_snapshot or {}

        # Preserve prior finding review notes/statuses by compared_field if recalculating
        prior_notes: dict[str, tuple[str, Optional[str]]] = {}
        for old_f in case.findings:
            if old_f.comparison:
                prior_notes[old_f.comparison.compared_field] = (old_f.review_status, old_f.user_notes)

        db.query(Finding).filter(Finding.case_id == case.id).delete()
        db.query(Comparison).filter(Comparison.case_id == case.id).delete()
        db.flush()

        new_comparisons: list[Comparison] = []
        for field_name in COMPARISON_FIELDS:
            offer_cond = offer_map.get(field_name)
            contract_cond = contract_map.get(field_name)
            offer_val = _effective_condition_value(offer_cond)
            contract_val = _effective_condition_value(contract_cond)

            dofe_key = DOFE_FIELD_MAP.get(field_name)
            ref_val = str(ref_snapshot.get(dofe_key)).strip() if dofe_key and ref_snapshot.get(dofe_key) else None

            outcome, details, finding_tuple = _evaluate_field(
                field_name=field_name,
                offer_val=offer_val,
                contract_val=contract_val,
                offer_currency=offer_currency,
                contract_currency=contract_currency,
                offer_freq=offer_freq,
                contract_freq=contract_freq,
                reference_val=ref_val,
            )

            comp = Comparison(
                case_id=case.id,
                compared_field=field_name,
                offer_value=offer_val,
                contract_value=contract_val,
                reference_value=ref_val,
                outcome=outcome,
                calculation_details=details,
                is_outdated=False,
            )
            db.add(comp)
            db.flush()
            new_comparisons.append(comp)

            if finding_tuple:
                ftype, title, desc = finding_tuple
                prev_status, prev_note = prior_notes.get(field_name, ("pending", None))
                evidence = _build_evidence_payload(
                    field_name, offer_cond, offer_doc, contract_cond, contract_doc, case
                )
                db.add(
                    Finding(
                        comparison_id=comp.id,
                        case_id=case.id,
                        finding_type=ftype,
                        title=title,
                        description=desc,
                        evidence_json=evidence,
                        review_status=prev_status,
                        user_notes=prev_note,
                    )
                )

        VerificationCaseService.log_activity(
            db,
            case_id=case.id,
            user_id=case.user_id,
            action="case.compared",
            description="Recalculated document comparisons and explainable findings.",
        )
        db.commit()
        return new_comparisons
