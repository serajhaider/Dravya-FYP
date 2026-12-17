"""Support Google identities, email changes, and private profile photos.

Revision ID: 0003_auth_identity_email_profile
Revises: 0002_auth_otp_google_profile
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0003_auth_identity_email_profile"
down_revision: Union[str, None] = "0002_auth_otp_google_profile"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SCHEMA = "dravya"


def upgrade() -> None:
    op.alter_column(
        "users",
        "password_hash",
        existing_type=sa.String(length=255),
        nullable=True,
        schema=SCHEMA,
    )
    op.add_column("users", sa.Column("profile_photo_path", sa.String(500), nullable=True), schema=SCHEMA)
    op.add_column("users", sa.Column("profile_photo_mime_type", sa.String(80), nullable=True), schema=SCHEMA)

    op.create_table(
        "user_auth_identities",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey(f"{SCHEMA}.users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("provider", sa.String(30), nullable=False),
        sa.Column("provider_subject", sa.String(255), nullable=False),
        sa.Column("provider_email", sa.String(255), nullable=False),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        sa.UniqueConstraint("provider", "provider_subject", name="uq_user_auth_identity_provider_subject"),
        sa.UniqueConstraint("provider", "user_id", name="uq_user_auth_identity_provider_user"),
        schema=SCHEMA,
    )
    op.create_index(
        "ix_user_auth_identities_user_id",
        "user_auth_identities",
        ["user_id"],
        schema=SCHEMA,
    )

    op.create_table(
        "email_change_tokens",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column(
            "user_id",
            sa.Integer(),
            sa.ForeignKey(f"{SCHEMA}.users.id", ondelete="CASCADE"),
            nullable=False,
        ),
        sa.Column("pending_email", sa.String(255), nullable=False),
        sa.Column("token_hash", sa.String(128), nullable=False, unique=True),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        schema=SCHEMA,
    )
    op.create_index(
        "ix_email_change_tokens_user_id",
        "email_change_tokens",
        ["user_id"],
        schema=SCHEMA,
    )

def downgrade() -> None:
    op.drop_index("ix_email_change_tokens_user_id", table_name="email_change_tokens", schema=SCHEMA)
    op.drop_table("email_change_tokens", schema=SCHEMA)
    op.drop_index("ix_user_auth_identities_user_id", table_name="user_auth_identities", schema=SCHEMA)
    op.drop_table("user_auth_identities", schema=SCHEMA)
    op.drop_column("users", "profile_photo_mime_type", schema=SCHEMA)
    op.drop_column("users", "profile_photo_path", schema=SCHEMA)
    op.alter_column(
        "users",
        "password_hash",
        existing_type=sa.String(length=255),
        nullable=False,
        schema=SCHEMA,
    )
