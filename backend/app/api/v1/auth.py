from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limiter
from app.core.security import bearer_scheme, decode_access_token, get_current_user
from app.models.user import User, UserSession
from app.schemas.all import (
    ChangePasswordRequest,
    ForgotPasswordRequest,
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

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(payload: RegisterRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"register:{client_ip}", limit=15, window_seconds=60)
    result = AuthService.register_user(
        db=db,
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
        preferred_language=payload.preferred_language,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip,
    )
    return {
        "access_token": result["access_token"],
        "token_type": result["token_type"],
        "user": UserOut.model_validate(result["user"]),
        "otp_required": result.get("otp_required", True),
        "dev_otp_preview": result.get("dev_otp_preview"),
    }


@router.post("/verify-otp")
def verify_otp(payload: VerifyOtpRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"verify-otp:{client_ip}", limit=20, window_seconds=60)
    result = AuthService.verify_otp(
        db=db,
        email=payload.email,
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
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"resend-otp:{client_ip}", limit=8, window_seconds=60)
    return AuthService.resend_otp(db=db, email=payload.email)


@router.get("/google-config")
def google_config():
    settings = get_settings()
    return {
        "client_id": settings.GOOGLE_CLIENT_ID or None,
        "dev_mode": settings.APP_ENV == "development",
    }


@router.post("/google")
def google_login(payload: GoogleLoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"google-login:{client_ip}", limit=20, window_seconds=60)
    result = AuthService.google_login(
        db=db,
        id_token=payload.id_token,
        email=payload.email,
        full_name=payload.full_name,
        avatar_url=payload.avatar_url,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip,
    )
    return {
        "access_token": result["access_token"],
        "token_type": result["token_type"],
        "user": UserOut.model_validate(result["user"]),
        "is_new_user": result.get("is_new_user", False),
    }


@router.post("/login")
def login(payload: LoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"login:{client_ip}", limit=25, window_seconds=60)
    result = AuthService.authenticate_user(
        db=db,
        email=payload.email,
        password=payload.password,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip,
    )
    return {
        "access_token": result["access_token"],
        "token_type": result["token_type"],
        "user": UserOut.model_validate(result["user"]),
        "otp_required": result.get("otp_required", True),
        "dev_otp_preview": result.get("dev_otp_preview"),
    }


@router.post("/verify-otp")
def verify_otp(payload: VerifyOtpRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"verify-otp:{client_ip}", limit=20, window_seconds=60)
    result = AuthService.verify_otp(
        db=db,
        email=payload.email,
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
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"resend-otp:{client_ip}", limit=8, window_seconds=60)
    return AuthService.resend_otp(db=db, email=payload.email)


@router.get("/google-config")
def google_config():
    settings = get_settings()
    return {
        "client_id": settings.GOOGLE_CLIENT_ID or None,
        "dev_mode": settings.APP_ENV == "development",
    }


@router.post("/google")
def google_login(payload: GoogleLoginRequest, request: Request, db: Session = Depends(get_db)):
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"google-login:{client_ip}", limit=20, window_seconds=60)
    result = AuthService.google_login(
        db=db,
        id_token=payload.id_token,
        email=payload.email,
        full_name=payload.full_name,
        avatar_url=payload.avatar_url,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip,
    )
    return {
        "access_token": result["access_token"],
        "token_type": result["token_type"],
        "user": UserOut.model_validate(result["user"]),
        "is_new_user": result.get("is_new_user", False),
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
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.preferred_language in ("en", "ne"):
        current_user.preferred_language = payload.preferred_language
    if payload.worker_type in ("worker", "family", "other"):
        current_user.worker_type = payload.worker_type
    if payload.phone_number is not None:
        current_user.phone_number = payload.phone_number.strip() or None
    if payload.gender is not None:
        current_user.gender = payload.gender.strip() or None
    if payload.district is not None:
        current_user.district = payload.district.strip() or None
    if payload.avatar_url is not None:
        current_user.avatar_url = payload.avatar_url.strip() or None
    if payload.accept_ai_consent:
        current_user.ai_consent_accepted_at = datetime.now(timezone.utc)
    db.commit()
    db.refresh(current_user)
    return current_user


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
    client_ip = request.client.host if request.client else "unknown"
    rate_limiter.check(f"forgot:{client_ip}", limit=10, window_seconds=60)
    AuthService.create_password_reset(db, payload.email)
    return {"message": "If an account with that email exists, password reset instructions have been prepared."}


@router.post("/reset-password")
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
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
            "id": s.id,
            "user_agent": s.user_agent,
            "ip_address": s.ip_address,
            "created_at": s.created_at.isoformat(),
            "revoked_at": s.revoked_at.isoformat() if s.revoked_at else None,
        }
        for s in sessions
    ]


@router.delete("/sessions/{session_id}")
def revoke_session(
    session_id: int,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    s = db.get(UserSession, session_id)
    if not s or s.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Session not found")
    s.revoked_at = datetime.now(timezone.utc)
    db.commit()
    return {"message": "Session revoked."}
