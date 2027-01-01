"""Private lot identification. A suggestion is never a selected reference."""

import re
from datetime import timezone
from contextlib import closing

from app.db.database import get_dofe_db
from app.models.case import CaseActivity
from app.models.document import ExtractedCondition
from app.services.case_reference import lookup_roles
from app.services.dofe_open_lot_service import normalize_lot_number

# The collected identifiers are six digits. Broader manual historical searches
# are kept separate. Do not accept a bare number or a lot detail identifier.
LABEL = re.compile(
    r"(?<![\w])(?:(?:do\s*fe\s*[-:]?\s*)?lot\s*(?:no\.?|number|id|#)"
    r"|do\s*fe\s+lot(?=\s*[:#-])|लट\s*(?:नम्बर|नंबर|नं\.?))"
    r"(?![A-Za-z])[\s.:：#\-–]*",
    re.I,
)
TOKEN = re.compile(r"[A-Za-z0-9०-९]+(?:[/,.-][A-Za-z0-9०-९]+)*")


def lot_value(value):
    number = normalize_lot_number(value or "")
    return number if re.fullmatch(r"[0-9]{6}", number) else None


def detect(pages, engine):
    hits = []
    for page in pages:
        body = page.get("text") or ""
        for label in LABEL.finditer(body):
            match = TOKEN.match(body, label.end())
            raw = match[0] if match else ""
            # Prose and blank labels are not candidates.
            if not re.search(r"[0-9०-९]", raw) and not re.fullmatch(r"[OIlSBZ]{6}", raw, re.I):
                continue
            end = match.end() if match else label.end()
            # Don't accept a prefix of a spaced-out phone number or longer ID.
            if re.match(r"[ \t]+[0-9०-९]", body[end:]):
                raw += re.match(r"[ \t]+[0-9०-९]+", body[end:])[0]
            hits.append(
                dict(
                    original=raw[:60],
                    normalized=lot_value(raw),
                    page=page.get("page", 1),
                    excerpt=body[label.start() : end + 1].strip()[:160],
                    method=page.get("method") or engine,
                    reliability="labelled" if lot_value(raw) else "uncertain",
                )
            )
    return hits


def record_detection(db, doc, pages):
    if doc.document_type not in ("offer_letter", "contract"):
        return
    hits = detect(pages, doc.ocr_engine)
    numbers = {h["normalized"] for h in hits}
    clear = next(iter(numbers)) if len(numbers) == 1 else None
    first = hits[0] if hits else {}
    db.add(
        ExtractedCondition(
            document_id=doc.id,
            field_name="dofe_lot",
            extracted_value=first.get("original") if clear else None,
            normalized_value=clear,
            source_page=first.get("page"),
            source_location=first.get("excerpt"),
            confidence=None,
        )
    )
    # Per-page evidence stays on the document and is removed with it.
    for hit in hits:
        db.add(
            ExtractedCondition(
                document_id=doc.id,
                field_name="lot_occurrence",
                extracted_value=hit["original"],
                normalized_value=hit["normalized"],
                source_page=hit["page"],
                source_location=f"{hit['method']} | {hit['excerpt']}",
                review_status="metadata",
                confidence=None,
            )
        )


def active_documents(case):
    docs = {}
    for d in sorted(
        case.documents,
        key=lambda d: (
            d.created_at.astimezone(timezone.utc)
            if d.created_at.tzinfo
            else d.created_at.replace(tzinfo=timezone.utc),
            d.id,
        ),
        reverse=True,
    ):
        if d.document_type in ("offer_letter", "contract"):
            docs.setdefault(d.document_type, d)
    return docs


def document_lot(doc):
    items = [c for c in doc.extracted_conditions if c.field_name == "lot_occurrence"]
    field = next((c for c in doc.extracted_conditions if c.field_name == "dofe_lot"), None)
    corrected = field.user_reviewed_value if field else None
    hits = [
        dict(
            original=c.extracted_value,
            normalized=c.normalized_value,
            page=c.source_page,
            excerpt=(c.source_location or "").partition(" | ")[2] or c.source_location,
            method=(c.source_location or "").partition(" | ")[0]
            if " | " in (c.source_location or "")
            else doc.ocr_engine,
            reliability="labelled" if c.normalized_value else "uncertain",
        )
        for c in items
    ]
    numbers = {c.normalized_value for c in items}
    if corrected is not None:
        numbers = {lot_value(corrected)} if corrected else set()
    status = (
        "uncertain" if None in numbers else "multiple" if len(numbers) > 1 else "clear" if numbers else "none"
    )
    return dict(
        document_id=doc.id,
        document_type=doc.document_type,
        condition_id=field.id if field else None,
        hits=hits,
        corrected=corrected,
        status=status,
        number=next(iter(numbers)) if status == "clear" else None,
    )


def state(case):
    docs = active_documents(case)
    sources = [document_lot(d) for d in docs.values()]
    numbers = {s["number"] for s in sources if s["number"]}
    waiting = any(d.processing_status in ("queued", "uploaded", "processing") for d in docs.values())
    status = (
        "processing"
        if waiting
        else "conflict"
        if len(numbers) > 1
        else next(
            (s["status"] for s in sources if s["status"] in ("uncertain", "multiple")),
            "clear" if numbers else "none",
        )
    )
    lot = next(iter(numbers)) if status == "clear" else None
    if status == "none" and case.dofe_lot_no and not any(s["corrected"] is not None for s in sources):
        lot, status = case.dofe_lot_no, "clear"
    key = [lot] + [[s["document_id"], s["number"], s["corrected"]] for s in sources]
    return dict(
        sources=sources,
        status=status,
        lot_no=lot,
        key=key,
        linked=case.selected_reference_snapshot,
        conflict=bool(case.selected_reference_snapshot and numbers - {case.dofe_lot_no}),
    )


def cached(db, case):
    row = (
        db.query(CaseActivity)
        .filter_by(case_id=case.id, action="case.lot_search")
        .order_by(CaseActivity.id.desc())
        .first()
    )
    return row.metadata_json if row else {}


def sync_lookup(db, case, *, refresh=False, skip=False):
    """Called inside the case lock. No network lookups on GET, polling or rendering."""
    info = state(case)
    if not info["lot_no"]:
        return
    prior = cached(db, case)
    if not refresh and not skip and info["key"] == prior.get("key"):
        return
    if skip:
        result = {"status": "skipped", "jobs": []}
    else:
        result = query_current(info["lot_no"])
    if prior == {"key": info["key"], "result": result}:
        return
    db.add(
        CaseActivity(
            case_id=case.id,
            user_id=case.user_id,
            action="case.lot_search",
            description="Stored reference review",
            metadata_json={"key": info["key"], "result": result},
        )
    )


def query_current(lot):
    try:
        with closing(get_dofe_db()) as sessions:
            return lookup_roles(next(sessions), lot)
    except Exception:
        # Keep failed reference lookups independent of private extraction.
        return {"status": "unavailable", "jobs": []}


def suggestion(db, case, *, fresh=False):
    from app.services.comparison_service import comparison_rows, equivalent, _effective_condition_value

    info = state(case)
    prior = cached(db, case)
    key = info.pop("key")
    if not info["lot_no"]:
        return info
    result = prior.get("result") if key == prior.get("key") else None
    if not result or (fresh and result["status"] != "skipped"):
        result = query_current(info["lot_no"])
    docs = active_documents(case)
    evidence = {}
    for doc in docs.values():
        for c in doc.extracted_conditions:
            val = _effective_condition_value(c)
            if val:
                evidence.setdefault(c.field_name, set()).add(val)
    roles = []
    for job in result["jobs"]:
        matches, conflicts = [], []
        for name, attr in (
            ("job_position", "skill_name"),
            ("employer", "company_name"),
            ("destination_country", "country_name"),
            ("recruitment_agency", "agency"),
        ):
            if evidence.get(name) and job.get(attr):
                same = all(equivalent(name, val, job[attr]) for val in evidence[name])
                (matches if same else conflicts).append(name)
        roles.append({**job, "matches": matches, "conflicts": conflicts})
    roles.sort(key=lambda r: (len(r["conflicts"]), "job_position" not in r["matches"], -len(r["matches"])))
    plausible = [r for r in roles if not r["conflicts"]]
    info.update(status=result["status"], jobs=roles, listings=result.get("listings", []), unchecked=result.get("unchecked",False))
    if info["linked"]:
        agency = info["linked"].get("agency") or info["linked"].get("recruitment_agency")
        info["agency_conflict"] = bool(
            agency
            and any(
                not equivalent("recruitment_agency", val, agency)
                for val in evidence.get("recruitment_agency", ())
            )
        )
    if (
        len(plausible) == 1
        and "job_position" in plausible[0]["matches"]
        and not info["conflict"]
        and not info["linked"]
    ):
        job = plausible[0]
        info["suggested"] = job["job_key"]
        info["preview"] = [
            dict(
                field=x["compared_field"],
                outcome=x["outcome"],
                offer=x["offer_value"],
                contract=x["contract_value"],
                reference=x["reference_value"],
                reason=x["calculation_details"]["reason"],
            )
            for x in comparison_rows(case, job)
        ]
    return info
