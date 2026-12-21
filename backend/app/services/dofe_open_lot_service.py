import hashlib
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
QUICK_FILTERS = {
    "all",
    "valid",
    "expired",
    "latest",
    "added_today",
    "unknown",
    "reference",
    "published_today",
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
    """Parse the collected DOFE deadLineDate format, treating its local wall time as Nepal time."""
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
        try:
            parsed = datetime.fromisoformat(raw.replace("Z", "+00:00"))
        except ValueError:
            return None
        if parsed.tzinfo is None:
            parsed = parsed.replace(tzinfo=NEPAL_TZ)
        else:
            parsed = parsed.astimezone(NEPAL_TZ)
        if len(raw) == 10:
            parsed = parsed.replace(hour=23, minute=59, second=59, microsecond=999999)
        return parsed

    if raw.count("/") == 2 and len(raw.split("/")[2].split(" ")[0]) == 4 and len(raw.split()) == 1:
        parsed = parsed.replace(hour=23, minute=59, second=59, microsecond=999999)
    return parsed.replace(tzinfo=NEPAL_TZ)


def normalize_lot_number(value: str) -> str:
    nepali_digits = str.maketrans("०१२३४५६७८९", "0123456789")
    return value.translate(nepali_digits).strip()


def _normal_text(value: Any) -> str:
    value = re.sub(r"[^\w\s]", " ", str(value or "").casefold())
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


def _status_is_closed(raw: dict[str, Any]) -> bool:
    closed_terms = ("closed", "expired", "cancelled", "canceled", "withdrawn", "rejected", "inactive", "अमान्य")
    status_keys = {"jobstatus", "lotstatus"}
    for key, value in raw.items():
        normalized_key = re.sub(r"[^a-z]", "", str(key).casefold())
        if normalized_key in status_keys and _normal_text(value) in closed_terms:
            return True
        if normalized_key == "isopen" and value is False:
            return True
    return False


def _official_status(raw: dict[str, Any]) -> Optional[str]:
    status_keys = {"jobstatus", "lotstatus"}
    open_terms = {"open", "active", "available", "प्रकाशित", "खुला"}
    closed_terms = {"closed", "expired", "cancelled", "canceled", "withdrawn", "inactive", "बन्द"}
    for key, value in raw.items():
        normalized_key = re.sub(r"[^a-z]", "", str(key).casefold())
        normalized_value = _normal_text(value)
        if normalized_key in status_keys:
            if normalized_value in open_terms:
                return "open"
            if normalized_value in closed_terms:
                return "closed"
        if normalized_key == "isopen" and isinstance(value, bool):
            return "open" if value else "closed"
    return None


def _deadline_conflicts_with_source_label(
    deadline: datetime,
    label: Any,
    observed_at: Optional[datetime],
) -> bool:
    """Reject absolute dates that contradict the source's relative countdown."""
    if not isinstance(label, str) or not isinstance(observed_at, datetime):
        return False
    normalized = _normal_text(label)
    if normalized == "today":
        expected_date = _local_now(observed_at).date()
    else:
        match = re.fullmatch(r"(\d+)\s+days?", normalized)
        if not match:
            return False
        expected_date = _local_now(observed_at).date() + timedelta(days=int(match.group(1)))
    return abs((deadline.astimezone(NEPAL_TZ).date() - expected_date).days) > 1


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
    return deadline.astimezone(NEPAL_TZ) == expected.astimezone(NEPAL_TZ)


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
        cls, db: Session, as_of: Optional[datetime] = None
    ) -> tuple[bool, list[dict[str, Any]], dict[str, Any]]:
        schema_cols = DofeReferenceService.inspect_schema_columns(db)
        columns = set(schema_cols.get("dofe_lots", []))
        if "dofe_lots" not in schema_cols:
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
        if "lot_no" not in selected or "skill_name" not in selected:
            return False, [], {"missing_lot_columns": True}

        try:
            rows = db.execute(
                text(f"SELECT {', '.join(selected)} FROM public.dofe_lots")
            ).mappings().all()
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
        if {"lot_no", "approved_date_text"}.issubset(reference_columns):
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
                        f"WHERE approved_date_text IS NOT NULL{order_by}"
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

            title = str(row.get("skill_name") or "").strip()
            identity = _role_identity(title)
            raw = _parse_json_field(row.get("raw_json"))
            raw = raw if isinstance(raw, dict) else {}
            reference_detail = reference_details_by_role.get(
                (lot_no, identity), reference_details_by_lot.get(lot_no, {})
            )
            for source_field, target_field in (
                ("approved_date_text", "approved_date_text"),
                ("recruitment_agency", "recruitment_agency"),
                ("source_url", "source_url"),
                ("source_accessed_at", "source_detail_accessed_at"),
                ("employer_name", "employer_name"),
                ("country", "country"),
                ("salary_text", "salary_text"),
                ("currency", "currency"),
            ):
                if reference_detail.get(source_field) not in (None, ""):
                    raw.setdefault(target_field, reference_detail[source_field])
            key = (lot_no, identity)
            if isinstance(first_seen, datetime):
                first_seen_by_role[key] = min(first_seen_by_role.get(key, first_seen), first_seen)
            previous = latest_by_role.get(key)
            current_seen = last_seen or datetime.min.replace(tzinfo=timezone.utc)
            previous_seen = (previous or {}).get("_last_seen_at") or datetime.min.replace(tzinfo=timezone.utc)
            if previous is None or current_seen >= previous_seen:
                merged = dict(raw)
                merged.update({name: row.get(name) for name in selected if row.get(name) is not None})
                latest_by_role[key] = {
                    "lot_no": lot_no,
                    "title": title,
                    "raw": merged,
                    "_first_seen_at": first_seen,
                    "_last_seen_at": last_seen,
                }

        current_roles = []
        for (lot_no, _), row in latest_by_role.items():
            deadline_raw = row["raw"].get("deadline_date_text")
            deadline = parse_deadline(deadline_raw)
            observed_at = row["_last_seen_at"] or row["_first_seen_at"]
            deadline_label = row["raw"].get("deadline_label")
            source_conflict = bool(
                deadline
                and _deadline_conflicts_with_source_label(deadline, deadline_label, observed_at)
            )
            official_status = _official_status(row["raw"])
            is_closed = _status_is_closed(row["raw"])
            approval_date = next(
                (
                    value
                    for key, value in row["raw"].items()
                    if re.sub(r"[^a-z]", "", str(key).casefold())
                    in {"approveddate", "approveddatetext", "approvaldate"}
                    and value not in (None, "")
                ),
                None,
            )
            approval_window_match = _deadline_matches_approval_validity_window(
                deadline, approval_date
            )
            deadline_status, deadline_status_reason = _classify_deadline(
                deadline, deadline_label, observed_at, now, approval_date
            )
            if approval_window_match:
                exclusions["approval_validity_window_match"] += 1
            if deadline_status == "unknown":
                exclusions["unknown_deadline"] += 1
                if source_conflict:
                    exclusions["conflicting_source_date"] += 1
            elif deadline_status == "expired":
                exclusions["expired"] += 1
            if is_closed:
                exclusions["officially_closed"] += 1

            job = _normalize_job_entry(lot_no, row["raw"], 0)
            skill_name = job["skill_name"]
            job["job_key"] = _stable_job_key(
                lot_no,
                skill_name,
                job.get("company_name"),
                job.get("country_name"),
                job.get("salary_text"),
                job.get("currency"),
            )
            job["deadline_at"] = (
                deadline.isoformat() if deadline and deadline_status in ("valid", "expired") else None
            )
            job["deadline_date_text"] = str(deadline_raw) if deadline_raw is not None else None
            job["reported_deadline_date_text"] = str(deadline_raw) if deadline_raw is not None else None
            job["approval_date_text"] = str(approval_date) if approval_date is not None else None
            job["source_detail_accessed_at"] = row["raw"].get("source_detail_accessed_at")
            job["deadline_status"] = deadline_status
            job["deadline_status_reason"] = deadline_status_reason
            job["official_status"] = official_status
            job["official_status_verified"] = official_status is not None
            job["recruitment_status"] = official_status or "unknown"
            job["source_url"] = (
                row["raw"].get("source_url")
                or row["raw"].get("sourceUrl")
                or DOFE_DETAIL_URL_TEMPLATE.format(lot_no=lot_no)
            )
            role_first_seen = first_seen_by_role.get((lot_no, _role_identity(row["title"])), row["_first_seen_at"])
            job["first_seen_at"] = role_first_seen.isoformat() if role_first_seen else None
            job["last_seen_at"] = row["_last_seen_at"].isoformat() if row["_last_seen_at"] else None
            current_roles.append(
                {
                    **job,
                    "first_seen_at": row["_first_seen_at"],
                    "last_seen_at": row["_last_seen_at"],
                    "deadline_datetime": deadline,
                    "deadline_label": deadline_label,
                    "deadline_source_conflict": source_conflict,
                    "is_officially_closed": is_closed,
                    "lot_first_seen_at": first_seen_by_lot.get(lot_no),
                    "lot_last_seen_at": last_seen_by_lot.get(lot_no),
                }
            )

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
            if wanted_country and wanted_country not in role_country and role_country not in wanted_country:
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
            deadline_status = role.get("deadline_status", "valid" if deadline else "unknown")
            lot_status = role.get("lot_deadline_status", deadline_status)
            is_closed = role.get("is_officially_closed", False)
            if quick_filter in ("all", "valid", "latest", "added_today", "closing_today", "closing_tomorrow"):
                if quick_filter in ("all", "valid", "closing_today", "closing_tomorrow"):
                    if deadline_status != "valid" or is_closed:
                        continue
                elif lot_status == "expired" or deadline_status == "expired" or is_closed:
                    continue
            elif quick_filter == "expired":
                if lot_status != "expired" or deadline_status != "expired":
                    continue
            elif quick_filter == "unknown":
                if deadline_status != "unknown":
                    continue
            elif quick_filter == "reference":
                pass
            elif quick_filter == "published_today":
                continue
            elif quick_filter not in QUICK_FILTERS:
                raise ValueError(f"Unsupported DOFE quick filter: {quick_filter}")

            first_seen = role.get("lot_first_seen_at")
            first_seen_local = _local_now(first_seen) if isinstance(first_seen, datetime) else None
            if quick_filter == "added_today" and (
                first_seen_local is None or first_seen_local.date() != now.date()
            ):
                continue
            if quick_filter in ("closing_today", "closing_tomorrow"):
                if deadline is None:
                    continue
                local_deadline = deadline.astimezone(NEPAL_TZ)
                if quick_filter == "closing_today" and (
                    local_deadline.date() != now.date() or deadline <= now
                ):
                    continue
                if quick_filter == "closing_tomorrow" and (
                    (local_deadline.date() - now.date()).days != 1
                ):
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
            deadlines = [
                role["deadline_datetime"]
                for role in lot_roles
                if role.get("deadline_datetime")
                and role.get("deadline_status") in ("valid", "expired")
            ]
            representative = lot_roles[0]
            lot_status = lot_roles[0].get("lot_deadline_status", lot_roles[0].get("deadline_status", "unknown"))
            recruitment_states = {
                role.get("official_status")
                for role in lot_roles
                if role.get("official_status") in ("open", "closed")
            }
            if recruitment_states == {"open", "closed"}:
                recruitment_status = "mixed"
            elif "closed" in recruitment_states:
                recruitment_status = "closed"
            elif "open" in recruitment_states:
                recruitment_status = "open"
            else:
                recruitment_status = "unknown"
            sort_seen = min(
                (role["lot_first_seen_at"] for role in lot_roles if role.get("lot_first_seen_at")),
                default=None,
            )
            chosen_deadline = (
                min(
                    (
                        role["deadline_datetime"]
                        for role in lot_roles
                        if role.get("deadline_status") == "valid"
                        and role.get("deadline_datetime") is not None
                    ),
                    default=None,
                )
                if lot_status == "valid"
                else max(deadlines) if lot_status == "expired" and deadlines else None
            )
            lots.append(
                {
                    "found": True,
                    "db_available": True,
                    "lot_no": lot_no,
                    "company_name": representative.get("company_name"),
                    "country_name": representative.get("country_name"),
                    "recruitment_agency": representative.get("recruitment_agency"),
                    "source_url": representative.get("source_url") or DOFE_DETAIL_URL_TEMPLATE.format(lot_no=lot_no),
                    "deadline_at": chosen_deadline.isoformat() if chosen_deadline else None,
                    "deadline_date_text": chosen_deadline.astimezone(NEPAL_TZ).strftime("%Y-%m-%d %H:%M %Z") if chosen_deadline else None,
                    "reported_deadline_date_text": representative.get("reported_deadline_date_text"),
                    "deadline_label": representative.get("deadline_label"),
                    "approval_date_text": representative.get("approval_date_text"),
                    "deadline_basis": "Collected DOFE deadLineDate; source-label conflicts are classified as unknown.",
                    "deadline_status": lot_status,
                    "status_label": {"valid": "Confirmed remaining deadline", "expired": "Confirmed expired", "unknown": "Deadline unverified"}.get(lot_status, "Deadline unverified"),
                    "recruitment_status": recruitment_status,
                    "availability_status": (
                        "confirmed_current"
                        if lot_status == "valid" and recruitment_status != "closed"
                        else "expired"
                        if lot_status == "expired"
                        else "not_available"
                        if recruitment_status == "closed"
                        else "not_verified"
                    ),
                    "date_basis": "Earliest recorded first_seen_at for the lot",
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
                    "_sort_first_seen": sort_seen or first_seen,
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
        if quick_filter not in QUICK_FILTERS:
            raise ValueError(f"Unsupported DOFE quick filter: {quick_filter}")
        available, roles, metadata = cls._latest_roles(db, as_of)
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

        effective_filter = (
            "reference"
            if lot_no and quick_filter in ("all", "reference")
            else "valid"
            if quick_filter == "all"
            else quick_filter
        )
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
        if effective_filter in ("latest", "added_today", "reference"):
            lots.sort(key=lambda lot: (lot["_sort_first_seen"] or datetime.min.replace(tzinfo=timezone.utc), lot["lot_no"]), reverse=True)
        elif effective_filter == "expired":
            lots.sort(key=lambda lot: (lot["_sort_deadline"] or datetime.min.replace(tzinfo=timezone.utc), lot["lot_no"]), reverse=True)
        else:
            lots.sort(key=lambda lot: (lot["_sort_deadline"] or datetime.max.replace(tzinfo=timezone.utc), lot["lot_no"]))
        total = len(lots)
        total_roles = len(filtered)
        role_status_counts = {"valid": 0, "expired": 0, "unknown": 0}
        lot_statuses: dict[str, str] = {}
        for role in roles:
            role_status_counts[role["deadline_status"]] += 1
            lot_statuses[role["lot_no"]] = role["lot_deadline_status"]
        lot_status_counts = {"valid": 0, "expired": 0, "unknown": 0}
        for state in lot_statuses.values():
            lot_status_counts[state] += 1
        start = (page - 1) * page_size
        items = [{key: value for key, value in lot.items() if not key.startswith("_")} for lot in lots[start : start + page_size]]
        recent_fallback = None
        if total == 0 and effective_filter in (
            "valid",
            "closing_today",
            "closing_tomorrow",
        ):
            recent_roles = cls._filter_roles(
                roles,
                lot_no=lot_no,
                country=country,
                company=company,
                skill=skill,
                currency=currency,
                agency=agency,
                quick_filter="latest",
                as_of=as_of,
            )
            recent_lots = cls._group_lots(recent_roles, as_of)
            recent_fallback = {
                "search_type": "latest",
                "notice": (
                    "These are recently discovered references, not confirmed available vacancies."
                ),
                "total": len(recent_lots),
                "page": 1,
                "page_size": min(6, max(page_size, 1)),
                "items": [
                    {
                        key: value
                        for key, value in lot.items()
                        if not key.startswith("_")
                    }
                    for lot in recent_lots[: min(6, max(page_size, 1))]
                ],
            }
        return {
            "db_available": True,
            "notice": None,
            "items": items,
            "total": total,
            "page": page,
            "page_size": page_size,
            "total_roles": total_roles,
            "collection_counts": {
                "latest_role_records": len(roles),
                "distinct_lots": len(lot_statuses),
                "roles_by_deadline_status": role_status_counts,
                "lots_by_deadline_status": lot_status_counts,
            },
            "recent_fallback": recent_fallback,
            "search_type": effective_filter,
            "filters": {
                key: value
                for key, value in {
                    "lot_no": lot_no,
                    "country": country,
                    "company": company,
                    "skill": skill,
                    "currency": currency,
                    "agency": agency,
                    "quick_filter": effective_filter,
                }.items()
                if value
            },
            "sort": (
                "discovery_desc"
                if effective_filter in ("latest", "added_today", "reference")
                else "deadline_desc"
                if effective_filter == "expired"
                else "deadline_asc"
            ),
            "scope": (
                "authenticated_archive"
                if effective_filter == "expired"
                else "historical_reference_lookup"
                if effective_filter == "reference"
                else "public_deadline_eligible"
                if effective_filter in ("valid", "closing_today", "closing_tomorrow", "all")
                else "public_reference_discovery"
            ),
            "date_basis": "public.dofe_lots.deadline_date_text; relative source-label mismatch is unknown",
            "checked_at": _local_now(as_of).isoformat(),
            "eligibility": {
                "deadline_source": "public.dofe_lots.deadline_date_text (source JSON: deadLineDate)",
                "newness_source": "earliest public.dofe_lots.first_seen_at for the lot",
                "status_verified": metadata["status_source_available"],
                "notice": "Collected references are not proof of current recruitment availability. Only a verified remaining application deadline is marked current; conflicting deadline evidence remains unverified.",
                "exclusions": metadata["exclusions"],
            },
        }

    @classmethod
    def get_lot_detail(
        cls, db: Session, lot_no: str, include_raw: bool = False, as_of: Optional[datetime] = None
    ) -> dict[str, Any]:
        normalized = normalize_lot_number(lot_no)
        available, roles, metadata = cls._latest_roles(db, as_of)
        if not available:
            return {
                "found": False,
                "db_available": False,
                "lot_no": normalized,
                "notice": "Verified DOFE deadline information is unavailable. Please try again later.",
            }

        detail = DofeReferenceService.get_lot_detail(
            db, normalized, include_raw=include_raw
        )
        if not detail.get("found"):
            return detail

        collected_roles = [role for role in roles if role["lot_no"] == normalized]
        grouped = cls._group_lots(collected_roles, as_of)
        lot_status = (
            grouped[0]["deadline_status"] if grouped else "unknown"
        )
        role_by_skill: dict[str, dict[str, Any]] = {}
        for role in collected_roles:
            role_by_skill.setdefault(_role_identity(role["skill_name"]), role)
        detail["deadline_status"] = lot_status
        detail["availability_status"] = (
            grouped[0]["availability_status"] if grouped else "not_verified"
        )
        detail["status_label"] = (
            grouped[0]["status_label"] if grouped else "Deadline unverified"
        )
        detail["deadline_at"] = grouped[0]["deadline_at"] if grouped else None
        detail["deadline_date_text"] = (
            grouped[0]["deadline_date_text"] if grouped else None
        )
        detail["reported_deadline_date_text"] = (
            (grouped[0]["reported_deadline_date_text"] if grouped else None)
            or detail.get("deadline_date_text")
        )
        detail["deadline_label"] = (
            (grouped[0]["deadline_label"] if grouped else None)
            or detail.get("deadline_label")
        )
        detail["first_seen_at"] = (
            grouped[0]["first_seen_at"] if grouped else detail.get("retrieved_at")
        )
        detail["retrieved_at"] = (
            grouped[0]["retrieved_at"] if grouped else detail.get("retrieved_at")
        )
        detail["last_checked_at"] = detail["retrieved_at"]
        detail["eligibility"] = {
            "deadline_source": "Collected deadLineDate; source-label conflicts are unverified.",
            "newness_source": "Earliest public.dofe_lots.first_seen_at for the lot",
            "status_verified": metadata["status_source_available"],
            "notice": (
                "This is a historical reference snapshot, not proof of an available vacancy. "
                "Only a verified remaining application deadline is eligible for current selection."
            ),
            "exclusions": metadata["exclusions"],
        }
        for job in detail.get("jobs", []):
            source_role = role_by_skill.get(_role_identity(job.get("skill_name", "")))
            if source_role:
                job.update(
                    {
                        "deadline_at": source_role["deadline_at"],
                        "deadline_date_text": source_role["deadline_date_text"],
                        "reported_deadline_date_text": source_role["reported_deadline_date_text"],
                        "deadline_label": source_role["deadline_label"],
                        "deadline_status": source_role["deadline_status"],
                        "deadline_status_reason": source_role["deadline_status_reason"],
                        "approval_date_text": job.get("approval_date_text")
                        or source_role["approval_date_text"],
                        "official_status": source_role["official_status"],
                        "is_officially_closed": source_role["is_officially_closed"],
                        "first_seen_at": source_role["first_seen_at"],
                        "last_seen_at": source_role["last_seen_at"],
                    }
                )
            else:
                job.update(
                    {
                        "deadline_at": None,
                        "deadline_status": "unknown",
                        "deadline_status_reason": "missing_collected_deadline",
                        "official_status": "unknown",
                        "is_officially_closed": False,
                    }
                )
        return detail

    @classmethod
    def get_record_counts(
        cls, db: Session, as_of: Optional[datetime] = None
    ) -> dict[str, Any]:
        available, roles, metadata = cls._latest_roles(db, as_of)
        if not available:
            return {"db_available": False, **metadata}

        try:
            total_collected_rows = int(
                db.execute(
                    text("SELECT COUNT(*) FROM public.dofe_lots")
                ).scalar()
                or 0
            )
        except SQLAlchemyError as exc:
            logger.warning(
                "DOFE collection count query failed (%s).", type(exc).__name__
            )
            return {"db_available": False, "query_failed": True}

        lot_states: dict[str, str] = {}
        role_counts = {"valid": 0, "expired": 0, "unknown": 0}
        for role in roles:
            role_counts[role["deadline_status"]] += 1
            lot_states[role["lot_no"]] = role["lot_deadline_status"]

        lot_counts = {"valid": 0, "expired": 0, "unknown": 0}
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
            "total_collected_rows": total_collected_rows,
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
        available, roles, metadata = cls._latest_roles(db, as_of)
        if not available:
            return {
                "db_available": False,
                "countries": [],
                "roles": [],
                "families": [],
                **metadata,
            }

        countries_by_key: dict[str, str] = {}
        suggestion_roles = roles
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
            "roles": role_names,
            "families": families,
            "eligibility": {
                "status_verified": metadata["status_source_available"],
                "notice": "Country and occupation suggestions are drawn from collected references, including records with unverified deadlines.",
            },
        }
