"""Add OTP email verification, Google OAuth provider, and extended user profile fields.

Revision ID: 0002_auth_otp_google_profile
Revises: 0001_initial_dravya
Create Date: 2026-12-12 12:00:00
"""
from typing import Sequence, Union

from alembic import op
import sqlalchemy as sa

revision: str = "0002_auth_otp_google_profile"
down_revision: Union[str, None] = "0001_initial_dravya"
branch_labels: Union[str, Sequence[str], None] = None
depends_on: Union[str, Sequence[str], None] = None

SCHEMA = "dravya"


def upgrade() -> None:
    op.add_column("users", sa.Column("worker_type", sa.String(30), nullable=False, server_default="worker"), schema=SCHEMA)
    op.add_column("users", sa.Column("auth_provider", sa.String(30), nullable=False, server_default="email"), schema=SCHEMA)
    op.add_column("users", sa.Column("phone_number", sa.String(30), nullable=True), schema=SCHEMA)
    op.add_column("users", sa.Column("gender", sa.String(30), nullable=True), schema=SCHEMA)
    op.add_column("users", sa.Column("district", sa.String(100), nullable=True), schema=SCHEMA)
    op.add_column("users", sa.Column("avatar_url", sa.String(500), nullable=True), schema=SCHEMA)

    op.create_table(
        "email_otp_tokens",
        sa.Column("id", sa.Integer(), primary_key=True),
        sa.Column("user_id", sa.Integer(), sa.ForeignKey(f"{SCHEMA}.users.id", ondelete="CASCADE"), nullable=False),
        sa.Column("otp_hash", sa.String(128), nullable=False),
        sa.Column("expires_at", sa.DateTime(timezone=True), nullable=False),
        sa.Column("used_at", sa.DateTime(timezone=True), nullable=True),
        sa.Column("attempt_count", sa.Integer(), nullable=False, server_default="0"),
        sa.Column("created_at", sa.DateTime(timezone=True), nullable=False),
        schema=SCHEMA,
    )
    op.create_index("ix_dravya_email_otp_user_id", "email_otp_tokens", ["user_id"], schema=SCHEMA)


def downgrade() -> None:
    op.drop_table("email_otp_tokens", schema=SCHEMA)
    for col in ["avatar_url", "district", "gender", "phone_number", "auth_provider", "worker_type"]:
        op.drop_column("users", col, schema=SCHEMA)
