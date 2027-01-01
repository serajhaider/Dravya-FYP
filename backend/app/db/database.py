from typing import Generator

from sqlalchemy import MetaData, create_engine, event, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import get_settings

settings = get_settings()

APP_SCHEMA = settings.APP_DB_SCHEMA

# All application-owned tables live inside the isolated "dravya" schema so
# existing public.dofe_* tables and n8n workflows remain untouched.
app_metadata = MetaData(schema=APP_SCHEMA)


class Base(DeclarativeBase):
    metadata = app_metadata


def _make_engine(url: str):
    connect_args = {}
    if url.startswith("sqlite"):
        connect_args = {"check_same_thread": False}
    elif url.startswith("postgresql"):
        connect_args = {"connect_timeout": 3}
    return create_engine(
        url,
        pool_pre_ping=True,
        connect_args=connect_args,
    )


engine = _make_engine(settings.DATABASE_URL)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

# Dedicated read-only engine for DOFE reference queries (uses DOFE_READONLY_DATABASE_URL if configured).
dofe_engine = _make_engine(settings.effective_dofe_db_url)
DofeSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=dofe_engine)


@event.listens_for(dofe_engine, "begin")
def _read_only_transaction(connection):
    # Applies when retrying after rollback, too. Defer connecting until a query.
    if connection.dialect.name == "postgresql":
        connection.exec_driver_sql("SET TRANSACTION READ ONLY")


def ensure_app_schema() -> None:
    """Create the isolated application schema in PostgreSQL if it does not exist."""
    if engine.dialect.name == "postgresql":
        with engine.begin() as conn:
            conn.execute(text(f'CREATE SCHEMA IF NOT EXISTS "{APP_SCHEMA}"'))


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_dofe_db() -> Generator[Session, None, None]:
    """Yield a read-only database session for inspecting public.dofe_* tables."""
    db = DofeSessionLocal()
    try:
        yield db
    finally:
        db.close()
