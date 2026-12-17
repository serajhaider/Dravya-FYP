from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limiter
from app.core.security import bearer_scheme, decode_access_token, get_current_user
from app.models.user import User, UserSession
from app.schemas.all import (
    ChangePasswordRequest,
    EmailChangeConfirmRequest,
    EmailChangeRequest,
    ForgotPasswordRequest,
    GoogleLinkRequest,
    GoogleLoginRequest,
    LoginRequest,
    RegisterRequest,
    ResendOtpRequest,
    ResetPasswordRequest,
    UserOut,
    UserUpdateRequest,
    VerifyOtpRequest,
)
from app.services.auth_service import AuthService
from app.services.profile_service import ProfileService

router = APIRouter(prefix="/auth", tags=["Authentication"])


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = _client_ip(request)
    rate_limiter.check(f"register:{client_ip}", limit=15, window_seconds=60)
    result = AuthService.register_user(
        db=db,
        full_name=payload.full_name,
        email=str(payload.email),
        password=payload.password,
        preferred_language=payload.preferred_language,
        ip_address=client_ip,
    )
    return {
        "access_token": None,
        "token_type": "bearer",
        "user": UserOut.model_validate(result["user"]),
        "otp_required": True,
        "dev_otp_preview": result.get("dev_otp_preview"),
    }


@router.post("/verify-otp")
def verify_otp(payload: VerifyOtpRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = _client_ip(request)
    rate_limiter.check(f"verify-otp:{client_ip}", limit=20, window_seconds=60)
    result = AuthService.verify_otp(
        db=db,
        email=str(payload.email),
        otp_code=payload.otp_code,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip,
    )
    return {
        "access_token": result["access_token"],
        "token_type": result["token_type"],
        "user": UserOut.model_validate(result["user"]),
    }


@router.post("/resend-otp")
def resend_otp(payload: ResendOtpRequest, request: Request, db: Session = Depends(get_db)):
    rate_limiter.check(f"resend-otp:{_client_ip(request)}", limit=8, window_seconds=60)
    return AuthService.resend_otp(db=db, email=str(payload.email))


@router.get("/google-config")
def google_config():
    client_id = get_settings().GOOGLE_CLIENT_ID
    return {"client_id": client_id or None, "enabled": bool(client_id)}


@router.post("/google")
def google_login(payload: GoogleLoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = _client_ip(request)
    rate_limiter.check(f"google-login:{client_ip}", limit=20, window_seconds=60)
    result = AuthService.google_login(
        db=db,
        id_token=payload.id_token,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip,
    )
    return {
        "access_token": result["access_token"],
        "token_type": result["token_type"],
        "user": UserOut.model_validate(result["user"]),
        "is_new_user": result["is_new_user"],
    }


@router.post("/google/link", response_model=UserOut)
def link_google(
    payload: GoogleLinkRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    AuthService.link_google_identity(db, current_user, payload.id_token)
    db.refresh(current_user)
    return current_user


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = _client_ip(request)
    rate_limiter.check(f"login:{client_ip}", limit=25, window_seconds=60)
    result = AuthService.authenticate_user(
        db=db,
        email=str(payload.email),
        password=payload.password,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip,
    )
    return {
        "access_token": result["access_token"],
        "token_type": result["token_type"],
        "user": UserOut.model_validate(result["user"]),
    }


@router.post("/logout")
def logout(
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if credentials:
        payload = decode_access_token(credentials.credentials)
        sid = payload.get("sid")
        if sid:
            session_row = db.get(UserSession, int(sid))
            if session_row and session_row.user_id == current_user.id:
                session_row.revoked_at = datetime.now(timezone.utc)
                db.commit()
    return {"message": "Signed out successfully."}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.patch("/me", response_model=UserOut)
def update_me(
    payload: UserUpdateRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    changes = payload.model_dump(exclude_unset=True)
    if "full_name" in changes:
        current_user.full_name = changes["full_name"].strip()
    if "phone_number" in changes:
        current_user.phone_number = changes["phone_number"].strip() or None
    if "gender" in changes:
        current_user.gender = changes["gender"].strip() or None
    if "district" in changes:
        current_user.district = changes["district"].strip() or None
    if "preferred_language" in changes:
        current_user.preferred_language = changes["preferred_language"]
    if "worker_type" in changes:
        current_user.worker_type = changes["worker_type"]
    if changes.get("accept_ai_consent"):
        current_user.ai_consent_accepted_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(current_user)
    return current_user


@router.get("/me/profile-photo")
def get_profile_photo(current_user: User = Depends(get_current_user)):
    if not current_user.profile_photo_path or not Path(current_user.profile_photo_path).is_file():
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="No profile photo has been uploaded.")
    return FileResponse(
        current_user.profile_photo_path,
        media_type=current_user.profile_photo_mime_type or "image/jpeg",
        headers={"Cache-Control": "private, max-age=300", "X-Content-Type-Options": "nosniff"},
    )


@router.post("/me/profile-photo", response_model=UserOut)
async def upload_profile_photo(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await ProfileService.upload_photo(db, current_user, file)


@router.delete("/me/profile-photo", response_model=UserOut)
def remove_profile_photo(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    return ProfileService.remove_photo(db, current_user)


@router.post("/me/email-change")
def request_email_change(
    payload: EmailChangeRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    client_ip = _client_ip(request)
    rate_limiter.check(f"email-change:{client_ip}", limit=5, window_seconds=3600)
    token = AuthService.request_email_change(
        db,
        current_user,
        str(payload.new_email),
        payload.current_password,
    )
    settings = get_settings()
    return {
        "message": "Check the new email address to confirm the change.",
        "dev_confirmation_token": token if settings.APP_ENV == "development" and not settings.SMTP_HOST else None,
    }


@router.post("/me/email-change/confirm")
def confirm_email_change(
    payload: EmailChangeConfirmRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    result = AuthService.confirm_email_change(
        db,
        current_user,
        payload.token,
        request.headers.get("user-agent"),
        _client_ip(request),
    )
    return {
        "access_token": result["access_token"],
        "token_type": result["token_type"],
        "user": UserOut.model_validate(result["user"]),
    }


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    AuthService.change_password(db, current_user, payload.current_password, payload.new_password)
    return {"message": "Password updated successfully."}


@router.post("/forgot-password")
def forgot_password(payload: ForgotPasswordRequest, request: Request, db: Session = Depends(get_db)):
    rate_limiter.check(f"forgot:{_client_ip(request)}", limit=10, window_seconds=60)
    token = AuthService.create_password_reset(db, str(payload.email))
    settings = get_settings()
    return {
        "message": "If an account with that email exists, password reset instructions have been sent.",
        "dev_reset_token": token if settings.APP_ENV == "development" and not settings.SMTP_HOST else None,
    }


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, request: Request, db: Session = Depends(get_db)):
    rate_limiter.check(f"reset:{_client_ip(request)}", limit=10, window_seconds=60)
    AuthService.reset_password(db, payload.token, payload.new_password)
    return {"message": "Password has been reset successfully."}


@router.post("/verify-email")
def verify_email(token: str, db: Session = Depends(get_db)):
    user = AuthService.verify_email(db, token)
    return {"message": "Email verified.", "user": UserOut.model_validate(user)}


@router.get("/sessions")
def list_sessions(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    sessions = (
        db.query(UserSession)
        .filter(UserSession.user_id == current_user.id)
        .order_by(UserSession.created_at.desc())
        .limit(20)
        .all()
    )
    return [
        {
            "id": session.id,
            "user_agent": session.user_agent,
            "ip_address": session.ip_address,
            "created_at": session.created_at.isoformat(),
            "revoked_at": session.revoked_at.isoformat() if session.revoked_at else None,
        }
        for session in sessions
    ]


@router.delete("/sessions/{session_id}")
def revoke_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session = db.get(UserSession, session_id)
    if not session or session.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found.")
    session.revoked_at = datetime.now(timezone.utc)
    db.commit()
    return {"message": "Session revoked."}
