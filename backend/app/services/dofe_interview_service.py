"""Interview schedules are a discovery feed, never evidence of application eligibility."""
from datetime import datetime, timedelta
from typing import Literal, get_args

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

from app.services.dofe_open_lot_service import (
    NEPAL_TZ, _country_key, _local_now, _normal_text, _plain_text,
    _skill_matches, normalize_lot_number,
)

InterviewFilter = Literal["interviews", "interviews_recent", "interviews_added_today",
                          "interviews_today", "interviews_tomorrow"]
INTERVIEW_FILTERS = get_args(InterviewFilter)

# Date-only interviews drop out when their Nepal date begins. A multi-day
# range is only upcoming before the first start, with no inferred daily slots.
UPCOMING = """
SELECT s.lot_no, s.company_name, s.country_name, s.skill_name, s.currency, s.agency,
       s.discovered_at, s.checked_at, s.ad_id, e.value AS event
FROM public.dofe_interview_sources s
CROSS JOIN LATERAL jsonb_array_elements(s.interviews) e
WHERE s.outcome='matched' AND s.checked_at <= :at AND s.discovered_at <= :at
  AND (:filter NOT IN ('interviews_recent','interviews_added_today') OR s.discovered_at >= :since)
  AND (:filter NOT IN ('interviews_today','interviews_tomorrow')
       OR CAST(e.value->>'date' AS date) = :event_day)
  AND CASE WHEN e.value->>'starts_at' IS NULL
           THEN CAST(e.value->>'date' AS date) > :today
           ELSE CAST(e.value->>'starts_at' AS timestamptz) > :at END
ORDER BY s.discovered_at DESC, s.lot_no, s.skill_name, e.value->>'date', e.value->>'starts_at'
"""


def search_interviews(db, *, as_of=None, page=1, page_size=12, lot_no=None, country=None,
                      company=None, skill=None, agency=None, currency=None, options=False, quick_filter: InterviewFilter = "interviews"):
    if quick_filter not in INTERVIEW_FILTERS:
        raise ValueError("Unsupported interview filter")
    now = _local_now(as_of)
    midnight = now.replace(hour=0, minute=0, second=0, microsecond=0)
    refresh = midnight + timedelta(days=1)
    try:
        rows = db.execute(text(UPCOMING), {
            "filter": quick_filter, "at": now, "today": now.date(),
            "since": midnight - timedelta(days=6 if quick_filter == "interviews_recent" else 0),
            "event_day": refresh.date() if quick_filter == "interviews_tomorrow" else now.date(),
        }).mappings().all()
    except SQLAlchemyError:
        return {"db_available": False, "items": [], "total": 0, "total_roles": 0,
                "notice": "Interview schedules are temporarily unavailable."}
    groups, countries, roles = {}, set(), set()
    terms = [s.strip() for s in (skill or "").replace(",", "|").split("|") if s.strip()]
    wanted = normalize_lot_number(lot_no or "")
    for row in rows:
        event = row["event"]
        if event["starts_at"]:
            refresh = min(refresh, datetime.fromisoformat(event["starts_at"]).astimezone(NEPAL_TZ))
        title = _plain_text(row["skill_name"])
        country_name = _plain_text(row["country_name"])
        employer = _plain_text(row["company_name"])
        recruiter = _plain_text(row["agency"])
        countries.add(country_name)
        roles.add(title)
        if (wanted and row["lot_no"] != wanted
                or country and _country_key(country) not in _country_key(country_name)
                or company and _normal_text(company) not in _normal_text(employer)
                or agency and _normal_text(agency) not in _normal_text(recruiter)
                or currency and _normal_text(currency) not in _normal_text(row["currency"] or "")
                or terms and not any(_skill_matches(title, term) for term in terms)):
            continue
        lot = groups.setdefault(row["lot_no"], {
            "lot_no": row["lot_no"], "first_seen_at": row["discovered_at"].isoformat(),
            "jobs": {},
        })
        job = lot["jobs"].setdefault((title, employer, recruiter, country_name), {
            "skill_name": title, "company_name": employer, "country_name": country_name,
            "recruitment_agency": recruiter, "checked_at": row["checked_at"].isoformat(),
            "interviews": [],
        })
        job["interviews"].append(event)
    common = {"db_available": True, "checked_at": now.isoformat(), "refresh_at": refresh.isoformat()}
    if options:
        return {**common, "countries": sorted(countries), "roles": sorted(roles), "families": [],
                "interviews_available": True}
    offset = (page - 1) * page_size
    items = [{**lot, "jobs": list(lot["jobs"].values())}
             for lot in list(groups.values())[offset:offset + page_size]]
    return {**common, "search_type": "interviews", "scope": "interview_schedule_only",
            "sort": "discovery_desc", "date_basis": "Upcoming interviews, Asia/Kathmandu",
            "filters": {k: v for k, v in dict(quick_filter=quick_filter, country=country, skill=skill,
                                               company=company, lot_no=lot_no, currency=currency,
                                               agency=agency).items() if v},
            "items": items, "total": len(groups), "total_roles": sum(len(l["jobs"]) for l in groups.values()),
            "page": page, "page_size": page_size}
