"""
Safe, explicit development seeder for Dravya.
Creates sample worker & admin accounts and curated reference source metadata
inside the isolated 'dravya' schema ONLY. Never touches public.dofe_* tables.
"""

from app.core.database import Base, SessionLocal, engine, ensure_app_schema
from app.core.security import hash_password
from app.models.operations import ReferenceSource
from app.models.user import User


def seed() -> None:
    ensure_app_schema()
    Base.metadata.create_all(bind=engine)
    db = SessionLocal()
    try:
        if not db.query(User).filter(User.email == "admin@dravya.local").first():
            db.add(
                User(
                    full_name="Dravya Administrator",
                    email="admin@dravya.local",
                    password_hash=hash_password("AdminPass123!"),
                    role="admin",
                    preferred_language="en",
                )
            )
        if not db.query(User).filter(User.email == "worker@dravya.local").first():
            db.add(
                User(
                    full_name="Sita Gurung (Demo Worker)",
                    email="worker@dravya.local",
                    password_hash=hash_password("WorkerPass123!"),
                    role="worker",
                    preferred_language="en",
                )
            )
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
