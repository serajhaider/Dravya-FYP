"""Exact, historical role evidence. This never changes public vacancy eligibility."""
import hashlib
import json
import re
from datetime import datetime, timezone

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.services.dofe_interview_collector import BASE, identity, norm
from app.services.dofe_open_lot_service import _plain_text

LOOKUP = """
SELECT s.lot_no, s.lot_detail_id, s.company_name, s.country_name, s.skill_name,
       s.currency, s.raw_json, s.last_seen_at, s.checked_at, s.ad_id, s.outcome, s.agency, c.evidence
FROM public.dofe_interview_sources s
LEFT JOIN public.dofe_interview_checks c
  ON (c.lot_no,c.listing_id,c.listing_seen_at,c.checked_at,c.ad_id)
   = (s.lot_no,s.lot_detail_id,s.last_seen_at,s.checked_at,s.ad_id)
WHERE s.lot_no = :lot ORDER BY s.skill_name, s.checked_at DESC
"""


def historical_role(row):
    raw, proof = row["raw_json"], row["evidence"]
    if not isinstance(raw, dict) or not isinstance(proof, dict) or row["outcome"] not in ("matched", "missing", "closed"):
        return None
    expected = tuple(norm(row[k]) for k in ("lot_no", "company_name", "country_name", "skill_name"))
    ids = [row["ad_id"], proof.get("masterLotID"), proof.get("skillID"), proof.get("raID")]
    if (not all(expected) or identity(raw) != expected or identity(proof) != expected
            or not all(re.fullmatch(r"[1-9][0-9]*", str(i)) for i in ids)
            or str(raw.get("lotDetailID")) != str(row["lot_detail_id"])
            or not norm(row["agency"]) or norm(proof.get("raName")) != norm(row["agency"])
            or (raw.get("raName") and norm(raw["raName"]) != norm(row["agency"]))
            or norm(raw.get("currency")) != norm(row["currency"])
            or proof.get("source") != f"{BASE}/Home/Detail/{ids[0]}"
            or proof.get("permission") != f"{BASE}/Home/GetPrePermissionDetail?LotNo={row['lot_no']}"
            or not row["checked_at"] or row["checked_at"] > datetime.now(timezone.utc)):
        return None
    job = {key: _plain_text(str(row[key])) for key in ("lot_no", "company_name", "country_name", "skill_name", "agency")}
    job.update(ad_id=ids[0], master_lot_id=ids[1], skill_id=ids[2], agency_id=ids[3],
               listing_id=row["lot_detail_id"], salary_text=raw.get("salaryStr"), currency=row["currency"],
               recruitment_agency=job["agency"], retrieved_at=row["checked_at"].isoformat(),
               historical=True, source_url=proof["permission"], source_status=row["outcome"])
    # Only explicitly labelled terms from this exact listing revision are eligible.
    for source, target in (("salaryFrequency", "salary_frequency"), ("salaryType", "salary_type"),
                           ("workingHours", "working_hours"), ("contractPeriod", "contract_period"),
                           ("accommodation", "accommodation"), ("food", "food"), ("serviceCharge", "service_charge")):
        value = raw.get(source)
        if isinstance(value, (str, int, float)) and not isinstance(value, bool) and str(value).strip():
            job[target] = str(value).strip()
    job["job_key"] = "history-" + hashlib.sha256(json.dumps(job, sort_keys=True).encode()).hexdigest()
    return job


def _listing(row):
    raw = row.get("raw_json") if isinstance(row.get("raw_json"), dict) else {}
    return dict(source=row.get("origin", "DOFE listing"), checked=bool(row.get("checked_at")), lot_no=row["lot_no"], skill_name=row.get("skill_name") or raw.get("skillName"),
                company_name=row.get("company_name") or raw.get("companyName"),
                country_name=row.get("country_name") or raw.get("countryName"),
                agency=row.get("agency") or raw.get("raName"), salary_text=raw.get("salaryStr"),
                currency=row.get("currency") or raw.get("currency"),
                retrieved_at=str(row.get("last_seen_at") or row.get("checked_at") or ""))


def _extra_listings(db, lot, include_legacy=True):
    # The public view omits ambiguous revisions. These fallbacks are display-only.
    # Use a savepoint because some older installations lack the optional tables.
    if db.get_bind().dialect.name != "postgresql":
        return []
    result = []
    for index, sql in enumerate(("""
        SELECT DISTINCT ON (raw_json->>'skillName', raw_json->>'companyName',
                            raw_json->>'countryName', raw_json->>'salaryStr', raw_json->>'currency')
               lot_no, raw_json, observed_at AS last_seen_at, 'DOFE observation' AS origin
        FROM public.dofe_listing_observations WHERE lot_no=:lot
        ORDER BY raw_json->>'skillName', raw_json->>'companyName', raw_json->>'countryName',
                 raw_json->>'salaryStr', raw_json->>'currency', observed_at DESC
    """, """
        SELECT lot_no, 'DOFE reference' AS origin, skill_name, employer_name AS company_name, country AS country_name,
               recruitment_agency AS agency, currency, source_accessed_at AS last_seen_at,
               jsonb_build_object('salaryStr',salary_text) AS raw_json
        FROM public.dofe_reference_jobs WHERE lot_no=:lot
    """)):
        if index and (not include_legacy or result):
            break
        try:
            with db.begin_nested():
                result.extend(_listing(r) for r in db.execute(text(sql), {"lot": lot}).mappings())
        except SQLAlchemyError:
            continue
    return result


def lookup_roles(db, lot):
    if not re.fullmatch(r"[0-9]{1,18}", lot):
        return {"status": "invalid", "jobs": []}
    try:
        with db.begin_nested():
            rows = db.execute(text(LOOKUP), {"lot": lot}).mappings().all()
    except SQLAlchemyError:
        rows = []
        failed = True
    else:
        failed = False
    jobs, seen, listings = {}, {}, []
    conflict = False
    for row in rows:
        job = historical_role(row)
        if job:
            key = (job["master_lot_id"], job["skill_id"], job["agency_id"])
            seen.setdefault(key, set()).add(job["job_key"])
            jobs[job["job_key"]] = job
        else:
            conflict |= row["outcome"] in ("conflict", "mismatch", "matched", "missing", "closed")
            listings.append(_listing(row))
    if any(len(keys) > 1 for keys in seen.values()):
        return {"status": "conflict", "jobs": []}
    # The public view drops tied roles. Keep unrepresented observations visible.
    known = {(norm(row["skill_name"]), norm(row["company_name"]), norm(row["country_name"]))
             for row in rows}
    for listing in _extra_listings(db, lot, include_legacy=not rows):
        if tuple(norm(listing[k]) for k in ("skill_name", "company_name", "country_name")) not in known:
            listings.append(listing)
    distinct = {}
    for row in listings:
        key = tuple(norm(row[k]) for k in ("skill_name", "company_name", "country_name", "agency", "currency", "salary_text"))
        distinct.setdefault(key, row)
    status = ("partial" if listings else "ok") if jobs else (
        "conflict" if conflict else "incomplete" if listings else "unavailable" if failed else "unknown")
    return {"status": status, "jobs": list(jobs.values()), "listings": list(distinct.values()),
            "unchecked": any(not row["checked"] and row["source"] != "DOFE reference" for row in listings)}
