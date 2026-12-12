from sqlalchemy import JSON
from sqlalchemy.dialects.postgresql import JSONB

# Native JSONB on PostgreSQL with portable JSON fallback for SQLite unit tests.
JSONBCompat = JSON().with_variant(JSONB(), "postgresql")
