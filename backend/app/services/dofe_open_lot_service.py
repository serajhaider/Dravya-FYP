import hashlib
import logging
import re
from datetime import datetime, timezone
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
    status_keys = {"status", "jobstatus", "lotstatus", "approvalstatus", "recordstatus"}
    for key, value in raw.items():
        normalized_key = re.sub(r"[^a-z]", "", str(key).casefold())
        if normalized_key in status_keys and _normal_text(value) in closed_terms:
            return True
        if normalized_key in {"isopen", "active", "isactive"} and value is False:
            return True
    return False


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
    """Read-only, deadline-filtered views of collected DOFE job roles."""

    @classmethod
    def _latest_roles(
        cls, db: Session, as_of: Optional[datetime] = None
    ) -> tuple[bool, list[dict[str, Any]], dict[str, Any]]:
        schema_cols = DofeReferenceService.inspect_schema_columns(db)
        columns = set(schema_cols.get("dofe_lots", []))
        if "dofe_lots" not in schema_cols or "deadline_date_text" not in columns:
            return False, [], {"missing_deadline_source": True}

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
                "deadline_date_text",
                "first_seen_at",
                "last_seen_at",
                "raw_json",
            )
            if column in columns
        ]
        if "lot_no" not in selected or "skill_name" not in selected:
            return False, [], {"missing_deadline_source": True}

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
        exclusions = {"expired": 0, "missing_or_invalid_deadline": 0, "closed_status": 0}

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
            raw = _parse_json_field(row.get("raw_json"))
            raw = raw if isinstance(raw, dict) else {}
            identity = _role_identity(title)
            key = (lot_no, identity)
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

        eligible_roles = []
        for (lot_no, _), row in latest_by_role.items():
            deadline_raw = row["raw"].get("deadline_date_text")
            deadline = parse_deadline(deadline_raw)
            if deadline is None:
                exclusions["missing_or_invalid_deadline"] += 1
                continue
            if deadline <= now:
                exclusions["expired"] += 1
                continue
            if _status_is_closed(row["raw"]):
                exclusions["closed_status"] += 1
                continue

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
            job["deadline_at"] = deadline.isoformat()
            job["deadline_date_text"] = str(deadline_raw)
            job["first_seen_at"] = row["_first_seen_at"].isoformat() if row["_first_seen_at"] else None
            job["last_seen_at"] = row["_last_seen_at"].isoformat() if row["_last_seen_at"] else None
            job["status_verified"] = any(
                re.sub(r"[^a-z]", "", str(k).casefold()) in {"status", "jobstatus", "lotstatus", "approvalstatus", "recordstatus"}
                for k in row["raw"]
            )
            eligible_roles.append(
                {
                    **job,
                    "first_seen_at": row["_first_seen_at"],
                    "last_seen_at": row["_last_seen_at"],
                    "deadline_datetime": deadline,
                    "lot_first_seen_at": first_seen_by_lot.get(lot_no),
                    "lot_last_seen_at": last_seen_by_lot.get(lot_no),
                }
            )

        logger.debug("DOFE deadline eligibility exclusions: %s", exclusions)
        return True, eligible_roles, {
            "exclusions": exclusions,
            "status_source_available": any(role["status_verified"] for role in eligible_roles),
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
            if normalized_lot and normalized_lot.casefold() not in role["lot_no"].casefold():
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

            deadline = role["deadline_datetime"]
            local_deadline = deadline.astimezone(NEPAL_TZ)
            first_seen = role.get("lot_first_seen_at")
            first_seen_local = _local_now(first_seen) if isinstance(first_seen, datetime) else None
            if quick_filter == "added_today" and (
                first_seen_local is None or first_seen_local.date() != now.date()
            ):
                continue
            if quick_filter == "closing_today" and local_deadline.date() != now.date():
                continue
            if quick_filter == "closing_tomorrow" and (local_deadline.date() - now.date()).days != 1:
                continue
            matched.append(role)
        return matched

    @classmethod
    def _group_lots(cls, roles: list[dict[str, Any]]) -> list[dict[str, Any]]:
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
            deadlines = [role["deadline_datetime"] for role in lot_roles]
            representative = lot_roles[0]
            lots.append(
                {
                    "found": True,
                    "db_available": True,
                    "lot_no": lot_no,
                    "company_name": representative.get("company_name"),
                    "country_name": representative.get("country_name"),
                    "recruitment_agency": representative.get("recruitment_agency"),
                    "source_url": representative.get("source_url") or DOFE_DETAIL_URL_TEMPLATE.format(lot_no=lot_no),
                    "deadline_at": min(deadlines).isoformat(),
                    "deadline_date_text": min(deadlines).astimezone(NEPAL_TZ).strftime("%Y-%m-%d %H:%M %Z"),
                    "deadline_basis": "Collected DOFE deadLineDate. The source does not provide a current open/closed status.",
                    "first_seen_at": first_seen.isoformat() if first_seen else None,
                    "retrieved_at": last_seen.isoformat() if last_seen else None,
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

        filtered = cls._filter_roles(
            roles,
            lot_no=lot_no,
            country=country,
            company=company,
            skill=skill,
            currency=currency,
            agency=agency,
            quick_filter=quick_filter,
            as_of=as_of,
        )
        lots = cls._group_lots(filtered)
        total = len(lots)
        start = (page - 1) * page_size
        items = [{key: value for key, value in lot.items() if not key.startswith("_")} for lot in lots[start : start + page_size]]
        return {
            "db_available": True,
            "notice": None,
            "items": items,
            "total": total,
            "page": page,
            "page_size": page_size,
            "eligibility": {
                "deadline_source": "public.dofe_lots.deadline_date_text (source JSON: deadLineDate)",
                "newness_source": "earliest public.dofe_lots.first_seen_at for the lot",
                "status_verified": metadata["status_source_available"],
                "notice": "Only collected deadlines are available; the DOFE collection does not include current open/closed status. Confirm on the official portal.",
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

        lot_roles = [role for role in roles if role["lot_no"] == normalized]
        if not lot_roles:
            all_rows_exist = False
            try:
                all_rows_exist = bool(
                    db.execute(
                        text("SELECT 1 FROM public.dofe_lots WHERE CAST(lot_no AS TEXT) = :lot_no LIMIT 1"),
                        {"lot_no": normalized},
                    ).first()
                )
            except SQLAlchemyError:
                pass
            notice = (
                "This lot is past its collected deadline or has no verifiable deadline. Confirm current status on the official DOFE portal."
                if all_rows_exist
                else f"No collected DOFE record was found for lot {normalized}."
            )
            return {"found": False, "db_available": True, "lot_no": normalized, "notice": notice}

        detail = cls._group_lots(lot_roles)[0]
        detail.pop("_sort_first_seen", None)
        detail["eligibility"] = {
            "deadline_source": "public.dofe_lots.deadline_date_text (source JSON: deadLineDate)",
            "newness_source": "earliest public.dofe_lots.first_seen_at for the lot",
            "status_verified": metadata["status_source_available"],
            "notice": "The collection does not include current DOFE open/closed status. Confirm on the official portal.",
            "exclusions": metadata["exclusions"],
        }
        if include_raw:
            detail["jobs"] = lot_roles
        return detail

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
        role_names = sorted({role["skill_name"] for role in roles if role.get("skill_name")}, key=str.casefold)
        for role in roles:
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
                "notice": "Country and occupation suggestions come only from roles with a collected, unexpired deadline.",
            },
        }
