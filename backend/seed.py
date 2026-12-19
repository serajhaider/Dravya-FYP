"""Seed optional reference-source metadata without creating demo user accounts."""

from app.core.database import Base, SessionLocal, engine, ensure_app_schema
from app.models.operations import ReferenceSource


def seed() -> None:
    ensure_app_schema()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if db.query(ReferenceSource).count() == 0:
            db.add(
                ReferenceSource(
                    source_name="Department of Foreign Employment (DOFE) Pre-Approval Portal",
                    official_url="https://foreignjob.dofe.gov.np/",
                    source_type="dofe_portal",
                    availability_status="active",
                    is_active=True,
                    admin_notes="Primary government foreign employment pre-permission reference portal.",
                )
            )
        db.commit()
        print("Safe Dravya seed completed.")
    finally:
        db.close()


if __name__ == "__main__":
    seed()
