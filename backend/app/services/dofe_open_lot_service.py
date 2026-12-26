import hashlib
from html import unescape
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Optional
from zoneinfo import ZoneInfo

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session

from app.services.dofe_reference_service import (
    DOFE_DETAIL_URL_TEMPLATE,
    DofeReferenceService,
    _compute_freshness,
    _normalize_job_entry,
    _parse_json_field,
)


logger = logging.getLogger(__name__)
NEPAL_TZ = ZoneInfo("Asia/Kathmandu")
DATE_FORMATS = (
    "%m/%d/%Y %I:%M:%S %p",
    "%m/%d/%Y %I:%M %p",
    "%m/%d/%Y",
)
RECENT_DAYS = 7
APPLICATION_FIELDS = ("applicationDeadline", "applicationDeadlineAt", "application_deadline_at")
APPLICATION_TIMESTAMP = re.compile(
    r"\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,6})?)?"
    r"(?:Z|[+-](?:0\d|1[0-3]):[0-5]\d|[+-]14:00)"
)
QUICK_FILTERS = {
    "all",
    "valid",
    "expired",
    "latest",
    "added_today",
    "unknown",
    "closing_soon",
    "closing_today",
    "closing_tomorrow",
}

OCCUPATION_FAMILIES = {
    "it": {
        "label": "IT / सूचना प्रविधि",
        "terms": ("it", "information technology", "सूचना प्रविधि", "computer"),
        "roles": ("software developer", "web developer", "network technician", "it support", "computer operator"),
    },
    "medical": {
        "label": "Medical / स्वास्थ्य सेवा",
        "terms": ("medical", "healthcare", "health care", "स्वास्थ्य सेवा", "चिकित्सा"),
        "roles": ("nurse", "pharmacist", "laboratory technician", "health assistant", "radiographer"),
    },
    "electrician": {
        "label": "Electrical / विद्युत्",
        "terms": ("electrician", "electrical", "विद्युत्", "बिजुली"),
        "roles": ("electrician", "industrial electrician", "electrical technician", "wiring technician", "electrical maintenance"),
    },
    "construction": {
        "label": "Construction / निर्माण",
        "terms": ("construction", "निर्माण"),
        "roles": ("mason", "carpenter", "plumber", "welder", "bricklayer"),
    },
    "driving": {
        "label": "Driving / सवारी चलाउने",
        "terms": ("driver", "driving", "चालक", "सवारी"),
        "roles": ("driver", "heavy vehicle driver", "light vehicle driver", "forklift operator"),
    },
    "hospitality": {
        "label": "Hospitality / आतिथ्य",
        "terms": ("hospitality", "आतिथ्य"),
        "roles": ("waiter", "chef", "housekeeping", "receptionist", "barista"),
    },
    "cleaning": {
        "label": "Cleaning / सरसफाइ",
        "terms": ("cleaning", "cleaner", "सरसफाइ"),
        "roles": ("cleaner", "cleaning supervisor", "housekeeper"),
    },
    "security": {
        "label": "Security / सुरक्षा",
        "terms": ("security", "सुरक्षा"),
        "roles": ("security guard", "security officer"),
    },
    "manufacturing": {
        "label": "Manufacturing / उत्पादन",
        "terms": ("manufacturing", "factory", "उत्पादन", "कारखाना"),
        "roles": ("factory worker", "machine operator", "production worker"),
    },
    "agriculture": {
        "label": "Agriculture / कृषि",
        "terms": ("agriculture", "farm", "कृषि"),
        "roles": ("farm worker", "agricultural worker", "fruit picker"),
    },
}

COUNTRY_ALIASES = {
    "uae": "united arab emirates",
    "u a e": "united arab emirates",
    "emirates": "united arab emirates",
    "ksa": "saudi arabia",
    "saudi": "saudi arabia",
}


def _local_now(value: Optional[datetime] = None) -> datetime:
    current = value or datetime.now(NEPAL_TZ)
    if current.tzinfo is None:
        return current.replace(tzinfo=NEPAL_TZ)
    return current.astimezone(NEPAL_TZ)


def parse_deadline(value: Any) -> Optional[datetime]:
    """Parse a source timestamp, treating its local wall time as Nepal time."""
    if isinstance(value, datetime):
        return value.replace(tzinfo=NEPAL_TZ) if value.tzinfo is None else value.astimezone(NEPAL_TZ)
    if not isinstance(value, str) or not value.strip():
        return None

    raw = value.strip()
    parsed = None
    for date_format in DATE_FORMATS:
        try:
            parsed = datetime.strptime(raw, date_format)
            break
        except ValueError:
            continue
    if parsed is None:
        if not re.fullmatch(r"\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:?\d{2})?)?", raw):
            return None
        try:
            parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError:
            return None
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=NEPAL_TZ)
        else:
            parsed = parsed.astimezone(NEPAL_TZ)
        if re.fullmatch(r"\d{4}-\d{2}-\d{2}", raw):
            parsed = parsed.replace(hour=23, minute=59, second=59, microsecond=999999)
        return parsed

    if raw.count("/") == 2 and len(raw.split("/")[2].split(" ")[0]) == 4 and len(raw.split()) == 1:
        parsed = parsed.replace(hour=23, minute=59, second=59, microsecond=999999)
    return parsed.replace(tzinfo=NEPAL_TZ)


def normalize_lot_number(value: str) -> str:
    nepali_digits = str.maketrans("०१२३४५६७८९", "0123456789")
    return value.translate(nepali_digits).strip()


def _normal_text(value: Any) -> str:
    value = re.sub(r"[^\w\s\u0900-\u097F]", " ", str(value or "").casefold())
    return re.sub(r"\s+", " ", value).strip()


def _singularize(value: str) -> str:
    parts = value.split()
    if not parts:
        return value
    word = parts[-1]
    if len(word) > 4 and word.endswith("ies"):
        parts[-1] = word[:-3] + "y"
    elif len(word) > 4 and word.endswith("s") and not word.endswith("ss"):
        parts[-1] = word[:-1]
    return " ".join(parts)


def _role_identity(skill_name: str) -> str:
    return _normal_text(skill_name)


def _stable_job_key(
    lot_no: str,
    skill_name: str,
    company: Optional[str] = None,
    country: Optional[str] = None,
    salary: Optional[str] = None,
    currency: Optional[str] = None,
) -> str:
    identity = "|".join(
        _normal_text(value)
        for value in (skill_name, company, country, salary, currency)
    )
    digest = hashlib.sha256(identity.encode("utf-8")).hexdigest()[:16]
    return f"{lot_no}::{digest}"


def _plain_text(value: str) -> str:
    # Some employer names are entity-encoded twice. Return text for React to escape.
    return unescape(unescape(value)).strip()


def _official_status(raw: dict[str, Any]) -> Optional[str]:
    opened = False
    for key, value in raw.items():
        key = str(key).replace("_", "").casefold()
        term = str(value).strip().casefold()
        if key in {"jobstatus", "lotstatus", "recruitmentstatus", "applicationstatus"}:
            if term in {"closed", "expired", "cancelled", "canceled", "withdrawn",
                        "rejected", "inactive", "अमान्य", "बन्द", "रद्द", "फिर्ता"}:
                return "closed"
            opened |= term in {"open", "active", "available", "खुला"}
        if key == "isopen" and term in {"false", "0"}:
            return "closed"
        if key in {"isclosed", "iscancelled", "iscanceled", "iswithdrawn"} and term in {"true", "1"}:
            return "closed"
        opened |= key == "isopen" and term in {"true", "1"}
    return "open" if opened else None


def _same_listing(raw: dict[str, Any], source: dict[str, Any]) -> bool:
    def canonical(value):
        return " ".join(_plain_text(str(value or "")).casefold().split())

    return all(canonical(raw.get(column)) and canonical(raw[column]) == canonical(source.get(field))
               for column, field in (("lot_no", "lotNo"), ("lot_detail_id", "lotDetailID"),
                                     ("skill_name", "skillName"), ("country_name", "countryName"),
                                     ("company_name", "companyName")))


def _application_evidence(raw: dict[str, Any], as_of: Optional[datetime] = None) -> tuple[Optional[datetime], Optional[str], bool]:
    """Only explicit application fields on the official role, or matched n8n evidence.

    deadLineDate tracks approval plus three years on the comparable sample.
    Never fall back to it, the interview, or the historical countdown.
    """
    status = _official_status(raw)
    values = [raw[key] for key in APPLICATION_FIELDS if key in raw]
    if "lotNo" in raw and not _same_listing(raw, raw):
        return None, status, True
    evidence = raw.get("dravyaApplication")
    if evidence is not None:
        if not isinstance(evidence, dict):
            return None, status, True
        observed = parse_deadline(evidence.get("observedAt"))
        last_seen = raw.get("last_seen_at")
        if (
            not _same_listing(raw, evidence)
            or not all(re.fullmatch(r"[1-9]\d*", str(evidence.get(k))) for k in ("skillID", "masterLotID", "lotDetailID"))
            or evidence.get("sourceUrl") != f"https://foreignjob.dofe.gov.np/Home/Detail/{raw.get('lot_detail_id')}"
            or not observed or observed > _local_now(as_of)
            or not re.search(r"(?:Z|[+-]\d{2}:\d{2})$", str(evidence.get("observedAt")))
            or (isinstance(last_seen, datetime) and observed < _local_now(last_seen))
        ):
            return None, status, True
        if status != "closed":
            status = _official_status(evidence) or status
        if (evidence.get("confirmed") is not True or evidence.get("conflict")
                or " ".join(str(evidence.get("label")).casefold().split()) not in {
                    "application deadline", "apply by", "आवेदन दिने अन्तिम मिति", "दरखास्त दिने अन्तिम मिति"
                }):
            return None, status, True
        values.append(evidence.get("deadline"))
        if "values" in evidence:
            if not isinstance(evidence["values"], list) or not evidence["values"]:
                return None, status, True
            values.extend(evidence["values"])
    # There is no documented end-of-day rule for a date-only application field.
    if any(not isinstance(v, str) or not APPLICATION_TIMESTAMP.fullmatch(v) for v in values):
        return None, status, True
    deadlines = {parse_deadline(value) for value in values}
    if len(deadlines) != 1 or None in deadlines:
        return None, status, bool(values)
    return deadlines.pop(), status, False


def _is_recent(first_seen: Optional[datetime], now: datetime) -> bool:
    if not first_seen:
        return False
    first = _local_now(first_seen)
    return first <= now and (now.date() - first.date()).days < RECENT_DAYS


def _refresh_at(roles: list[dict[str, Any]], now: datetime) -> str:
    # Include off-page roles so totals, page boundaries and suggestions change together.
    midnight = (now + timedelta(days=1)).replace(hour=0, minute=0, second=0, microsecond=0)
    return min((role["deadline_datetime"] for role in roles
                if role["deadline_status"] == "valid" and role["deadline_datetime"] < midnight),
               default=midnight).isoformat()


def _deadline_conflicts_with_source_label(
    deadline: datetime,
    label: Any,
    observed_at: Optional[datetime],
) -> bool:
    """Reject absolute dates that contradict the source's relative countdown."""
    if not isinstance(label, str) or not isinstance(observed_at, datetime):
        return False
    normalized = _normal_text(label)
    if normalized in {"today", "आज"}:
        expected_date = _local_now(observed_at).date()
    elif normalized in {"tomorrow", "भोलि"}:
        expected_date = _local_now(observed_at).date() + timedelta(days=1)
    else:
        match = re.fullmatch(r"(\d+)\s+days?", normalized)
        if not match:
            return False
        if len(match.group(1)) > 5:
            return True
        expected_date = _local_now(observed_at).date() + timedelta(days=int(match.group(1)))
    return deadline.astimezone(NEPAL_TZ).date() != expected_date


def _deadline_matches_approval_validity_window(
    deadline: Optional[datetime], approval_date: Any
) -> bool:
    approval = parse_deadline(approval_date)
    if deadline is None or approval is None:
        return False
    try:
        expected = approval.replace(year=approval.year + 3)
    except ValueError:
        return False
    return deadline.astimezone(NEPAL_TZ).date() == expected.astimezone(NEPAL_TZ).date()


def _classify_deadline(
    deadline: Optional[datetime],
    label: Any,
    observed_at: Optional[datetime],
    now: datetime,
    approval_date: Any = None,
) -> tuple[str, Optional[str]]:
    if deadline is None:
        return "unknown", "missing_or_invalid_deadline"
    if _deadline_conflicts_with_source_label(deadline, label, observed_at):
        return "unknown", "source_date_conflict"
    if _deadline_matches_approval_validity_window(deadline, approval_date):
        return "unknown", "matches_approval_validity_window"
    if deadline <= _local_now(now):
        return "expired", None
    return "valid", None


def _classify_lot_deadline_status(roles: list[dict[str, Any]]) -> str:
    if roles and all(role.get("deadline_status") == "closed" for role in roles):
        return "closed"
    if roles and all(role.get("deadline_status") == "expired" for role in roles):
        return "expired"
    if any(role.get("deadline_status") == "valid" for role in roles):
        return "valid"
    return "unknown"


def _country_key(value: str) -> str:
    normalized = _normal_text(value)
    return COUNTRY_ALIASES.get(normalized, normalized)


def _skill_matches(role: str, query: str) -> bool:
    role_text = _normal_text(role)
    query_text = _normal_text(query)
    for family in OCCUPATION_FAMILIES.values():
        family_terms = tuple(_normal_text(term) for term in family["terms"])
        if query_text in family_terms:
            return any(_normal_text(term) in role_text for term in family["roles"])

    if query_text == "it":
        return bool(re.search(r"\bit\b", role_text))
    singular_query = _singularize(query_text)
    singular_role = _singularize(role_text)
    return query_text in role_text or singular_query in role_text or singular_role in query_text


class DofeOpenLotService:
    """Read-only discovery and deadline-verified views of collected DOFE references."""

    @classmethod
    def _latest_roles(
        cls, db: Session, as_of: Optional[datetime] = None, *, require_evidence: bool = False
    ) -> tuple[bool, list[dict[str, Any]], dict[str, Any]]:
        schema_cols = DofeReferenceService.inspect_schema_columns(db)
        source = "dofe_search_listings"
        columns = set(schema_cols.get(source, []))
        if not columns:
            logger.warning("DOFE search view unavailable. Check 001_evidence.sql and read permissions.")
            return False, [], {"missing_lot_source": True}

        selected = [
            column
            for column in (
                "lot_detail_id",
                "lot_no",
                "skill_name",
                "company_name",
                "country_name",
                "salary_text",
                "currency",
                "deadline_label",
                "deadline_date_text",
                "recruitment_agency",
                "source_url",
                "approved_date_text",
                "first_seen_at",
                "last_seen_at",
                "raw_json",
            )
            if column in columns
        ]
        if not {"lot_no", "skill_name", "raw_json", "first_seen_at", "last_seen_at"} <= columns:
            return False, [], {"missing_lot_columns": True}

        # Keep every observation for candidate lots. Filtering individual rows here
        # could resurrect an older deadline or reset the lot's discovery timestamp.
        query = f"SELECT {', '.join(selected)} FROM public.{source}"
        params = {}
        if require_evidence and "raw_json" in columns:
            query += f"""
                WHERE lot_no IN (
                    SELECT lot_no FROM public.{source}
                    WHERE CAST(raw_json AS jsonb) ?| CAST(:evidence_keys AS text[])
                )
            """
            params["evidence_keys"] = [*APPLICATION_FIELDS, "dravyaApplication"]
        try:
            rows = db.execute(text(query), params).mappings().all()
        except SQLAlchemyError as exc:
            logger.warning("Read-only DOFE reference query failed (%s).", type(exc).__name__)
            return False, [], {"query_failed": True}

        now = _local_now(as_of)
        latest_by_role: dict[tuple[str, str], dict[str, Any]] = {}
        first_seen_by_lot: dict[str, datetime] = {}
        last_seen_by_lot: dict[str, datetime] = {}
        first_seen_by_role: dict[tuple[str, str], datetime] = {}
        exclusions = {
            "expired": 0,
            "unknown_deadline": 0,
            "conflicting_source_date": 0,
            "approval_validity_window_match": 0,
            "officially_closed": 0,
        }

        reference_details_by_lot: dict[str, dict[str, Any]] = {}
        reference_details_by_role: dict[tuple[str, str], dict[str, Any]] = {}
        reference_columns = set(schema_cols.get("dofe_reference_jobs", []))
        if rows and {"lot_no", "skill_name"}.issubset(reference_columns):
            reference_selected = [
                column
                for column in (
                    "lot_no",
                    "skill_name",
                    "approved_date_text",
                    "recruitment_agency",
                    "source_url",
                    "source_accessed_at",
                    "employer_name",
                    "country",
                    "salary_text",
                    "currency",
                    "approved_men", "approved_women", "service_charge_text",
                    "contract_period_years", "accommodation", "food_facility",
                    "updated_at",
                )
                if column in reference_columns
            ]
            order_by = " ORDER BY updated_at DESC NULLS LAST" if "updated_at" in reference_columns else ""
            try:
                details = db.execute(
                    text(
                        f"SELECT {', '.join(reference_selected)} "
                        f"FROM public.dofe_reference_jobs "
                        f"{order_by}"
                    )
                ).mappings().all()
                for detail in details:
                    detail_dict = dict(detail)
                    detail_lot = normalize_lot_number(str(detail_dict.get("lot_no") or ""))
                    if not detail_lot:
                        continue
                    reference_details_by_lot.setdefault(detail_lot, detail_dict)
                    if detail_dict.get("skill_name"):
                        reference_details_by_role.setdefault(
                            (detail_lot, _role_identity(str(detail_dict["skill_name"]))),
                            detail_dict,
                        )
            except SQLAlchemyError as exc:
                logger.warning(
                    "Optional DOFE approval-date query failed (%s).",
                    type(exc).__name__,
                )

        lot_statuses = {}
        for row in rows:
            lot_no = normalize_lot_number(str(row.get("lot_no") or ""))
            if not lot_no:
                continue
            first_seen = row.get("first_seen_at")
            last_seen = row.get("last_seen_at")
            if isinstance(first_seen, datetime):
                first_seen_by_lot[lot_no] = min(first_seen_by_lot.get(lot_no, first_seen), first_seen)
            if isinstance(last_seen, datetime):
                last_seen_by_lot[lot_no] = max(last_seen_by_lot.get(lot_no, last_seen), last_seen)

            title = _plain_text(str(row.get("skill_name") or ""))
            if not title:
                continue
            key = (lot_no, _role_identity(title))
            raw = _parse_json_field(row.get("raw_json"))
            merged = dict(raw) if isinstance(raw, dict) else {}
            merged.update({name: row[name] for name in selected if name != "raw_json" and row.get(name) is not None})
            merged.update(lot_no=lot_no, skill_name=title)
            if isinstance(first_seen, datetime):
                first_seen_by_role[key] = min(first_seen_by_role.get(key, first_seen), first_seen)
            previous = latest_by_role.get(key)
            seen = last_seen or first_seen or datetime.min.replace(tzinfo=timezone.utc)
            lot_status = _official_status({k: v for k, v in merged.items() if k.lower().replace("_", "") == "lotstatus"})
            if lot_status:
                # A closure on the lot applies to sibling positions as well.
                lot_statuses[lot_no] = max(lot_statuses.get(lot_no, (seen, False)), (seen, lot_status == "closed"))
            if previous and seen < previous["seen"]:
                continue
            evidence = _application_evidence(merged, now)
            ad = merged.get("dravyaApplication")
            if isinstance(ad, dict) and evidence[1] == "closed" and _official_status({"lotStatus": ad.get("lotStatus")}) == "closed":
                lot_statuses[lot_no] = max(lot_statuses.get(lot_no, (seen, True)), (seen, True))
            if previous and seen == previous["seen"]:
                other = previous["evidence"]
                if "closed" in (other[1], evidence[1]):
                    evidence = (None, "closed", False)
                elif other[0] != evidence[0] or other[2]:
                    evidence = (None, None, True)
                if int(previous["raw"].get("lot_detail_id") or 0) > int(merged.get("lot_detail_id") or 0):
                    merged = previous["raw"]
            latest_by_role[key] = {"raw": merged, "seen": seen, "evidence": evidence}

        current_roles = []
        for key, row in latest_by_role.items():
            lot_no = key[0]
            raw = row["raw"]
            # Never copy pay, fees or contract terms from a different position.
            detail = reference_details_by_role.get(key, {})
            if any(detail.get(a) and raw.get(b) and _normal_text(_plain_text(detail[a])) != _normal_text(_plain_text(raw[b]))
                   for a, b in (("employer_name", "company_name"), ("country", "country_name"))):
                detail = {}
            for field, value in detail.items():
                if value is not None:
                    raw.setdefault(field, value)
            for field in ("recruitment_agency", "approved_date_text"):
                raw.setdefault(field, reference_details_by_lot.get(lot_no, {}).get(field))
            deadline, official_status, conflict = row["evidence"]
            ad = raw.get("dravyaApplication")
            approval = raw.get("approved_date_text") or raw.get("approvedDate")
            observed = raw.get("last_seen_at") or raw.get("first_seen_at")
            # In the live samples the generic countdown followed the interview.
            # A matched advertisement must carry its own application evidence.
            label = raw.get("applicationCountdown")
            if not ad:
                label = label or raw.get("deadline_label") or raw.get("deadLine")
            if lot_no in lot_statuses and lot_statuses[lot_no][1]:
                official_status = "closed"
            if official_status == "closed":
                state, reason = "closed", "officially_closed"
                exclusions["officially_closed"] += 1
            elif conflict:
                state, reason = "unknown", "source_date_conflict"
            elif ad and _deadline_matches_approval_validity_window(deadline, ad.get("approvedDate")):
                state, reason = "unknown", "matches_approval_validity_window"
            else:
                state, reason = _classify_deadline(deadline, label, observed, now, approval)
            if state == "unknown":
                exclusions["unknown_deadline"] += 1
                exclusions["conflicting_source_date"] += int(reason == "source_date_conflict")
                exclusions["approval_validity_window_match"] += int(reason == "matches_approval_validity_window")
            elif state == "expired":
                exclusions["expired"] += 1

            job = _normalize_job_entry(lot_no, raw, 0)
            job.pop("raw")
            for field in ("company_name", "recruitment_agency", "country_name"):
                if job[field]:
                    job[field] = _plain_text(job[field])
            job["job_key"] = _stable_job_key(
                lot_no, job["skill_name"], job["company_name"], job["country_name"],
                job["salary_text"], job["currency"],
            )
            verified = deadline if state in {"valid", "expired"} else None
            current_roles.append({
                **job,
                # Detail IDs have been observed pointing to other lots on later days.
                "source_url": (ad["sourceUrl"] if verified and ad
                               and parse_deadline(ad["observedAt"]).astimezone(NEPAL_TZ).date() == now.date()
                               else DOFE_DETAIL_URL_TEMPLATE.format(lot_no=lot_no)),
                "deadline_at": verified.isoformat() if verified else None,
                "deadline_datetime": verified,
                "deadline_status": state,
                "deadline_status_reason": reason,
                "official_status": official_status,
                "official_status_verified": official_status is not None,
                "is_officially_closed": state == "closed",
                "first_seen_at": first_seen_by_role[key].isoformat() if key in first_seen_by_role else None,
                "last_seen_at": observed.isoformat() if observed else None,
                "lot_first_seen_at": first_seen_by_lot.get(lot_no),
                "lot_last_seen_at": last_seen_by_lot.get(lot_no),
            })

        by_lot: dict[str, list[dict[str, Any]]] = {}
        for role in current_roles:
            by_lot.setdefault(role["lot_no"], []).append(role)
        for lot_roles in by_lot.values():
            lot_state = _classify_lot_deadline_status(lot_roles)
            for role in lot_roles:
                role["lot_deadline_status"] = lot_state

        logger.debug("DOFE deadline classification: %s", exclusions)
        return True, current_roles, {
            "exclusions": exclusions,
            "observations": len(rows),
            "interviews_available": "dofe_interview_sources" in schema_cols,
            "status_source_available": any(role["official_status_verified"] for role in current_roles),
        }

    @classmethod
    def _filter_roles(
        cls,
        roles: list[dict[str, Any]],
        *,
        lot_no: Optional[str] = None,
        country: Optional[str] = None,
        company: Optional[str] = None,
        skill: Optional[str] = None,
        currency: Optional[str] = None,
        agency: Optional[str] = None,
        quick_filter: str = "all",
        as_of: Optional[datetime] = None,
    ) -> list[dict[str, Any]]:
        now = _local_now(as_of)
        terms = [term.strip() for term in re.split(r"[,|]", skill or "") if term.strip()]
        wanted_country = _country_key(country) if country else ""
        normalized_lot = normalize_lot_number(lot_no or "")
        matched = []
        for role in roles:
            if normalized_lot and normalized_lot.casefold() != role["lot_no"].casefold():
                continue
            role_country = _country_key(role.get("country_name") or "")
            if wanted_country and wanted_country not in role_country:
                continue
            if company and _normal_text(company) not in _normal_text(role.get("company_name")):
                continue
            if agency and _normal_text(agency) not in _normal_text(role.get("recruitment_agency")):
                continue
            if currency and _normal_text(currency) not in _normal_text(role.get("currency")):
                continue
            if terms and not any(_skill_matches(role.get("skill_name", ""), term) for term in terms):
                continue

            deadline = role.get("deadline_datetime")
            deadline_status = role.get("deadline_status")
            if quick_filter == "expired":
                if deadline_status != "expired" or not deadline or deadline > now:
                    continue
            elif quick_filter == "unknown":
                if deadline_status != "unknown":
                    continue
            else:
                if deadline_status != "valid" or not deadline or deadline <= now or role.get("is_officially_closed"):
                    continue
                first_seen = role.get("lot_first_seen_at")
                if quick_filter in {"latest", "added_today"} and not _is_recent(first_seen, now):
                    continue
                if quick_filter == "added_today" and _local_now(first_seen).date() != now.date():
                    continue
                days = (_local_now(deadline).date() - now.date()).days
                if quick_filter == "closing_today" and days != 0:
                    continue
                if quick_filter == "closing_tomorrow" and days != 1:
                    continue
                if quick_filter == "closing_soon" and days not in (0, 1):
                    continue
            matched.append(role)
        return matched

    @classmethod
    def _group_lots(
        cls, roles: list[dict[str, Any]], as_of: Optional[datetime] = None
    ) -> list[dict[str, Any]]:
        by_lot: dict[str, list[dict[str, Any]]] = {}
        for role in roles:
            by_lot.setdefault(role["lot_no"], []).append(role)

        lots = []
        for lot_no, lot_roles in by_lot.items():
            lot_roles.sort(key=lambda role: (_normal_text(role["skill_name"]), role["job_key"]))
            first_seen = next((role["lot_first_seen_at"] for role in lot_roles if role["lot_first_seen_at"]), None)
            last_seen = max(
                (role["lot_last_seen_at"] for role in lot_roles if role["lot_last_seen_at"]),
                default=None,
            )
            representative = lot_roles[0]
            lot_status = _classify_lot_deadline_status(lot_roles)
            deadlines = [r["deadline_datetime"] for r in lot_roles if r["deadline_datetime"]]
            chosen_deadline = (min(deadlines) if lot_status == "valid" else max(deadlines)) if deadlines else None
            now = _local_now(as_of)
            lots.append(
                {
                    "found": True,
                    "db_available": True,
                    "lot_no": lot_no,
                    "company_name": representative.get("company_name"),
                    "country_name": representative.get("country_name"),
                    "recruitment_agency": representative.get("recruitment_agency"),
                    "source_url": (representative.get("source_url") if len(lot_roles) == 1 else None)
                                  or DOFE_DETAIL_URL_TEMPLATE.format(lot_no=lot_no),
                    "deadline_at": chosen_deadline.isoformat() if chosen_deadline else None,
                    "deadline_status": lot_status,
                    "availability_status": "confirmed_current" if lot_status == "valid" else lot_status,
                    "closing_today": bool(chosen_deadline and chosen_deadline > now and chosen_deadline.date() == now.date()),
                    "closing_tomorrow": bool(chosen_deadline and chosen_deadline.date() == now.date() + timedelta(days=1)),
                    "is_new": lot_status == "valid" and _is_recent(first_seen, now),
                    "first_seen_at": first_seen.isoformat() if first_seen else None,
                    "retrieved_at": last_seen.isoformat() if last_seen else None,
                    "last_checked_at": last_seen.isoformat() if last_seen else None,
                    "newly_discovered_today": bool(
                        first_seen
                        and _local_now(first_seen).date() == _local_now(as_of).date()
                    ),
                    "freshness": _compute_freshness(last_seen),
                    "job_count": len(lot_roles),
                    "jobs": [
                        {
                            key: value
                            for key, value in role.items()
                            if key not in {"deadline_datetime", "lot_first_seen_at", "lot_last_seen_at", "raw"}
                        }
                        for role in lot_roles
                    ],
                    "_sort_first_seen": first_seen,
                    "_sort_deadline": chosen_deadline,
                }
            )

        lots.sort(
            key=lambda lot: (
                lot["_sort_first_seen"] or datetime.min.replace(tzinfo=timezone.utc),
                lot["lot_no"],
            ),
            reverse=True,
        )
        return lots

    @classmethod
    def search_lots(
        cls,
        db: Session,
        lot_no: Optional[str] = None,
        country: Optional[str] = None,
        company: Optional[str] = None,
        skill: Optional[str] = None,
        currency: Optional[str] = None,
        agency: Optional[str] = None,
        page: int = 1,
        page_size: int = 12,
        quick_filter: str = "all",
        as_of: Optional[datetime] = None,
    ) -> dict[str, Any]:
        if page < 1 or page_size < 1 or page_size > 50:
            raise ValueError("Invalid DOFE page values.")
        if quick_filter.startswith("interviews"):
            from app.services.dofe_interview_service import search_interviews
            return search_interviews(db, as_of=as_of, page=page, page_size=page_size, lot_no=lot_no,
                                     quick_filter=quick_filter, country=country, company=company,
                                     skill=skill, currency=currency, agency=agency)
        if quick_filter not in QUICK_FILTERS:
            raise ValueError(f"Unsupported DOFE quick filter: {quick_filter}")
        available, roles, metadata = cls._latest_roles(db, as_of, require_evidence=quick_filter != "unknown")
        if not available:
            return {
                "db_available": False,
                "notice": "Verified DOFE deadline information is unavailable. Please try again later.",
                "items": [],
                "total": 0,
                "page": page,
                "page_size": page_size,
                **metadata,
            }

        effective_filter = "valid" if quick_filter == "all" else quick_filter
        as_of = _local_now(as_of)
        filtered = cls._filter_roles(
            roles,
            lot_no=lot_no,
            country=country,
            company=company,
            skill=skill,
            currency=currency,
            agency=agency,
            quick_filter=effective_filter,
            as_of=as_of,
        )
        lots = cls._group_lots(filtered, as_of)
        if effective_filter == "expired":
            lots.sort(key=lambda lot: (lot["_sort_deadline"], lot["lot_no"]), reverse=True)
        total = len(lots)
        page = min(page, max(1, (total + page_size - 1) // page_size))
        start = (page - 1) * page_size
        return {
            "db_available": True,
            "items": [
                {key: value for key, value in lot.items() if not key.startswith("_")}
                for lot in lots[start:start + page_size]
            ],
            "total": total,
            "total_roles": len(filtered),
            "page": page,
            "page_size": page_size,
            "search_type": effective_filter,
            "filters": {key: value for key, value in {
                "lot_no": lot_no, "country": country, "company": company, "skill": skill,
                "currency": currency, "agency": agency, "quick_filter": effective_filter,
            }.items() if value},
            "sort": "deadline_desc" if effective_filter == "expired" else "discovery_desc",
            "scope": "authenticated_archive" if effective_filter in {"expired", "unknown"} else "public_deadline_eligible",
            "date_basis": "Confirmed application deadline, Asia/Kathmandu",
            "checked_at": as_of.isoformat(),
            "refresh_at": _refresh_at(roles, as_of),
        }

    @classmethod
    def get_lot_detail(
        cls, db: Session, lot_no: str, as_of: Optional[datetime] = None
    ) -> dict[str, Any]:
        normalized = normalize_lot_number(lot_no)
        if not normalized:
            return {"found": False, "db_available": True}
        result = cls.search_lots(db, lot_no=normalized, quick_filter="valid", as_of=as_of)
        if not result["items"]:
            return {"found": False, "db_available": result["db_available"], "lot_no": normalized}
        return {**result["items"][0], "refresh_at": result["refresh_at"], "checked_at": result["checked_at"]}

    @classmethod
    def get_record_counts(
        cls, db: Session, as_of: Optional[datetime] = None
    ) -> dict[str, Any]:
        available, roles, metadata = cls._latest_roles(db, as_of)
        if not available:
            return {"db_available": False, **metadata}

        lot_states: dict[str, str] = {}
        role_counts = {"valid": 0, "expired": 0, "unknown": 0, "closed": 0}
        for role in roles:
            role_counts[role["deadline_status"]] += 1
            lot_states[role["lot_no"]] = role["lot_deadline_status"]

        lot_counts = {"valid": 0, "expired": 0, "unknown": 0, "closed": 0}
        for state in lot_states.values():
            lot_counts[state] += 1

        discoverable = cls._filter_roles(roles, quick_filter="latest", as_of=as_of)
        added_today = cls._filter_roles(
            roles, quick_filter="added_today", as_of=as_of
        )
        current = cls._filter_roles(roles, quick_filter="valid", as_of=as_of)
        return {
            "db_available": True,
            "checked_at": _local_now(as_of).isoformat(),
            "total_collected_rows": metadata["observations"],
            "collected_today_lots": len({r["lot_no"] for r in roles if r["lot_last_seen_at"]
                                        and _local_now(r["lot_last_seen_at"]).date() == _local_now(as_of).date()}),
            "first_discovered_today_lots": len({r["lot_no"] for r in roles if r["lot_first_seen_at"]
                                        and _local_now(r["lot_first_seen_at"]).date() == _local_now(as_of).date()}),
            "latest_role_records": len(roles),
            "total_lots": len(lot_states),
            "roles_by_deadline_status": role_counts,
            "lots_by_deadline_status": lot_counts,
            "discoverable_lots": len(cls._group_lots(discoverable, as_of)),
            "added_today_lots": len(cls._group_lots(added_today, as_of)),
            "verified_current_lots": len(cls._group_lots(current, as_of)),
            "exclusions": metadata["exclusions"],
        }

    @classmethod
    def get_search_options(cls, db: Session, as_of: Optional[datetime] = None) -> dict[str, Any]:
        available, roles, metadata = cls._latest_roles(db, as_of, require_evidence=True)
        if not available:
            return {
                "db_available": False,
                "countries": [],
                "roles": [],
                "families": [],
                **metadata,
            }

        countries_by_key: dict[str, str] = {}
        as_of = _local_now(as_of)
        suggestion_roles = cls._filter_roles(roles, quick_filter="valid", as_of=as_of)
        role_names = sorted({role["skill_name"] for role in suggestion_roles if role.get("skill_name")}, key=str.casefold)
        for role in suggestion_roles:
            country = str(role.get("country_name") or "").strip()
            if country:
                countries_by_key.setdefault(_country_key(country), country)
        families = []
        for key, family in OCCUPATION_FAMILIES.items():
            suggestions = [
                role_name
                for role_name in role_names
                if any(_normal_text(term) in _normal_text(role_name) for term in family["roles"])
            ]
            if suggestions:
                families.append({"key": key, "label": family["label"], "roles": suggestions})
        return {
            "db_available": True,
            "countries": sorted(countries_by_key.values(), key=str.casefold),
            "interviews_available": metadata.get("interviews_available", False),
            "roles": role_names,
            "families": families,
            "refresh_at": _refresh_at(roles, as_of),
            "checked_at": as_of.isoformat(),
        }
