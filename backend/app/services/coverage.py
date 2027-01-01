from pathlib import Path
from sqlalchemy import text
from sqlalchemy.exc import SQLAlchemyError

REQUIRED = {
    "dofe_search_listings": {
        "lot_no",
        "lot_detail_id",
        "last_seen_at",
        "skill_name",
        "company_name",
        "country_name",
    },
    "dofe_interview_checks": {"lot_no", "listing_id", "listing_seen_at", "outcome", "checked_at"},
}
SQL = Path(__file__).with_name("coverage.sql").read_text(encoding="utf8")


def coverage(db, schema):
    if any(not cols.issubset(schema.get(name, [])) for name, cols in REQUIRED.items()):
        return None
    try:
        with db.begin_nested():
            stats = dict(db.execute(text(SQL)).mappings().one())
            stats.update(attempts=None, failed_attempts=None, ambiguous_attempts=None)
            if "outcome" in schema.get("dofe_interview_attempts", []):
                stats.update(
                    db.execute(
                        text("""
                    SELECT count(*) AS attempts,
                    count(*) FILTER(WHERE outcome='failed') AS failed_attempts,
                    count(*) FILTER(WHERE outcome='ambiguous') AS ambiguous_attempts
                    FROM public.dofe_interview_attempts
                """)
                    )
                    .mappings()
                    .one()
                )
            return stats
    except SQLAlchemyError:
        return None
