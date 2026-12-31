from datetime import datetime, timezone
import re
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.case import VerificationCase
from app.models.comparison import Comparison, Finding
from app.models.document import Document, ExtractedCondition
from app.services.amounts import amount_terms, currency_code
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
    "salary_frequency": "salary_frequency",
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
                "review_status": offer_cond.review_status if offer_cond else None,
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
                "review_status": contract_cond.review_status if contract_cond else None,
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
                **{k: case.selected_reference_snapshot.get(k) for k in
                   ("ad_id", "master_lot_id", "skill_id", "agency_id", "company_name", "skill_name", "recruitment_agency")},
                "source_url": case.selected_reference_snapshot.get("source_url"),
                "retrieved_at": case.selected_reference_snapshot.get("retrieved_at"),
            }
            if case.selected_reference_snapshot
            else None
        ),
    }


def _evaluate_field(field_name, offer_val, contract_val, offer_currency, contract_currency,
                    offer_freq, contract_freq, reference_val, reference=None):
    title = field_name.replace("_", " ").title()
    linked = bool(reference) or reference_val is not None
    ref = reference or {}
    values = {"Offer": offer_val, "Contract": contract_val, "DOFE": reference_val}
    currencies = {"Offer": offer_currency, "Contract": contract_currency, "DOFE": ref.get("currency")}
    periods = {"Offer": offer_freq, "Contract": contract_freq, "DOFE": ref.get("salary_frequency")}
    details = {"pairs": {}}
    messages = []

    def compare(left, right):
        a, b = values[left], values[right]
        pair = f"{left} / {right}"
        if a is None or b is None:
            return "unavailable"
        if field_name in ("salary", "recruitment_charges"):
            def parse(name):
                if field_name == "salary":
                    return amount_terms(values[name], currencies[name], periods[name], salary=True)
                return amount_terms(values[name])
            x, y = parse(left), parse(right)
            if not x or not y or x[1:] != y[1:]:
                messages.append(f"{pair}: unclear amount, currency or period. Confirm units before comparing.")
                return "needs_review"
            diff = x[0] - y[0]
            if left == "Offer" and right == "Contract":
                details.update(difference=float(abs(diff)), signed_difference=float(diff),
                               currency=x[1], frequency=x[2])
            if not diff:
                return "match"
            direction = "lower" if diff > 0 else "higher"
            period = " " + x[2] if x[2] else ""
            messages.append(f"{right} is {x[1]} {abs(diff):f}{period} {direction} than {left}.")
            if right == "Contract":
                details["direction"] = direction + " in contract"
        else:
            normalize = currency_code if field_name == "currency" else _normalize_text
            if normalize(a) == normalize(b):
                return "match"
            messages.append(f"{pair}: different values.")
        return "difference"

    pairs = details["pairs"]
    pairs["Offer / Contract"] = compare("Offer", "Contract")
    if linked:
        for name in ("Offer", "Contract"):
            pairs[name + " / DOFE"] = compare(name, "DOFE")
        if reference_val is None:
            messages.append("DOFE evidence unavailable for this term.")
    if offer_val is None or contract_val is None:
        missing = "both" if offer_val is contract_val else "offer" if offer_val is None else "contract"
        outcome = "missing_from_" + missing
        messages.insert(0, "Term missing from " + ("both documents." if missing == "both" else missing + "."))
        if field_name == "accommodation":
            messages.append("A missing clause does not establish that housing is denied. Ask for written confirmation.")
    elif "difference" in pairs.values():
        outcome = "difference"
    elif "needs_review" in pairs.values():
        outcome = "needs_review"
    else:
        outcome = "match"
    details["reason"] = " ".join(messages)
    if outcome == "match":
        return outcome, details, None
    kind = ("salary_difference" if field_name == "salary" else "condition_difference") if outcome == "difference" else outcome
    quoted = " ".join(f"{key}: {value}." for key, value in values.items() if value is not None)
    return outcome, details, (kind, title + " · " + outcome.replace("_", " ").title(), quoted + " " + details["reason"])


class ComparisonService:
    @staticmethod
    def mark_outdated(db: Session, case_id: int) -> None:
        db.query(Comparison).filter(Comparison.case_id == case_id).update({"is_outdated": True})
        db.flush()

    @classmethod
    def recalculate_case_comparisons(cls, db: Session, case: VerificationCase) -> list[Comparison]:
        # Serialise concurrent OCR jobs and reference changes before replacing rows.
        db.flush()
        db.query(VerificationCase).filter_by(id=case.id).with_for_update().one()
        db.expire(case, ["findings", "comparisons", "selected_reference_snapshot", "selected_reference_job_key", "dofe_lot_no"])
        # Pick the latest offer_letter and latest contract for this case
        docs = (
            db.query(Document)
            .filter(Document.case_id == case.id)
            .order_by(Document.created_at.desc(), Document.id.desc())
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

        history = {x.compared_field: (x.calculation_details or {}).get("prior_review")
                   for x in case.comparisons}
        # Preserve prior finding review notes/statuses by compared_field if recalculating
        for old_f in case.findings:
            if old_f.comparison:
                old = old_f.comparison
                previous = (old_f.evidence_json or {}).get("dofe_reference") or {}
                history[old.compared_field] = dict(status=old_f.review_status, notes=old_f.user_notes,
                    reviewed_at=old_f.reviewed_at.isoformat() if old_f.reviewed_at else None,
                    values=[old.offer_value, old.contract_value, old.reference_value, previous.get("job_key")])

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
            ref_val = str(ref_snapshot.get(dofe_key)).strip() if dofe_key and ref_snapshot.get(dofe_key) is not None else None

            outcome, details, finding_tuple = _evaluate_field(
                field_name=field_name,
                offer_val=offer_val,
                contract_val=contract_val,
                offer_currency=offer_currency,
                contract_currency=contract_currency,
                offer_freq=offer_freq,
                contract_freq=contract_freq,
                reference_val=ref_val or None, reference=ref_snapshot,
            )
            evidence = _build_evidence_payload(field_name, offer_cond, offer_doc, contract_cond, contract_doc, case)
            details["evidence"] = evidence
            previous = history.get(field_name)
            prev_status, prev_note = "pending", None
            if previous:
                details["prior_review"] = previous
                prev_note = previous["notes"]
                if previous["values"] == [offer_val, contract_val, ref_val, case.selected_reference_job_key]:
                    prev_status = previous["status"]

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
                db.add(
                    Finding(
                        comparison_id=comp.id,
                        case_id=case.id,
                        finding_type=ftype,
                        title=title,
                        description=desc,
                        evidence_json=evidence,
                        review_status=prev_status,
                        reviewed_at=(datetime.fromisoformat(previous["reviewed_at"])
                                     if prev_status != "pending" and previous.get("reviewed_at") else None),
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
