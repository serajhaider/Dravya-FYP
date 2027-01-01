from datetime import datetime, timezone
import json
from typing import Any, Optional

from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError
from sqlalchemy.orm import Session


DOFE_DETAIL_URL_TEMPLATE = "https://foreignjob.dofe.gov.np/Home/GetPrePermissionDetail?LotNo={lot_no}"


def _parse_json_field(value: Any) -> Any:
    if value is None:
        return None
    if isinstance(value, (dict, list)):
        return value
    if isinstance(value, str):
        try:
            return json.loads(value)
        except Exception:
            return None
    return None


def _compute_freshness(ts: Optional[datetime]) -> dict[str, Any]:
    if ts is None:
        return {
            "status": "unknown",
            "days_old": None,
            "notice": "Retrieval timestamp unavailable. Verify directly on the official DOFE portal.",
        }
    aware_ts = ts if ts.tzinfo else ts.replace(tzinfo=timezone.utc)
    delta = datetime.now(timezone.utc) - aware_ts
    days = max(0, delta.days)
    if days == 0:
        notice = "Collected today from official DOFE records. Always confirm current open status on DOFE."
        status = "recent"
    elif days <= 7:
        notice = f"Last retrieved {days} day(s) ago. Historical snapshot — verify whether this lot remains open."
        status = "aging"
    else:
        notice = f"Last retrieved {days} day(s) ago. This reference snapshot may be outdated; verify directly on DOFE."
        status = "stale"
    return {"status": status, "days_old": days, "notice": notice}


def _pick_first(record: dict[str, Any], *keys: str) -> Any:
    lower_map = {str(k).lower(): v for k, v in record.items()}
    for key in keys:
        val = record.get(key)
        if val is not None and str(val).strip() != "":
            return val
        lval = lower_map.get(key.lower())
        if lval is not None and str(lval).strip() != "":
            return lval
    return None


def _normalize_job_entry(lot_no: str, raw_entry: dict[str, Any], index: int) -> dict[str, Any]:
    skill_name = _pick_first(
        raw_entry,
        "skill_name",
        "SkillName",
        "job_title",
        "position",
        "trade",
        "Skill",
    ) or f"Position #{index + 1}"
    salary = _pick_first(raw_entry, "salary_text", "Salary", "salary", "MonthlySalary", "salary_amount")
    currency = _pick_first(raw_entry, "currency", "Currency", "salary_currency")
    male_count = _pick_first(raw_entry, "approved_men", "approved_male", "Male", "male_count", "ReqMale")
    female_count = _pick_first(raw_entry, "approved_women", "approved_female", "Female", "female_count", "ReqFemale")
    contract_period = _pick_first(
        raw_entry, "contract_period_years", "contract_period", "ContractPeriod", "contract_duration", "Period"
    )
    accommodation = _pick_first(raw_entry, "accommodation", "Accommodation", "FacilitiesAccommodation")
    food = _pick_first(raw_entry, "food_facility", "food", "Food", "FacilitiesFood")
    working_hours = _pick_first(raw_entry, "working_hours", "WorkingHours", "HoursPerDay")
    overtime = _pick_first(raw_entry, "overtime", "Overtime", "OT")
    service_charge = _pick_first(
        raw_entry, "service_charge_text", "service_charge", "ServiceCharge", "RecruitmentCharge", "Fee"
    )
    company_name = _pick_first(raw_entry, "employer_name", "company_name", "CompanyName", "Employer")
    recruitment_agency = _pick_first(raw_entry, "recruitment_agency", "RaName", "RAName", "agency_name")
    country_name = _pick_first(raw_entry, "country", "country_name", "CountryName", "DestinationCountry")
    approved_date = _pick_first(raw_entry, "approved_date_text", "approvedDate", "approval_date")
    source_url = _pick_first(raw_entry, "source_url", "sourceUrl")

    job_key = f"{lot_no}::{index}::{str(skill_name)[:80]}"
    return {
        "job_key": job_key,
        "index": index,
        "lot_no": str(lot_no),
        "skill_name": str(skill_name),
        "salary_text": str(salary) if salary is not None else None,
        "currency": str(currency) if currency is not None else None,
        "approved_male": male_count,
        "approved_female": female_count,
        "contract_period": str(contract_period) if contract_period is not None else None,
        "accommodation": str(accommodation) if accommodation is not None else None,
        "food": str(food) if food is not None else None,
        "working_hours": str(working_hours) if working_hours is not None else None,
        "overtime": str(overtime) if overtime is not None else None,
        "service_charge": str(service_charge) if service_charge is not None else None,
        "company_name": str(company_name) if company_name is not None else None,
        "recruitment_agency": str(recruitment_agency) if recruitment_agency is not None else None,
        "country_name": str(country_name) if country_name is not None else None,
        "approval_date_text": str(approved_date) if approved_date is not None else None,
        "source_url": str(source_url) if source_url is not None else None,
        "raw": raw_entry,
    }


class DofeReferenceService:
    """
    Strictly read-only access layer for existing public.dofe_* PostgreSQL tables.
    Never modifies n8n operational tables or invents official DOFE records.
    """

    @staticmethod
    def inspect_schema_columns(db: Session) -> dict[str, list[str]]:
        try:
            rows = db.execute(
                text(
                    """
                    SELECT table_name, column_name
                    FROM information_schema.columns
                    WHERE table_schema = 'public' AND table_name LIKE 'dofe%'
                    ORDER BY table_name, ordinal_position
                    """
                )
            ).fetchall()
            result: dict[str, list[str]] = {}
            for table_name, col_name in rows:
                result.setdefault(table_name, []).append(col_name)
            return result
        except SQLAlchemyError:
            return {}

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
        page_size: int = 15,
    ) -> dict[str, Any]:
        schema_cols = cls.inspect_schema_columns(db)
        if "dofe_lots" not in schema_cols and "dofe_reference_snapshot" not in schema_cols:
            return {
                "db_available": False,
                "notice": "DOFE PostgreSQL reference tables are not currently reachable. Check DATABASE_URL / DOFE_READONLY_DATABASE_URL in backend/.env.",
                "items": [],
                "total": 0,
                "page": page,
                "page_size": page_size,
            }

        lots_cols = set(schema_cols.get("dofe_lots", []))
        snap_cols = set(schema_cols.get("dofe_reference_snapshot", []))
        has_lots = "dofe_lots" in schema_cols
        has_snap = "dofe_reference_snapshot" in schema_cols

        try:
            if has_lots:
                filters = ["1=1"]
                params: dict[str, Any] = {}
                if lot_no:
                    filters.append("CAST(l.lot_no AS TEXT) ILIKE :lot_no")
                    params["lot_no"] = f"%{lot_no.strip()}%"
                if country and "country_name" in lots_cols:
                    filters.append("l.country_name ILIKE :country")
                    params["country"] = f"%{country.strip()}%"
                if company and "company_name" in lots_cols:
                    filters.append("l.company_name ILIKE :company")
                    params["company"] = f"%{company.strip()}%"
                if skill and "skill_name" in lots_cols:
                    filters.append("l.skill_name ILIKE :skill")
                    params["skill"] = f"%{skill.strip()}%"
                if currency and "currency" in lots_cols:
                    filters.append("l.currency ILIKE :currency")
                    params["currency"] = f"%{currency.strip()}%"
                if agency:
                    filters.append("CAST(l.raw_json AS TEXT) ILIKE :agency")
                    params["agency"] = f"%{agency.strip()}%"

                where_sql = " AND ".join(filters)
                count_sql = f"SELECT COUNT(DISTINCT l.lot_no) FROM public.dofe_lots l WHERE {where_sql}"
                total = int(db.execute(text(count_sql), params).scalar() or 0)

                offset = (page - 1) * page_size
                params["limit"] = page_size
                params["offset"] = offset

                lot_rows = db.execute(
                    text(
                        f"""
                        SELECT l.lot_no, MAX(l.last_seen_at) AS last_seen_at
                        FROM public.dofe_lots l
                        WHERE {where_sql}
                        GROUP BY l.lot_no
                        ORDER BY MAX(l.last_seen_at) DESC NULLS LAST, l.lot_no DESC
                        LIMIT :limit OFFSET :offset
                        """
                    ),
                    params,
                ).fetchall()
                lot_numbers = [str(r[0]) for r in lot_rows]
            else:
                # Fallback if only dofe_reference_snapshot exists
                filters = ["1=1"]
                params = {}
                if lot_no:
                    filters.append("CAST(s.lot_no AS TEXT) ILIKE :lot_no")
                    params["lot_no"] = f"%{lot_no.strip()}%"
                where_sql = " AND ".join(filters)
                total = int(
                    db.execute(
                        text(f"SELECT COUNT(*) FROM public.dofe_reference_snapshot s WHERE {where_sql}"),
                        params,
                    ).scalar()
                    or 0
                )
                offset = (page - 1) * page_size
                params["limit"] = page_size
                params["offset"] = offset
                lot_rows = db.execute(
                    text(
                        f"""
                        SELECT s.lot_no, s.source_accessed_at
                        FROM public.dofe_reference_snapshot s
                        WHERE {where_sql}
                        ORDER BY s.source_accessed_at DESC NULLS LAST
                        LIMIT :limit OFFSET :offset
                        """
                    ),
                    params,
                ).fetchall()
                lot_numbers = [str(r[0]) for r in lot_rows]

            items = []
            for ln in lot_numbers:
                detail = cls.get_lot_detail(db, ln, include_raw=False, schema_cols=schema_cols)
                if detail and detail.get("found"):
                    items.append(detail)

            return {
                "db_available": True,
                "notice": None,
                "items": items,
                "total": total,
                "page": page,
                "page_size": page_size,
            }
        except SQLAlchemyError as exc:
            return {
                "db_available": False,
                "notice": f"Unable to query DOFE reference tables: {exc.__class__.__name__}",
                "items": [],
                "total": 0,
                "page": page,
                "page_size": page_size,
            }

    @classmethod
    def get_lot_detail(
        cls,
        db: Session,
        lot_no: str,
        include_raw: bool = True,
        schema_cols: Optional[dict[str, list[str]]] = None,
    ) -> dict[str, Any]:
        schema_cols = schema_cols or cls.inspect_schema_columns(db)
        if not schema_cols:
            return {
                "found": False,
                "db_available": False,
                "lot_no": lot_no,
                "notice": "DOFE PostgreSQL database is not currently reachable.",
            }

        lot_no_clean = str(lot_no).strip()
        jobs: list[dict[str, Any]] = []
        company_name = None
        country_name = None
        recruitment_agency = None
        source_url = DOFE_DETAIL_URL_TEMPLATE.format(lot_no=lot_no_clean)
        retrieved_at: Optional[datetime] = None
        deadline_label = None
        deadline_date_text = None

        # 1. Prefer normalized detailed job rows in public.dofe_reference_jobs when present
        if "dofe_reference_jobs" in schema_cols:
            job_rows = db.execute(
                text(
                    """
                    SELECT lot_no, record_number, country, currency, recruitment_agency, employer_name,
                           skill_name, approved_men, approved_women, salary_text, accommodation,
                           food_facility, contract_period_years, service_charge_text,
                           approved_date_text, source_url, source_accessed_at, updated_at
                    FROM public.dofe_reference_jobs
                    WHERE CAST(lot_no AS TEXT) = :lot_no
                    ORDER BY record_number ASC NULLS LAST
                    """
                ),
                {"lot_no": lot_no_clean},
            ).mappings().all()
            if job_rows:
                for idx, row in enumerate(job_rows):
                    row_dict = dict(row)
                    norm = _normalize_job_entry(lot_no_clean, row_dict, idx)
                    jobs.append(norm)
                    company_name = company_name or norm["company_name"]
                    country_name = country_name or norm["country_name"]
                    recruitment_agency = recruitment_agency or norm["recruitment_agency"]
                    source_url = row_dict.get("source_url") or source_url
                    if retrieved_at is None:
                        retrieved_at = row_dict.get("source_accessed_at") or row_dict.get("updated_at")

        # 2. Fallback / supplement with detailed snapshot in public.dofe_reference_snapshot
        if "dofe_reference_snapshot" in schema_cols and not jobs:
            snap_row = db.execute(
                text(
                    """
                    SELECT lot_no, records_json, source_url, source_accessed_at, updated_at
                    FROM public.dofe_reference_snapshot
                    WHERE CAST(lot_no AS TEXT) = :lot_no
                    LIMIT 1
                    """
                ),
                {"lot_no": lot_no_clean},
            ).mappings().first()

            if snap_row:
                source_url = snap_row.get("source_url") or source_url
                retrieved_at = snap_row.get("source_accessed_at") or snap_row.get("updated_at")
                parsed = _parse_json_field(snap_row.get("records_json"))
                records_list = parsed if isinstance(parsed, list) else ([parsed] if isinstance(parsed, dict) else [])
                for idx, entry in enumerate(records_list):
                    if isinstance(entry, dict):
                        norm = _normalize_job_entry(lot_no_clean, entry, idx)
                        jobs.append(norm)
                        company_name = company_name or norm["company_name"]
                        country_name = country_name or norm["country_name"]
                        recruitment_agency = recruitment_agency or norm["recruitment_agency"]

        # 2. Supplement or fallback using public.dofe_lots (supports multiple rows per lot_no)
        if "dofe_lots" in schema_cols:
            lots_cols = set(schema_cols["dofe_lots"])
            select_cols = [
                c
                for c in [
                    "lot_detail_id",
                    "lot_no",
                    "skill_name",
                    "company_name",
                    "country_name",
                    "salary_text",
                    "currency",
                    "recruitment_agency",
                    "source_url",
                    "approved_date_text",
                    "deadline_label",
                    "deadline_date_text",
                    "first_seen_at",
                    "last_seen_at",
                    "raw_json",
                ]
                if c in lots_cols
            ]
            lot_rows = db.execute(
                text(
                    f"""
                    SELECT {', '.join(select_cols)}
                    FROM public.dofe_lots
                    WHERE CAST(lot_no AS TEXT) = :lot_no
                    ORDER BY lot_detail_id ASC
                    """
                ),
                {"lot_no": lot_no_clean},
            ).mappings().all()

            if lot_rows:
                add_lot_roles = not jobs
                lot_jobs_by_identity: dict[str, dict[str, Any]] = {}
                for idx, row in enumerate(lot_rows):
                    raw_obj = _parse_json_field(row.get("raw_json")) or {}
                    merged = dict(raw_obj) if isinstance(raw_obj, dict) else {}
                    for col in [
                        "skill_name",
                        "company_name",
                        "country_name",
                        "salary_text",
                        "currency",
                        "recruitment_agency",
                        "source_url",
                        "approved_date_text",
                    ]:
                        if row.get(col) is not None:
                            merged.setdefault(col, row.get(col))
                    company_name = company_name or row.get("company_name") or _pick_first(merged, "CompanyName", "company_name")
                    country_name = country_name or row.get("country_name") or _pick_first(merged, "CountryName", "country_name")
                    recruitment_agency = recruitment_agency or row.get("recruitment_agency") or _pick_first(merged, "RaName", "RAName", "recruitment_agency")
                    source_url = row.get("source_url") or source_url
                    deadline_label = deadline_label or row.get("deadline_label")
                    deadline_date_text = deadline_date_text or row.get("deadline_date_text")
                    if retrieved_at is None:
                        retrieved_at = row.get("last_seen_at") or row.get("first_seen_at")
                    if add_lot_roles:
                        normalized_job = _normalize_job_entry(lot_no_clean, merged, idx)
                        identity = str(normalized_job.get("skill_name") or "").strip().casefold()
                        previous_job = lot_jobs_by_identity.get(identity)
                        if previous_job is None:
                            lot_jobs_by_identity[identity] = normalized_job
                        else:
                            lot_jobs_by_identity[identity] = normalized_job
                if add_lot_roles:
                    jobs.extend(lot_jobs_by_identity.values())

        # 3. Check optional public.dofe_reference_record if present
        if "dofe_reference_record" in schema_cols and not jobs:
            rec_row = db.execute(
                text("SELECT * FROM public.dofe_reference_record WHERE CAST(lot_no AS TEXT) = :lot_no LIMIT 1"),
                {"lot_no": lot_no_clean},
            ).mappings().first()
            if rec_row:
                rec_dict = dict(rec_row)
                norm = _normalize_job_entry(lot_no_clean, rec_dict, 0)
                jobs.append(norm)
                company_name = company_name or norm["company_name"]
                country_name = country_name or norm["country_name"]
                recruitment_agency = recruitment_agency or norm["recruitment_agency"]

        if not jobs and not company_name and not country_name:
            return {
                "found": False,
                "db_available": True,
                "lot_no": lot_no_clean,
                "notice": f"No collected DOFE record found for lot {lot_no_clean}.",
            }

        return {
            "found": True,
            "db_available": True,
            "lot_no": lot_no_clean,
            "company_name": company_name,
            "country_name": country_name,
            "recruitment_agency": recruitment_agency,
            "deadline_label": deadline_label,
            "deadline_date_text": deadline_date_text,
            "source_url": source_url,
            "retrieved_at": retrieved_at.isoformat() if isinstance(retrieved_at, datetime) else retrieved_at,
            "freshness": _compute_freshness(retrieved_at if isinstance(retrieved_at, datetime) else None),
            "job_count": len(jobs),
            "jobs": jobs if include_raw else [{k: v for k, v in j.items() if k != "raw"} for j in jobs],
        }

    @classmethod
    def get_collection_monitoring_summary(cls, db: Session) -> dict[str, Any]:
        """Read-only monitoring summary for Administrator dashboard."""
        schema_cols = cls.inspect_schema_columns(db)
        if not schema_cols:
            return {"db_available": False, "notice": "DOFE PostgreSQL database unreachable."}

        from app.services.coverage import coverage
        summary: dict[str, Any] = {
            "coverage": coverage(db, schema_cols),
            "db_available": True,
            "tables_detected": sorted(schema_cols.keys()),
            "queue_counts": {"pending": 0, "processing": 0, "completed": 0, "failed": 0},
            "totals": {
                "dofe_lots": 0,
                "dofe_raw_record": 0,
                "dofe_reference_snapshot": 0,
                "dofe_reference_record": 0,
                "dofe_collection_log": 0,
            },
            "last_collection_at": None,
            "recent_logs": [],
            "recent_errors": [],
        }

        try:
            for tbl in list(summary["totals"].keys()):
                if tbl in schema_cols:
                    summary["totals"][tbl] = int(
                        db.execute(text(f"SELECT COUNT(*) FROM public.{tbl}")).scalar() or 0
                    )

            if "dofe_lot_queue" in schema_cols:
                q_rows = db.execute(
                    text("SELECT status, COUNT(*) FROM public.dofe_lot_queue GROUP BY status")
                ).fetchall()
                for st, cnt in q_rows:
                    if st:
                        summary["queue_counts"][str(st)] = int(cnt)

                err_rows = db.execute(
                    text(
                        """
                        SELECT lot_no, attempt_count, last_attempt_at, last_error
                        FROM public.dofe_lot_queue
                        WHERE status = 'failed' OR last_error IS NOT NULL
                        ORDER BY last_attempt_at DESC NULLS LAST
                        LIMIT 20
                        """
                    )
                ).mappings().all()
                summary["recent_errors"] = [
                    {
                        "lot_no": str(r["lot_no"]),
                        "attempt_count": r["attempt_count"],
                        "last_attempt_at": r["last_attempt_at"].isoformat() if r["last_attempt_at"] else None,
                        "last_error": r["last_error"],
                    }
                    for r in err_rows
                ]

            if "dofe_collection_log" in schema_cols:
                last_ts = db.execute(
                    text("SELECT MAX(collected_at) FROM public.dofe_collection_log")
                ).scalar()
                summary["last_collection_at"] = last_ts.isoformat() if last_ts else None
                log_rows = db.execute(
                    text(
                        """
                        SELECT log_id, execution_id, lot_no, outcome, message, collected_at
                        FROM public.dofe_collection_log
                        ORDER BY collected_at DESC NULLS LAST, log_id DESC
                        LIMIT 30
                        """
                    )
                ).mappings().all()
                summary["recent_logs"] = [
                    {
                        "log_id": r["log_id"],
                        "execution_id": r["execution_id"],
                        "lot_no": str(r["lot_no"]) if r["lot_no"] is not None else None,
                        "outcome": r["outcome"],
                        "message": r["message"],
                        "collected_at": r["collected_at"].isoformat() if r["collected_at"] else None,
                    }
                    for r in log_rows
                ]
        except SQLAlchemyError as exc:
            summary["notice"] = f"Partial read error: {exc.__class__.__name__}"

        return summary
