from datetime import datetime, timezone
import re
from typing import Any, Optional

from sqlalchemy.orm import Session

from app.models.case import CaseActivity, VerificationCase
from app.models.comparison import Comparison, Finding
from app.models.document import Document, ExtractedCondition
from app.services.amounts import PERIODS, amount_terms, currency_code
from app.services.lot_detection import active_documents, sync_lookup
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
    "recruitment_agency": "recruitment_agency",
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


def equivalent(field, a, b):
    def normalized(value):
        token = _normalize_text(str(value)).rstrip(".")
        if field == "destination_country" and token.replace(".", "") in ("uae", "united arab emirates"):
            return "uae"
        if field == "recruitment_agency":
            return re.sub(r"[\s.,·_()\-]+", "", token)
        if field == "currency":
            return currency_code(token)
        if field == "contract_duration":
            match = re.fullmatch(r"(\d+)\s*(years?|months?)", token)
            if match:
                return int(match[1]) * (12 if match[2].startswith("year") else 1)
        if field == "working_hours":
            match = re.fullmatch(r"(\d+)\s*(?:hours?|hrs?)\s*(daily|per day|/day)", token)
            if match:
                return int(match[1])
        if field == "salary_frequency":
            for period, pattern in PERIODS.items():
                if re.fullmatch(pattern, token):
                    return period
        return token
    return normalized(a) == normalized(b)


def salary_kind(cond):
    label = (cond.source_location or "").casefold() if cond else ""
    match = re.search(r"\b(basic|total|gross)\s+(?:salary|pay)", label)
    return match[1] if match else ""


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
                    offer_freq, contract_freq, reference_val, reference=None, *, sources=None, uncertain=None, kinds=None):
    legacy = sources is None
    sources = ("Offer", "Contract") if legacy else sources
    kinds, uncertain = kinds or {}, uncertain or set()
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
        if right == "DOFE" and b is None:
            return "unavailable"
        if left in uncertain or right in uncertain:
            messages.append(f"{pair}: check extraction against the original.")
            return "needs_review"
        if a is None or b is None:
            return "unavailable"
        if field_name in ("salary", "recruitment_charges"):
            def parse(name):
                if field_name == "salary":
                    return amount_terms(values[name], currencies[name], periods[name], salary=True)
                return amount_terms(values[name])
            x, y = parse(left), parse(right)
            if field_name == "salary" and kinds.get(left) and kinds.get(right) and kinds[left] != kinds[right]:
                messages.append(f"{pair}: different salary types. Confirm basic and total pay.")
                return "needs_review"
            if not x or not y or x[1:] != y[1:]:
                messages.append(f"{pair}: unclear amount, currency or period. Confirm units before comparing.")
                return "needs_review"
            diff = x[0] - y[0]
            details.setdefault("amounts", {})[pair] = dict(difference=str(abs(diff)), currency=x[1],
                frequency=x[2], higher=left if diff > 0 else right if diff < 0 else None)
            if len(sources) == 1 or right == "Contract":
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
            if equivalent(field_name, a, b):
                return "match"
            if field_name == "recruitment_agency":
                from difflib import SequenceMatcher
                if SequenceMatcher(None, _normalize_text(a), _normalize_text(b)).ratio() >= .8:
                    messages.append(f"{pair}: similar agency names. Check the original names and licences.")
                    return "needs_review"
            messages.append(f"{pair}: different values.")
        return "difference"

    pairs = details["pairs"]
    docs = [name for name in ("Offer", "Contract") if name in sources]
    names = docs + (["DOFE"] if linked else [])
    if len(names) < 2:
        return "pending", details, None
    for index, left in enumerate(names):
        for right in names[index+1:]:
            pairs[left + " / " + right] = compare(left, right)
    missing = [name for name in docs if values[name] is None]
    if linked and reference_val is None:
        messages.append("DOFE evidence unavailable for this term.")
    if "difference" in pairs.values():
        outcome = "difference"
    elif "needs_review" in pairs.values():
        outcome = "needs_review"
    elif len(docs) == 1 and reference_val is None:
        return "reference_unavailable", dict(details, reason=" ".join(messages)), None
    elif missing and all(values[name] is None for name in names):
        if not legacy:
            return "insufficient_information", dict(details, reason="No comparable evidence."), None
        outcome = "missing_from_both"
    elif missing:
        outcome = "missing_from_" + ("both" if len(missing) == 2 else missing[0].lower())
    else:
        outcome = "match"
    missing = [name for name in missing if name not in uncertain]
    if missing:
        messages.insert(0, "Term not found in " + " and ".join(missing) + ".")
        if field_name == "accommodation":
            messages.append("A missing clause does not establish that housing is denied. Ask for written confirmation.")
    details["reason"] = " ".join(messages)
    if outcome == "match":
        return outcome, details, None
    kind = ("salary_difference" if field_name == "salary" else "condition_difference") if outcome == "difference" else outcome
    quoted = " ".join(f"{key}: {value}." for key, value in values.items() if value is not None)
    return outcome, details, (kind, title + " · " + outcome.replace("_", " ").title(), quoted + " " + details["reason"])


def source_state(case):
    docs = active_documents(case)
    available = [name for name, kind in (("Offer", "offer_letter"), ("Contract", "contract")) if kind in docs]
    if case.selected_reference_snapshot:
        available.append("DOFE")
    status = "compare"
    if not docs:
        status = "supporting" if case.documents else "empty"
    elif any(d.processing_status in ("processing", "queued", "uploaded") for d in docs.values()):
        status = "processing"
    elif any(d.extraction_status == "failed" or not (d.extracted_text or "").strip() for d in docs.values()):
        status = "review"
    elif len(available) == 1:
        status = "offer_only" if "Offer" in available else "contract_only"
    return {"sources": available, "mode": status}


def obsolete(case):
    # Never serve pre-fix findings that assumed a document existed. No writes on GET.
    return any((x.calculation_details or {}).get("version") != 2 for x in case.comparisons) and len(active_documents(case)) < 2


def comparison_rows(case, snapshot=None):
    docs = active_documents(case)
    if not docs or source_state(case)["mode"] == "processing":
        return []
    offer, contract = docs.get("offer_letter"), docs.get("contract")
    fields = {name: {c.field_name: c for c in d.extracted_conditions}
              for name, d in (("Offer", offer), ("Contract", contract)) if d}
    ref = (case.selected_reference_snapshot if snapshot is None else snapshot) or {}

    def value(source, key):
        return _effective_condition_value(fields.get(source, {}).get(key))

    result = []
    keys = list(COMPARISON_FIELDS)
    if any(value(name, "recruitment_agency") for name in fields) or ref.get("recruitment_agency") or ref.get("agency"):
        keys.append("recruitment_agency")
    for field in keys:
        a, b = value("Offer", field), value("Contract", field)
        raw = ref.get(DOFE_FIELD_MAP.get(field))
        if field == "recruitment_agency" and not raw:
            raw = ref.get("agency")
        r = (str(raw).strip() or None) if raw is not None else None
        uncertain = set()
        for name, d in (("Offer", offer), ("Contract", contract)):
            if not d:
                continue
            cond = fields[name].get(field)
            reviewed = cond and cond.review_status in ("edited", "confirmed")
            if field in ("salary", "recruitment_agency") and cond and cond.user_reviewed_value is not None and (
                    cond.user_reviewed_value.strip().casefold() in {"", "unknown", "unreadable", "unclear", "अज्ञात", "अस्पष्ट"}):
                uncertain.add(name)
            if not reviewed and (d.extraction_status == "failed" or not d.extracted_text or
                    (cond and cond.confidence is not None and cond.confidence < 0.6) or
                    (not value(name, field) and ("tesseract" in (d.ocr_engine or "") or d.extraction_error))):
                uncertain.add(name)
        kinds = {k: salary_kind(v.get("salary")) for k, v in fields.items()}
        kinds["DOFE"] = (ref.get("salary_type") or "").lower()
        outcome, details, finding = _evaluate_field(
            field, a, b, value("Offer", "currency"), value("Contract", "currency"),
            value("Offer", "salary_frequency"), value("Contract", "salary_frequency"),
            r, ref, sources=fields, uncertain=uncertain, kinds=kinds)
        evidence = _build_evidence_payload(field, fields.get("Offer", {}).get(field), offer,
                                           fields.get("Contract", {}).get(field), contract, case)
        details.update(version=2, evidence=evidence)
        if field == "salary":
            details["salary_types"] = kinds
        result.append(dict(compared_field=field, offer_value=a, contract_value=b, reference_value=r,
                           outcome=outcome, calculation_details=details, finding=finding))
    return result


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
        db.expire(case, ["documents"])
        sync_lookup(db, case)
        rows = comparison_rows(case)
        history = {x.compared_field: (x.calculation_details or {}).get("prior_review")
                   for x in case.comparisons}
        if not history:
            saved = db.query(CaseActivity).filter_by(case_id=case.id, action="case.review_history").order_by(CaseActivity.id.desc()).first()
            if saved:
                history = saved.metadata_json or {}
        # Preserve prior finding review notes/statuses by compared_field if recalculating
        for old_f in case.findings:
            if old_f.comparison:
                old = old_f.comparison
                previous = (old_f.evidence_json or {}).get("dofe_reference") or {}
                history[old.compared_field] = dict(status=old_f.review_status, notes=old_f.user_notes,
                    evidence=old_f.evidence_json, outcome=old.outcome,
                    reviewed_at=old_f.reviewed_at.isoformat() if old_f.reviewed_at else None,
                    values=[old.offer_value, old.contract_value, old.reference_value, previous.get("job_key")])

        if not rows and case.comparisons and any(x and x.get("notes") for x in history.values()):
            VerificationCaseService.log_activity(db, case.id, "case.review_history", "Saved previous review notes.",
                                                 case.user_id, metadata=history)
        db.query(Finding).filter(Finding.case_id == case.id).delete()
        db.query(Comparison).filter(Comparison.case_id == case.id).delete()
        db.flush()

        new_comparisons: list[Comparison] = []
        for row in rows:
            field_name = row["compared_field"]
            offer_val, contract_val, ref_val = row["offer_value"], row["contract_value"], row["reference_value"]
            details, outcome, finding_tuple = row["calculation_details"], row["outcome"], row["finding"]
            evidence = details["evidence"]
            previous = history.get(field_name)
            prev_status, prev_note = "pending", None
            if previous:
                details["prior_review"] = previous
                prev_note = previous["notes"]
                if (previous.get("evidence") == evidence and previous.get("outcome") == outcome
                        and previous["values"] == [offer_val, contract_val, ref_val, case.selected_reference_job_key]):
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
