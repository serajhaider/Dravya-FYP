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
       s.currency, s.raw_json, s.checked_at, s.ad_id, s.outcome, s.agency, c.evidence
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
    job["job_key"] = "history-" + hashlib.sha256(json.dumps(job, sort_keys=True).encode()).hexdigest()
    return job


def lookup_roles(db, lot):
    if not re.fullmatch(r"[0-9]{1,18}", lot):
        return {"status": "invalid", "jobs": []}
    try:
        rows = db.execute(text(LOOKUP), {"lot": lot}).mappings().all()
    except SQLAlchemyError:
        return {"status": "unavailable", "jobs": []}
    jobs = []
    seen = {}
    for row in rows:
        job = historical_role(row)
        if job:
            key = (job["master_lot_id"], job["skill_id"], job["agency_id"])
            seen.setdefault(key, set()).add(job["job_key"])
            jobs.append(job)
    if any(len(keys) > 1 for keys in seen.values()):
        return {"status": "conflict", "jobs": []}
    state = "ok" if jobs else "unknown"
    if len(jobs) < len(rows):
        state = "partial" if jobs else "conflict"
    return {"status": state, "jobs": list({j["job_key"]: j for j in jobs}.values())}
