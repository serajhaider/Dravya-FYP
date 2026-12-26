"""Opt-in DOFE interview collector. No application startup hooks or n8n changes."""
import argparse
import html
import json
import os
import re
import time
from collections import Counter
from datetime import datetime, timedelta
from zoneinfo import ZoneInfo

import psycopg
import requests
from psycopg.rows import dict_row
from psycopg.types.json import Jsonb

from app.services.dofe_open_lot_service import _official_status

NPT = ZoneInfo("Asia/Kathmandu")
BASE = "https://foreignjob.dofe.gov.np"
STAMP = "%m/%d/%Y %I:%M:%S %p"
FIELDS = ("interviewDate", "interviewEndDate", "interviewTime", "interviewVenue",
          "publisherName", "publishedDate")


def norm(value):
    return " ".join(html.unescape(str(value or "")).split()).casefold()


def identity(row):
    return tuple(norm(row.get(key)) for key in ("lotNo", "companyName", "countryName", "skillName"))


def day(value):
    parsed = datetime.strptime(value, STAMP)
    if parsed.year == 1900 or parsed.time() != datetime.min.time():
        raise ValueError("Expected a Gregorian date")
    return parsed.date()


def event(item):
    start = day(item["interviewDate"])
    end = day(item["interviewEndDate"]) if item.get("interviewEndDate") else None
    if end and end < start:
        raise ValueError("Reversed schedule")
    instant = None
    if item.get("interviewTime"):
        clock = datetime.strptime(item["interviewTime"], STAMP)
        # This field contains a clock on the portal's 1900 placeholder date.
        if clock.date().isoformat() != "1900-01-01" and clock.date() != start:
            raise ValueError("Contradictory interview time")
        instant = datetime.combine(start, clock.time(), NPT).isoformat()
    return {"date": start.isoformat(), "end_date": end.isoformat() if end else None,
            "starts_at": instant, "venue": str(item.get("interviewVenue") or "").strip(),
            "publisher": item.get("publisherName")}


def classify(source, listing, response, permission):
    key = identity(listing)
    ident = str(listing.get("lotDetailID"))
    proof = {"source": BASE + "/Home/Detail/" + ident,
             "permission": BASE + "/Home/GetPrePermissionDetail?LotNo=" + source["lot_no"]}
    expected = tuple(norm(source[k]) for k in ("lot_no", "company_name", "country_name", "skill_name"))
    if (not all(key) or key != expected or identity(source["raw_json"]) != key
            or not re.fullmatch(r"[1-9]\d*", ident)):
        return "mismatch", None, proof, []
    if not isinstance(response, dict) or response.get("success") is not True or not isinstance(response.get("result"), list):
        raise ValueError("Unavailable advertisement response")
    if not isinstance(permission, list):
        raise ValueError("Unavailable pre-permission response")
    ads = [ad for ad in response["result"] if identity(ad) == key]
    refs = [r for r in permission if identity({**r, "countryName": r.get("country")}) == key]
    if len(ads) != 1 or len(refs) != 1:
        return "mismatch", None, proof, []
    ad = ads[0]
    agency = str(refs[0].get("raName") or "").strip()
    if (not agency or norm(ad.get("raName")) != norm(agency)
            or any(row.get("raName") and norm(row["raName"]) != norm(agency)
                   for row in (listing, source["raw_json"]))
            or str(ad.get("lotDetailID", ident)) != ident
            or not all(re.fullmatch(r"[1-9]\d*", str(ad.get(k))) for k in ("masterLotID", "skillID", "raID"))):
        return "mismatch", None, proof, []
    proof.update({k: ad[k] for k in ("masterLotID", "skillID", "raID", "lotNo", "companyName",
                                     "countryName", "skillName", "raName")})
    # Applications may close before an interview. Only a withdrawn job,
    # cancelled lot or cancelled interview invalidates a schedule.
    if any(_official_status({k: v for k, v in row.items()
                             if k.casefold().replace("_", "") != "applicationstatus"}) == "closed"
           for row in (ad, source["raw_json"], listing, refs[0])):
        return "closed", agency, proof, []
    rows = ad.get("interviewList")
    if not rows:
        return "missing", agency, proof, []
    if not isinstance(rows, list) or not all(isinstance(x, dict) for x in rows):
        return "conflict", agency, proof, []
    proof["interviewList"] = [{k: row.get(k) for k in FIELDS} for row in rows]
    try:
        events = [event(x) for x in rows if _official_status(x) != "closed"
                  and norm(x.get("interviewStatus")) not in {"cancelled", "canceled", "closed", "postponed"}]
    except (ValueError, KeyError, TypeError):
        return "conflict", agency, proof, []
    distinct = {json.dumps(e, sort_keys=True): e for e in events}
    return ("matched" if distinct else "closed"), agency, proof, list(distinct.values())


class Portal:
    """Fixed public endpoints. No credentials sent to other origins or redirects."""
    def __init__(self, token=None):
        self.token = token
        self.last = 0

    def get(self, path, **kwargs):
        headers = {"Authorization": "Bearer " + self.token} if self.token and path.startswith("/api/") else {}
        for attempt in range(2):
            time.sleep(max(0, self.last + 3 - time.monotonic()))
            self.last = time.monotonic()
            try:
                res = requests.request("POST" if "files" in kwargs else "GET", BASE + path,
                                       timeout=(5, 15), allow_redirects=False, headers=headers, **kwargs)
            except (requests.Timeout, requests.ConnectionError):
                if attempt:
                    raise
                continue
            if res.status_code >= 500 and not attempt:
                continue
            if res.status_code != 200:
                raise RuntimeError(f"Stop on HTTP {res.status_code}")
            return res.json()

    def page(self, number):
        query = dict(Offset=str(number), Limit="10", Country="", SkillType="", SkillName="",
                     CompanyName="", SearchText="", SalaryFrom="0", SalaryTo="0", Gender="Male",
                     SortBy="Deadline", OrderBy="1", RaName="", InterviewVenue="",
                     InterviewDateFrom="", InterviewDateTo="", TodayOnly="false")
        result = self.get("/api/LotSearch/GetLotList", files={
            "postdata": (None, json.dumps(query)), "isSearched": (None, "true")})
        if result.get("success") is not True or not isinstance(result.get("result"), list):
            raise ValueError("Unavailable listing page")
        return result["result"]


def save(conn, source, listing, response, permission, checked):
    outcome, agency, proof, events = classify(source, listing, response, permission)
    with conn.transaction():
        saved = conn.execute("""
            INSERT INTO public.dofe_interview_checks
              (checked_at,lot_no,listing_id,listing_seen_at,ad_id,outcome,agency,evidence,interviews)
            VALUES (%s,%s,%s,%s,%s,%s,%s,%s,%s)
            ON CONFLICT DO NOTHING
        """, (checked, source["lot_no"], source["lot_detail_id"], source["last_seen_at"],
              int(listing["lotDetailID"]), outcome, agency, Jsonb(proof), Jsonb(events)))
    return outcome if saved.rowcount else "duplicate"


def collect(conn, portal, mode, limit, now=None):
    """A dedicated autocommit connection holds the session lock until closed."""
    if not conn.autocommit or not 1 <= limit <= 25 or mode not in ("recent", "rediscover", "auto"):
        raise ValueError("Invalid interview batch")
    if not conn.execute("SELECT pg_try_advisory_lock(41712973)").fetchone()[0]:
        return {"busy": 1}
    try:
        now = now or datetime.now(NPT)
        with conn.cursor(row_factory=dict_row) as cur:
            sources = cur.execute("""
              SELECT * FROM public.dofe_interview_sources
              WHERE last_seen_at <= %s AND (checked_at IS NULL OR checked_at < %s)
              ORDER BY discovered_at DESC, lot_no, lot_detail_id
            """, (now, now - timedelta(days=1))).fetchall()
        candidates = {}
        for s in sources:
            key = tuple(norm(s[k]) for k in ("lot_no", "company_name", "country_name", "skill_name"))
            if identity(s["raw_json"]) == key:
                candidates[key] = s if key not in candidates else None
        listings = [s["raw_json"] for s in sources if now - timedelta(hours=6) <= s["last_seen_at"]
                    and candidates.get(identity(s["raw_json"]))]
        if mode == "auto":
            mode = "recent" if listings else "rediscover"
        if mode == "rediscover":
            cursor = conn.execute("SELECT next_page FROM public.dofe_interview_cursor WHERE stream='rediscover'").fetchone()
            page = cursor[0] if cursor else 1
            listings = portal.page(page)
        counts = Counter()
        seen, permissions = set(), {}
        for row in listings:
            key = identity(row)
            if key not in candidates or not candidates[key] or key in seen:
                continue
            if len(seen) >= limit:
                break
            source = candidates[key]
            ident = str(row.get("lotDetailID"))
            if not re.fullmatch(r"[1-9]\d*", ident):
                continue
            seen.add(key)
            ad = portal.get("/api/LotSearch/GetLotDetailByID/" + ident)
            lot = source["lot_no"]
            if lot not in permissions:
                permissions[lot] = portal.get("/Home/GetPrePermissionDetail", params={"LotNo": lot})
            counts[save(conn, source, row, ad, permissions[lot], datetime.now(NPT))] += 1
        else:
            if mode == "rediscover":
                more = listings and int(listings[0]["rowTotal"]) > page * 10
                conn.execute("""INSERT INTO public.dofe_interview_cursor VALUES ('rediscover',%s)
                    ON CONFLICT (stream) DO UPDATE SET next_page=excluded.next_page""", (page + 1 if more else 1,))
        return dict(counts)
    finally:
        conn.execute("SELECT pg_advisory_unlock(41712973)")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--mode", required=True, choices=("recent", "rediscover", "auto"))
    parser.add_argument("--watch", action="store_true", help="Repeat one bounded batch every 15 minutes")
    parser.add_argument("--limit", type=int, default=5)
    parser.add_argument("--database", required=True)
    args = parser.parse_args()
    portal = Portal(os.environ.get("DOFE_INTERVIEW_TOKEN"))
    while True:
        with psycopg.connect(os.environ["DOFE_INTERVIEW_DSN"], autocommit=True) as db:
            if db.info.dbname != args.database:
                raise ValueError("Unexpected interview target")
            print(collect(db, portal, args.mode, args.limit), flush=True)
        if not args.watch:
            break
        time.sleep(900)
