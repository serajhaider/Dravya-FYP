from datetime import datetime, timezone
from pathlib import Path

from fastapi import APIRouter, Depends, File, HTTPException, Request, UploadFile, status
from fastapi.responses import FileResponse, JSONResponse, Response
from fastapi.security import HTTPAuthorizationCredentials
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import get_db
from app.core.rate_limit import rate_limiter
from app.core.security import (
    CSRF_COOKIE_NAME,
    SESSION_COOKIE_NAME,
    bearer_scheme,
    create_csrf_token,
    decode_access_token,
    get_current_user,
)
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


def _set_session_cookie(response: Response, request: Request, access_token: str) -> None:
    response.set_cookie(
        key=SESSION_COOKIE_NAME,
        value=access_token,
        max_age=get_settings().ACCESS_TOKEN_EXPIRE_MINUTES * 60,
        httponly=True,
        secure=request.url.scheme == "https",
        samesite="lax",
        path="/",
    )


def _clear_session_cookie(response: Response, request: Request) -> None:
    response.delete_cookie(
        key=SESSION_COOKIE_NAME,
        path="/",
        secure=request.url.scheme == "https",
        httponly=True,
        samesite="lax",
    )


def _client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


@router.get("/csrf")
def csrf_challenge(request: Request, response: Response):
    token = create_csrf_token()
    response.set_cookie(
        key=CSRF_COOKIE_NAME,
        value=token,
        max_age=12 * 60 * 60,
        httponly=False,
        secure=request.url.scheme == "https",
        samesite="lax",
        path="/",
    )
    response.headers["Cache-Control"] = "no-store"
    return {"csrf_token": token}


@router.post("/register", status_code=status.HTTP_201_CREATED)
def register(
    payload: RegisterRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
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
    _clear_session_cookie(response, request)
    return {
        "user": UserOut.model_validate(result["user"]),
        "otp_required": True,
        "resend_after_seconds": 60,
    }


@router.post("/verify-otp")
def verify_otp(
    payload: VerifyOtpRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    client_ip = _client_ip(request)
    rate_limiter.check(f"verify-otp:{client_ip}", limit=20, window_seconds=60)
    result = AuthService.verify_otp(
        db=db,
        email=str(payload.email),
        otp_code=payload.otp_code,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip,
    )
    _set_session_cookie(response, request, result["access_token"])
    return {"user": UserOut.model_validate(result["user"])}


@router.post("/resend-otp")
def resend_otp(payload: ResendOtpRequest, request: Request, db: Session = Depends(get_db)):
    rate_limiter.check(f"resend-otp:{_client_ip(request)}", limit=8, window_seconds=60)
    return AuthService.resend_otp(db=db, email=str(payload.email))


@router.get("/google-config")
def google_config():
    client_id = get_settings().GOOGLE_CLIENT_ID
    return {"client_id": client_id or None, "enabled": bool(client_id)}


@router.post("/google")
def google_login(
    payload: GoogleLoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    client_ip = _client_ip(request)
    rate_limiter.check(f"google-login:{client_ip}", limit=20, window_seconds=60)
    result = AuthService.google_login(
        db=db,
        id_token=payload.id_token,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip,
    )
    if result.get("otp_required"):
        user = UserOut.model_validate(result["user"])
        pending_response = JSONResponse(
            status_code=status.HTTP_202_ACCEPTED,
            content={"otp_required": True, "user": user.model_dump(mode="json")},
        )
        _clear_session_cookie(pending_response, request)
        return pending_response
    _set_session_cookie(response, request, result["access_token"])
    return {
        "user": UserOut.model_validate(result["user"]),
        "is_new_user": result["is_new_user"],
    }


@router.post("/login")
def login(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: Session = Depends(get_db),
):
    client_ip = _client_ip(request)
    rate_limiter.check(f"login:{client_ip}", limit=25, window_seconds=60)
    result = AuthService.authenticate_user(
        db=db,
        email=str(payload.email),
        password=payload.password,
        user_agent=request.headers.get("user-agent"),
        ip_address=client_ip,
    )
    user = UserOut.model_validate(result["user"])
    if result.get("otp_required"):
        pending_response = JSONResponse(
            status_code=status.HTTP_202_ACCEPTED,
            content={"otp_required": True, "user": user.model_dump(mode="json")},
        )
        _clear_session_cookie(pending_response, request)
        return pending_response
    _set_session_cookie(response, request, result["access_token"])
    return {"user": user}


@router.post("/google/link", response_model=UserOut)
def link_google(
    payload: GoogleLinkRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    AuthService.link_google_identity(db, current_user, payload.id_token)
    db.refresh(current_user)
    return current_user


@router.post("/logout")
def logout(
    request: Request,
    response: Response,
    credentials: HTTPAuthorizationCredentials = Depends(bearer_scheme),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    session_token = request.cookies.get(SESSION_COOKIE_NAME)
    if not session_token and credentials:
        session_token = credentials.credentials
    if session_token:
        payload = decode_access_token(session_token)
        sid = payload.get("sid")
        if sid:
            session_row = db.get(UserSession, int(sid))
            if session_row and session_row.user_id == current_user.id:
                session_row.revoked_at = datetime.now(timezone.utc)
                db.commit()
    _clear_session_cookie(response, request)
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
    return {
        "message": "Check the new email address to confirm the change.",
    }


@router.post("/me/email-change/confirm")
def confirm_email_change(
    payload: EmailChangeConfirmRequest,
    request: Request,
    response: Response,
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
    _set_session_cookie(response, request, result["access_token"])
    return {"user": UserOut.model_validate(result["user"])}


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
    AuthService.create_password_reset(db, str(payload.email))
    return {
        "message": "If an account with that email exists, password reset instructions have been sent.",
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
