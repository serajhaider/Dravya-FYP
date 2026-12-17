from datetime import datetime, timedelta, timezone
import secrets
from typing import Optional
from fastapi import HTTPException, status
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.security import (
    create_access_token,
    generate_secure_token,
    hash_otp,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.user import (
    EmailChangeToken,
    EmailOtpToken,
    EmailVerificationToken,
    PasswordResetToken,
    User,
    UserAuthIdentity,
    UserSession,
)
from app.repositories.user_repository import UserRepository
from app.services.audit_service import AuditLogService
from app.services.email_service import EmailService


def _issue_and_send_otp(db: Session, user: User) -> Optional[str]:
    settings = get_settings()
    otp_code = f"{secrets.randbelow(900000) + 100000}"
    now = datetime.now(timezone.utc)
    if settings.SMTP_HOST:
        EmailService.send_otp(user.email, user.full_name, otp_code)
    elif settings.APP_ENV != "development":
        EmailService.send_otp(user.email, user.full_name, otp_code)

    # Invalidate prior unused OTPs for this user
    db.query(EmailOtpToken).filter(
        EmailOtpToken.user_id == user.id,
        EmailOtpToken.used_at.is_(None),
    ).update({"used_at": now})

    db.add(
        EmailOtpToken(
            user_id=user.id,
            otp_hash=hash_otp(otp_code),
            expires_at=now + timedelta(minutes=10),
        )
    )
    db.flush()
    return otp_code if settings.APP_ENV == "development" and not settings.SMTP_HOST else None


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
        existing = UserRepository.get_by_email(db, normalized_email)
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
        try:
            db.flush()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="An account with this email address already exists.",
            ) from exc

        try:
            dev_otp = _issue_and_send_otp(db, user)
            AuditLogService.record(
                db,
                action="user.registered",
                target_type="user",
                target_id=str(user.id),
                actor_user_id=user.id,
                ip_address=ip_address,
            )
            db.commit()
        except Exception:
            db.rollback()
            raise
        db.refresh(user)

        return {
            "access_token": None,
            "token_type": "bearer",
            "user": user,
            "otp_required": True,
            "dev_otp_preview": dev_otp,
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
        user = UserRepository.get_by_email(db, normalized_email)
        if not user or not user.password_hash or not verify_password(password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid email or password.",
            )
        if not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Your account has been deactivated. Please contact support.",
            )
        if user.role != "admin" and user.auth_provider == "email" and not user.email_verified_at:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Email not verified. Request a verification code to continue.",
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
        user = UserRepository.get_by_email(db, normalized_email)
        if not user or not user.email_verified_at:
            return None

        raw_token = generate_secure_token(24)
        now = datetime.now(timezone.utc)
        db.query(PasswordResetToken).filter(
            PasswordResetToken.user_id == user.id,
            PasswordResetToken.used_at.is_(None),
        ).update({"used_at": now})
        db.add(
            PasswordResetToken(
                user_id=user.id,
                token_hash=hash_token(raw_token),
                expires_at=now + timedelta(minutes=45),
            )
        )
        settings = get_settings()
        if settings.APP_ENV == "development" and not settings.SMTP_HOST:
            db.commit()
            return raw_token
        EmailService.send_password_reset(user.email, raw_token)
        db.commit()
        return None

    @staticmethod
    def reset_password(db: Session, raw_token: str, new_password: str) -> None:
        token_row = db.query(PasswordResetToken).filter(
            PasswordResetToken.token_hash == hash_token(raw_token),
            PasswordResetToken.used_at.is_(None),
        ).with_for_update().first()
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
        user.auth_provider = "email"
        token_row.used_at = now
        # Revoke all existing sessions after password reset
        db.query(UserSession).filter(
            UserSession.user_id == user.id, UserSession.revoked_at.is_(None)
        ).update({"revoked_at": now})
        db.commit()

    @staticmethod
    def change_password(db: Session, user: User, current_password: str, new_password: str) -> None:
        if not user.password_hash or not verify_password(current_password, user.password_hash):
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
        user = UserRepository.get_by_email(db, normalized_email)
        if not user:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Account not found.")

        otp_row = (
            db.query(EmailOtpToken)
            .filter(EmailOtpToken.user_id == user.id, EmailOtpToken.used_at.is_(None))
            .order_by(EmailOtpToken.created_at.desc())
            .with_for_update()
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
        if not secrets.compare_digest(otp_row.otp_hash, hash_otp(otp_code.strip())):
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
        if user.email_verified_at:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This email is already verified.")
        dev_otp = _issue_and_send_otp(db, user)
        db.commit()
        return {"message": "A new 6-digit verification OTP has been sent.", "dev_otp_preview": dev_otp}

    @staticmethod
    def verify_google_id_token(id_token: str) -> dict:
        settings = get_settings()
        if not settings.GOOGLE_CLIENT_ID:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Google sign-in is not configured.",
            )

        try:
            from google.auth.transport.requests import Request as GoogleRequest
            from google.oauth2 import id_token as google_id_token

            info = google_id_token.verify_oauth2_token(
                id_token,
                GoogleRequest(),
                audience=settings.GOOGLE_CLIENT_ID,
            )
        except Exception as exc:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Google ID token is invalid or expired.",
            ) from exc

        subject = info.get("sub")
        raw_email = info.get("email")
        if (
            not isinstance(subject, str)
            or not subject
            or not isinstance(raw_email, str)
            or not raw_email.strip()
            or info.get("email_verified") is not True
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Google must provide a verified email and account identifier.",
            )
        email = raw_email.strip().lower()
        name = info.get("name")
        picture = info.get("picture")
        return {
            "subject": subject,
            "email": email,
            "full_name": name.strip() if isinstance(name, str) and name.strip() else email.split("@")[0],
            "avatar_url": picture if isinstance(picture, str) and picture.startswith("https://") else None,
        }

    @staticmethod
    def _create_session(db: Session, user: User, user_agent: Optional[str], ip_address: Optional[str]) -> str:
        session_row = UserSession(
            user_id=user.id,
            user_agent=(user_agent or "")[:255],
            ip_address=(ip_address or "")[:64],
        )
        db.add(session_row)
        db.flush()
        return create_access_token(str(user.id), user.role, session_id=str(session_row.id))

    @staticmethod
    def google_login(
        db: Session,
        id_token: str,
        user_agent: Optional[str] = None,
        ip_address: Optional[str] = None,
    ) -> dict:
        identity_data = AuthService.verify_google_id_token(id_token)
        identity = UserRepository.get_google_identity(db, identity_data["subject"])
        is_new = False

        if identity:
            user = db.get(User, identity.user_id)
            if not user or not user.is_active:
                raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is unavailable.")
            identity.provider_email = identity_data["email"]
        else:
            if UserRepository.get_by_email(db, identity_data["email"]):
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="An account already uses this email. Sign in to that account and link Google from Settings.",
                )
            is_new = True
            user = User(
                full_name=identity_data["full_name"],
                email=identity_data["email"],
                password_hash=None,
                role="worker",
                auth_provider="google",
                avatar_url=identity_data["avatar_url"],
                email_verified_at=datetime.now(timezone.utc),
            )
            try:
                db.add(user)
                db.flush()
            except IntegrityError as exc:
                db.rollback()
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="An account already uses this email. Sign in to that account and link Google from Settings.",
                ) from exc
            db.add(
                UserAuthIdentity(
                    user_id=user.id,
                    provider="google",
                    provider_subject=identity_data["subject"],
                    provider_email=identity_data["email"],
                )
            )

        token = AuthService._create_session(db, user, user_agent, ip_address)
        AuditLogService.record(
            db,
            action="user.google_login",
            target_type="user",
            target_id=str(user.id),
            actor_user_id=user.id,
            details={"is_new": is_new},
            ip_address=ip_address,
        )
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="A Google identity or email account already exists.",
            ) from exc
        db.refresh(user)
        return {"access_token": token, "token_type": "bearer", "user": user, "is_new_user": is_new}

    @staticmethod
    def link_google_identity(db: Session, user: User, id_token: str) -> None:
        if not user.email_verified_at:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Verify your current email before linking Google.",
            )
        identity_data = AuthService.verify_google_id_token(id_token)
        if identity_data["email"] != user.email.lower():
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="The Google account must use your verified Dravya email address.",
            )
        existing = UserRepository.get_google_identity(db, identity_data["subject"])
        if existing and existing.user_id != user.id:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This Google account is linked elsewhere.")
        current_identity = UserRepository.get_user_google_identity(db, user.id)
        if current_identity and current_identity.provider_subject != identity_data["subject"]:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="A different Google account is already linked.")
        if not existing:
            db.add(
                UserAuthIdentity(
                    user_id=user.id,
                    provider="google",
                    provider_subject=identity_data["subject"],
                    provider_email=identity_data["email"],
                )
            )
        if not user.profile_photo_path and not user.avatar_url and identity_data["avatar_url"]:
            user.avatar_url = identity_data["avatar_url"]
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This Google account is already linked to another Dravya account.",
            ) from exc

    @staticmethod
    def request_email_change(
        db: Session,
        user: User,
        new_email: str,
        current_password: Optional[str],
    ) -> Optional[str]:
        normalized_email = new_email.strip().lower()
        if normalized_email == user.email.lower():
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="This is already your email address.")
        if UserRepository.get_by_email(db, normalized_email):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This email is already in use.")
        if user.password_hash:
            if not current_password or not verify_password(current_password, user.password_hash):
                raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Current password is incorrect.")

        now = datetime.now(timezone.utc)
        db.query(EmailChangeToken).filter(
            EmailChangeToken.user_id == user.id,
            EmailChangeToken.used_at.is_(None),
        ).update({"used_at": now})
        raw_token = generate_secure_token(32)
        db.add(
            EmailChangeToken(
                user_id=user.id,
                pending_email=normalized_email,
                token_hash=hash_token(raw_token),
                expires_at=now + timedelta(minutes=30),
            )
        )
        settings = get_settings()
        if settings.APP_ENV == "development" and not settings.SMTP_HOST:
            try:
                db.commit()
            except IntegrityError as exc:
                db.rollback()
                raise HTTPException(
                    status_code=status.HTTP_409_CONFLICT,
                    detail="This email is already in use.",
                ) from exc
            return raw_token
        try:
            EmailService.send_email_change(normalized_email, raw_token)
            db.commit()
        except Exception:
            db.rollback()
            raise
        return None

    @staticmethod
    def confirm_email_change(
        db: Session,
        user: User,
        raw_token: str,
        user_agent: Optional[str],
        ip_address: Optional[str],
    ) -> dict:
        token_row = (
            db.query(EmailChangeToken)
            .filter(
                EmailChangeToken.token_hash == hash_token(raw_token),
                EmailChangeToken.user_id == user.id,
                EmailChangeToken.used_at.is_(None),
            )
            .first()
        )
        now = datetime.now(timezone.utc)
        if not token_row or token_row.expires_at.replace(tzinfo=timezone.utc) < now:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Email confirmation link is invalid or expired.")
        if UserRepository.get_by_email(db, token_row.pending_email):
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This email is already in use.")

        user.email = token_row.pending_email
        user.email_verified_at = now
        token_row.used_at = now
        db.query(UserSession).filter(
            UserSession.user_id == user.id,
            UserSession.revoked_at.is_(None),
        ).update({"revoked_at": now})
        access_token = AuthService._create_session(db, user, user_agent, ip_address)
        try:
            db.commit()
        except IntegrityError as exc:
            db.rollback()
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This email is already in use.",
            ) from exc
        db.refresh(user)
        return {"access_token": access_token, "token_type": "bearer", "user": user}
