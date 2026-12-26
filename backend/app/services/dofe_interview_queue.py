"""Staged n8n batch handler. No timer, application startup hook or public route."""
from collections import Counter
from datetime import datetime, timedelta
from decimal import Decimal, InvalidOperation
import json
import re

from psycopg.rows import dict_row
from psycopg.types.json import Jsonb
import requests

from app.services.dofe_interview_collector import NPT, Portal, classify, identity, norm


class QueuePortal(Portal):
    def lookup(self, source, gender):
        # Search terms only narrow discovery. Never use a partial identity as proof.
        query = dict(Offset="1", Limit="100", Country="", SkillType="",
                     SkillName=source["skill_name"].strip(), CompanyName=source["company_name"].strip(),
                     SearchText="", SalaryFrom="0", SalaryTo="0", Gender=gender,
                     SortBy="Deadline", OrderBy="1", RaName="", InterviewVenue="",
                     InterviewDateFrom="", InterviewDateTo="", TodayOnly="false")
        response = self.get("/api/LotSearch/GetLotList", files={
            "postdata": (None, json.dumps(query)), "isSearched": (None, "true")})
        if response.get("success") is not True or not isinstance(response.get("result"), list):
            raise ValueError("Invalid discovery response")
        return response["result"]


def pay(row):
    try:
        amount = Decimal(str(row.get("salaryStr") or row.get("salary")))
        if amount.is_finite() and amount > 0 and norm(row.get("currency")):
            return amount, norm(row["currency"])
    except InvalidOperation:
        pass
    return None


def resolve(portal, source, current, permissions):
    raw = source["raw_json"]
    key = identity(raw)
    if not all(key) or key != tuple(norm(source[k]) for k in ("lot_no", "company_name", "country_name", "skill_name")):
        return "mismatch", None
    candidates = [r for r in current if identity(r) == key]
    if not candidates:
        for gender in ("Male", "Female"):
            candidates = [r for r in portal.lookup(source, gender) if identity(r) == key]
            if candidates:
                break
    if not candidates:
        return "not_found", None
    tied = source["copies"] > 1
    if tied:
        if not pay(raw) or source["same_pay"] > 1:
            return "ambiguous", None
        candidates = [r for r in candidates if pay(r) == pay(raw)]
    if len(candidates) != 1:
        return "ambiguous", None
    listing = candidates[0]
    ident = str(listing.get("lotDetailID"))
    if not re.fullmatch(r"[1-9]\d*", ident):
        return "mismatch", None
    ad = portal.get("/api/LotSearch/GetLotDetailByID/" + ident)
    lot = source["lot_no"]
    if lot not in permissions:
        permissions[lot] = portal.get("/Home/GetPrePermissionDetail", params={"LotNo": lot})
    refs = permissions[lot]
    if tied:
        if not isinstance(refs, list) or ad.get("success") is not True:
            raise ValueError("Incomplete identity evidence")
        refs = [r for r in refs if pay(r) == pay(raw)]
        if len(ad.get("result") or []) != 1 or pay(ad["result"][0]) != pay(raw):
            return "ambiguous", None
    outcome, agency, evidence, events = classify(source, listing, ad, refs)
    if tied and outcome == "matched":
        evidence["verifiedListingPay"] = raw["salaryStr"]
    return outcome, (int(ident), agency, Jsonb(evidence), Jsonb(events))


def record(conn, slot, source, outcome, check):
    key = source["lot_no"], source["lot_detail_id"], source["last_seen_at"]
    at = datetime.now(NPT)
    retry = at + (timedelta(hours=1) if outcome == "failed" else timedelta(days=1))
    # A search miss or a recycled ID cannot supersede an earlier verified ad.
    with conn.transaction():
        if check and outcome not in ("mismatch", "ambiguous"):
            ad_id, agency, evidence, events = check
            conn.execute("""INSERT INTO public.dofe_interview_checks
                (lot_no,listing_id,listing_seen_at,checked_at,ad_id,outcome,agency,evidence,interviews)
                VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)""",
                         (*key, at, ad_id, outcome, agency, evidence, events))
        conn.execute("""INSERT INTO public.dofe_interview_attempts
            (lot_no,listing_id,listing_seen_at,slot,outcome,retry_at) VALUES (%s,%s,%s,%s,%s,%s)""",
                     (*key, slot, outcome, retry))


def run_batch(conn, portal):
    """Single attempt per 15-minute slot, including after a replay or restart."""
    if not conn.autocommit:
        raise ValueError("Use a dedicated autocommit connection")
    if not conn.execute("SELECT pg_try_advisory_lock(41712973)").fetchone()[0]:
        return {"state": "busy"}
    try:
        claim = conn.execute("""INSERT INTO public.dofe_interview_runs(slot)
            VALUES (floor(extract(epoch FROM now())/900)::bigint)
            ON CONFLICT DO NOTHING RETURNING slot""").fetchone()
        if not claim:
            return {"state": "duplicate"}
        slot = claim[0]
        with conn.cursor(row_factory=dict_row) as cur:
            ready = cur.execute("""
                SELECT * FROM (
                    SELECT q.*,count(*) OVER (PARTITION BY lot_no,lower(trim(skill_name)),
                        raw_json->>'salaryStr',currency) AS same_pay
                    FROM public.dofe_interview_queue q
                ) roles WHERE due_at<=now() AND last_seen_at<=now()
                ORDER BY due_at, discovered_at DESC,lot_no,lot_detail_id
            """).fetchall()
        stats = Counter()
        lots = set()
        if ready:
            row = conn.execute("SELECT next_page FROM public.dofe_interview_cursor WHERE stream='queue'").fetchone()
            page = row[0] if row else 1
            try:
                current = portal.page(page)
                more = current and int(current[0]["rowTotal"]) > page * 10
                conn.execute("""INSERT INTO public.dofe_interview_cursor VALUES ('queue',%s)
                    ON CONFLICT (stream) DO UPDATE SET next_page=excluded.next_page""",
                             (page + 1 if more else 1,))
            except (requests.RequestException, RuntimeError, ValueError, KeyError):
                current = []
                stats["failed_requests"] += 1
            available = {identity(row) for row in current}
            # Reserve capacity for historical work even during daily discovery.
            historic = min(ready, key=lambda x: (x["due_at"], x["discovered_at"], x["lot_detail_id"]))
            ordered = sorted(ready, key=lambda x: (x is not historic, identity(x["raw_json"]) not in available))
            permissions = {}
            for source in ordered[:5]:
                if stats["failed_requests"]:
                    break
                try:
                    outcome, check = resolve(portal, source, current, permissions)
                except (requests.RequestException, RuntimeError, ValueError, TypeError, KeyError):
                    outcome, check = "failed", None
                    stats["failed_requests"] += 1
                record(conn, slot, source, outcome, check)
                stats[outcome] += 1
                stats["processed"] += 1
                lots.add(source["lot_no"])
        counts = conn.execute("""SELECT count(*) FILTER (WHERE due_at<=now()),
            count(DISTINCT lot_no) FILTER (WHERE due_at<=now()), count(DISTINCT lot_no)
            FROM public.dofe_interview_queue""").fetchone()
        result = dict(state="failed" if stats["failed_requests"] else "complete", slot=slot,
                      processed=0, matched=0, failed_requests=0, lots=len(lots),
                      pending_roles=counts[0], pending_lots=counts[1], total_lots=counts[2])
        result.update(stats)
        conn.execute("UPDATE public.dofe_interview_runs SET stats=%s,finished_at=now() WHERE slot=%s",
                     (Jsonb(result), slot))
        return result
    finally:
        conn.execute("SELECT pg_advisory_unlock(41712973)")
