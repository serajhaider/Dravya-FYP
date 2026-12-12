from datetime import datetime, timedelta, timezone
from email.message import EmailMessage
import logging
import secrets
import smtplib
from typing import Optional
from fastapi import HTTPException, status
import httpx
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    generate_secure_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.user import EmailOtpToken, EmailVerificationToken, PasswordResetToken, User, UserSession
from app.services.audit_service import AuditLogService

logger = logging.getLogger("dravya.auth")


def _issue_and_send_otp(db: Session, user: User) -> Optional[str]:
    settings = get_settings()
    otp_code = f"{secrets.randbelow(900000) + 100000}"
    now = datetime.now(timezone.utc)
    # Invalidate prior unused OTPs for this user
    db.query(EmailOtpToken).filter(
        EmailOtpToken.user_id == user.id,
        EmailOtpToken.used_at.is_(None),
    ).update({"used_at": now})

    db.add(
        EmailOtpToken(
            user_id=user.id,
            otp_hash=hash_token(otp_code),
            expires_at=now + timedelta(minutes=10),
        )
    )
    db.flush()

    if settings.SMTP_HOST:
        try:
            msg = EmailMessage()
            msg["Subject"] = "Dravya Email Verification OTP"
            msg["From"] = settings.SMTP_FROM
            msg["To"] = user.email
            msg.set_content(
                f"Hello {user.full_name},\n\n"
                f"Your Dravya verification code is: {otp_code}\n"
                "This code expires in 10 minutes.\n\n"
                "If you did not request this, please ignore this email."
            )
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=10) as server:
                server.starttls()
                if settings.SMTP_USER and settings.SMTP_PASSWORD:
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)
        except Exception as exc:
            logger.warning("SMTP OTP send failed: %s", exc)

    return otp_code if settings.APP_ENV == "development" else None


class AuthService:
    @staticmethod
    def register_user(
        db: Session,
        full_name: str,
        email: str,
        password: str,
        preferred_language: str = "en",
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> dict:
        normalized_email = email.strip().lower()
        existing = db.query(User).filter(User.email == normalized_email).first()
        if existing:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email address already exists.",
            )

        lang = preferred_language if preferred_language in ("en", "ne") else "en"
        user = User(
            full_name=full_name.strip(),
            email=normalized_email,
            password_hash=hash_password(password),
            role="worker",
            preferred_language=lang,
        )
        db.add(user)
        db.flush()

        raw_verify_token = generate_secure_token(24)
        db.add(
            EmailVerificationToken(
                user_id=user.id,
                token_hash=hash_token(raw_verify_token),
                expires_at=datetime.now(timezone.utc) + timedelta(hours=24),
            )
        )
        dev_otp = _issue_and_send_otp(db, user)

        session_row = UserSession(
            user_id=user.id,
            user_agent=(user_agent or "")[:255],
            ip_address=(ip_address or "")[:64],
        )
        db.add(session_row)
        db.flush()

        AuditLogService.record(
            db,
            action="user.registered",
            target_type="user",
            target_id=str(user.id),
            actor_user_id=user.id,
            ip_address=ip_address,
        )
        db.commit()
        db.refresh(user)

        token = create_access_token(str(user.id), user.role, session_id=str(session_row.id))
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": user,
            "otp_required": True,
            "dev_otp_preview": dev_otp,
            "verification_token_preview": raw_verify_token,
        }

    @staticmethod
    def authenticate_user(
        db: Session,
        email: str,
        password: str,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> dict:
        normalized_email = email.strip().lower()
        user = db.query(User).filter(User.email == normalized_email).first()
        if not user or not verify_password(password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password.",
            )
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account has been deactivated. Please contact support.",
            )

        session_row = UserSession(
            user_id=user.id,
            user_agent=(user_agent or "")[:255],
            ip_address=(ip_address or "")[:64],
        )
        db.add(session_row)
        db.flush()

        AuditLogService.record(
            db,
            action="user.logged_in",
            target_type="user",
            target_id=str(user.id),
            actor_user_id=user.id,
            ip_address=ip_address,
        )
        db.commit()
        db.refresh(user)

        token = create_access_token(str(user.id), user.role, session_id=str(session_row.id))
        return {"access_token": token, "token_type": "bearer", "user": user}

    @staticmethod
    def create_password_reset(db: Session, email: str) -> Optional[str]:
        normalized_email = email.strip().lower()
        user = db.query(User).filter(User.email == normalized_email).first()
        if not user:
            return None

        raw_token = generate_secure_token(24)
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=hash_token(raw_token),
                expires_at=datetime.now(timezone.utc) + timedelta(minutes=45),
            )
        )
        db.commit()
        return raw_token

    @staticmethod
    def reset_password(db: Session, raw_token: str, new_password: str) -> None:
        token_row = db.query(PasswordResetToken).filter(
            PasswordResetToken.token_hash == hash_token(raw_token),
            PasswordResetToken.used_at.is_(None),
        ).first()
        now = datetime.now(timezone.utc)
        if not token_row or token_row.expires_at.replace(tzinfo=timezone.utc) < now:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Reset token is invalid or has expired.",
            )

        user = db.get(User, token_row.user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")

        user.password_hash = hash_password(new_password)
        token_row.used_at = now
        # Revoke all existing sessions after password reset
        db.query(UserSession).filter(
            UserSession.user_id == user.id, UserSession.revoked_at.is_(None)
        ).update({"revoked_at": now})
        db.commit()

    @staticmethod
    def change_password(db: Session, user: User, current_password: str, new_password: str) -> None:
        if not verify_password(current_password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Current password is incorrect.",
            )
        user.password_hash = hash_password(new_password)
        db.commit()

    @staticmethod
    def verify_email(db: Session, raw_token: str) -> User:
        token_row = db.query(EmailVerificationToken).filter(
            EmailVerificationToken.token_hash == hash_token(raw_token),
            EmailVerificationToken.verified_at.is_(None),
        ).first()
        now = datetime.now(timezone.utc)
        if not token_row or token_row.expires_at.replace(tzinfo=timezone.utc) < now:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Verification token is invalid or has expired.",
            )
        user = db.get(User, token_row.user_id)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found")
        user.email_verified_at = now
        token_row.verified_at = now
        db.commit()
        db.refresh(user)
        return user

    @staticmethod
    def verify_otp(
        db: Session,
        email: str,
        otp_code: str,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> dict:
        normalized_email = email.strip().lower()
        user = db.query(User).filter(User.email == normalized_email).first()
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

        otp_row = (
            db.query(EmailOtpToken)
            .filter(EmailOtpToken.user_id == user.id, EmailOtpToken.used_at.is_(None))
            .order_by(EmailOtpToken.created_at.desc())
            .first()
        )
        now = datetime.now(timezone.utc)
        if not otp_row or otp_row.expires_at.replace(tzinfo=timezone.utc) < now:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="OTP code has expired or is invalid. Please request a new code.",
            )
        if otp_row.attempt_count >= 5:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Too many incorrect OTP attempts. Please request a new OTP.",
            )
        if otp_row.otp_hash != hash_token(otp_code.strip()):
            otp_row.attempt_count += 1
            db.commit()
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Incorrect OTP code.")

        otp_row.used_at = now
        user.email_verified_at = now
        session_row = UserSession(
            user_id=user.id,
            user_agent=(user_agent or "")[:255],
            ip_address=(ip_address or "")[:64],
        )
        db.add(session_row)
        db.flush()
        AuditLogService.record(
            db,
            action="user.otp_verified",
            target_type="user",
            target_id=str(user.id),
            actor_user_id=user.id,
            ip_address=ip_address,
        )
        db.commit()
        db.refresh(user)
        token = create_access_token(str(user.id), user.role, session_id=str(session_row.id))
        return {"access_token": token, "token_type": "bearer", "user": user}

    @staticmethod
    def resend_otp(db: Session, email: str) -> dict:
        normalized_email = email.strip().lower()
        user = db.query(User).filter(User.email == normalized_email).first()
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")
        dev_otp = _issue_and_send_otp(db, user)
        db.commit()
        return {"message": "A new 6-digit verification OTP has been sent.", "dev_otp_preview": dev_otp}

    @staticmethod
    def google_login(
        db: Session,
        id_token: Optional[str] = None,
        email: Optional[str] = None,
        full_name: Optional[str] = None,
        avatar_url: Optional[str] = None,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> dict:
        settings = get_settings()
        verified_email = None
        verified_name = None
        verified_avatar = avatar_url

        if id_token:
            try:
                with httpx.Client(timeout=10.0) as client:
                    resp = client.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": id_token})
                    resp.raise_for_status()
                    info = resp.json()
                    if settings.GOOGLE_CLIENT_ID and info.get("aud") != settings.GOOGLE_CLIENT_ID:
                        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Google client audience.")
                    verified_email = info.get("email")
                    verified_name = info.get("name") or full_name
                    verified_avatar = info.get("picture") or avatar_url
            except HTTPException:
                raise
            except Exception:
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid Google ID token.")
        elif settings.APP_ENV == "development" and email:
            verified_email = str(email).strip().lower()
            verified_name = (full_name or verified_email.split("@")[0]).strip()
        else:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Google ID token is required when GOOGLE_CLIENT_ID is configured.",
            )

        if not verified_email:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Google account email unavailable.")

        normalized_email = verified_email.strip().lower()
        user = db.query(User).filter(User.email == normalized_email).first()
        is_new = False
        if not user:
            is_new = True
            user = User(
                full_name=verified_name or normalized_email.split("@")[0],
                email=normalized_email,
                password_hash=hash_password(generate_secure_token(24)),
                role="worker",
                auth_provider="google",
                avatar_url=verified_avatar,
                email_verified_at=datetime.now(timezone.utc),
            )
            db.add(user)
            db.flush()
        else:
            if not user.is_active:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated.")
            if not user.email_verified_at:
                user.email_verified_at = datetime.now(timezone.utc)
            if verified_avatar and not user.avatar_url:
                user.avatar_url = verified_avatar

        session_row = UserSession(
            user_id=user.id,
            user_agent=(user_agent or "")[:255],
            ip_address=(ip_address or "")[:64],
        )
        db.add(session_row)
        db.flush()
        AuditLogService.record(
            db,
            action="user.google_login",
            target_type="user",
            target_id=str(user.id),
            actor_user_id=user.id,
            details={"is_new": is_new},
            ip_address=ip_address,
        )
        db.commit()
        db.refresh(user)
        token = create_access_token(str(user.id), user.role, session_id=str(session_row.id))
        return {"access_token": token, "token_type": "bearer", "user": user, "is_new_user": is_new}
