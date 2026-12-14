from sqlalchemy import text
from sqlalchemy.orm import Session


class DofeRepository:
    """Read-only data-access helpers for public.dofe_* PostgreSQL tables."""

    @staticmethod
    def count_table(db: Session, table_name: str) -> int:
        if table_name not in {
            "dofe_lots",
            "dofe_lot_queue",
            "dofe_raw_record",
            "dofe_reference_snapshot",
            "dofe_reference_jobs",
            "dofe_collection_log",
        }:
            return 0
        try:
            row = db.execute(text(f"SELECT COUNT(*) FROM public.{table_name}")).scalar()
            return int(row or 0)
        except Exception:
            return 0
