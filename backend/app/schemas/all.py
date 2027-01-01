from decimal import Decimal
from datetime import datetime
from typing import Any, Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class UserOut(BaseModel):
    id: int
    full_name: str
    email: EmailStr
    role: str
    worker_type: str = "worker"
    auth_provider: str = "email"
    phone_number: Optional[str] = None
    gender: Optional[str] = None
    district: Optional[str] = None
    avatar_url: Optional[str] = None
    has_profile_photo: bool = False
    has_password: bool = False
    has_google_identity: bool = False
    preferred_language: str
    is_active: bool
    email_verified_at: Optional[datetime] = None
    ai_consent_accepted_at: Optional[datetime] = None
    created_at: datetime

    model_config = {"from_attributes": True}


class RegisterRequest(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    password: str = Field(..., min_length=8, max_length=128)
    preferred_language: Literal["en", "ne"] = "en"


class LoginRequest(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class UserUpdateRequest(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=150)
    preferred_language: Optional[Literal["en", "ne"]] = None
    worker_type: Optional[Literal["worker", "family", "other"]] = None
    phone_number: Optional[str] = Field(None, max_length=30)
    gender: Optional[str] = Field(None, max_length=30)
    district: Optional[str] = Field(None, max_length=100)
    accept_ai_consent: Optional[bool] = None


class VerifyOtpRequest(BaseModel):
    email: EmailStr
    otp_code: str = Field(..., pattern=r"^\d{6}$")


class ResendOtpRequest(BaseModel):
    email: EmailStr


class GoogleLoginRequest(BaseModel):
    id_token: str = Field(..., min_length=20)


class GoogleLinkRequest(BaseModel):
    id_token: str = Field(..., min_length=20)


class EmailChangeRequest(BaseModel):
    new_email: EmailStr
    current_password: Optional[str] = Field(None, min_length=1, max_length=128)


class EmailChangeConfirmRequest(BaseModel):
    token: str = Field(..., min_length=20, max_length=256)


class ChangePasswordRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8, max_length=128)


class ForgotPasswordRequest(BaseModel):
    email: EmailStr


class ResetPasswordRequest(BaseModel):
    token: str
    new_password: str = Field(..., min_length=8, max_length=128)


class CaseCreateRequest(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    destination_country: Optional[str] = Field(None, max_length=120)
    job_position: Optional[str] = Field(None, max_length=150)
    employer_name: Optional[str] = Field(None, max_length=200)
    recruitment_agency: Optional[str] = Field(None, max_length=200)
    job_key: Optional[str] = Field(None, min_length=1, max_length=200)
    dofe_lot_no: Optional[str] = Field(None, max_length=80)
    notes: Optional[str] = None


class CaseUpdateRequest(BaseModel):
    title: Optional[str] = Field(None, min_length=2, max_length=200)
    destination_country: Optional[str] = Field(None, max_length=120)
    job_position: Optional[str] = Field(None, max_length=150)
    employer_name: Optional[str] = Field(None, max_length=200)
    recruitment_agency: Optional[str] = Field(None, max_length=200)
    dofe_lot_no: Optional[str] = Field(None, max_length=80)
    status: Optional[str] = None
    notes: Optional[str] = None


class LinkDofeReferenceRequest(BaseModel):
    previous_job_key: Optional[str] = Field(None, max_length=200)
    lot_no: str = Field(..., min_length=1, max_length=80)
    job_key: str = Field(..., min_length=1, max_length=200)


class ConditionReviewRequest(BaseModel):
    user_reviewed_value: Optional[str] = None
    review_status: str = "confirmed"  # confirmed | edited


class FindingReviewRequest(BaseModel):
    review_status: str = "reviewed"  # pending | reviewed | dismissed
    user_notes: Optional[str] = None


class PaymentCreateRequest(BaseModel):
    request_id: Optional[str] = Field(None, min_length=12, max_length=64, pattern=r"^[A-Za-z0-9_-]+$")
    amount: Decimal = Field(..., ge=0, max_digits=14, decimal_places=2, allow_inf_nan=False)
    currency: str = Field("NPR", pattern=r"^[A-Za-z]{2,12}$")
    payment_date: str = Field(..., min_length=4, max_length=30)
    category: str = Field("other", max_length=60)
    description: Optional[str] = None
    recipient: Optional[str] = Field(None, max_length=200)


class PaymentUpdateRequest(BaseModel):
    amount: Optional[Decimal] = Field(None, ge=0, max_digits=14, decimal_places=2, allow_inf_nan=False)
    currency: Optional[str] = Field(None, pattern=r"^[A-Za-z]{2,12}$")
    payment_date: Optional[str] = Field(None, min_length=4, max_length=30)
    category: Optional[str] = Field(None, max_length=60)
    description: Optional[str] = None
    recipient: Optional[str] = Field(None, max_length=200)


class ChecklistToggleRequest(BaseModel):
    is_checked: bool


class ContactFeedbackRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=150)
    email: EmailStr
    category: str = Field("general", max_length=60)
    subject: str = Field(..., min_length=2, max_length=200)
    message: str = Field(..., min_length=5, max_length=4000)


class AdminFeedbackUpdateRequest(BaseModel):
    status: Optional[str] = None
    admin_response: Optional[str] = None


class ReferenceSourceCreateRequest(BaseModel):
    source_name: str = Field(..., min_length=2, max_length=200)
    official_url: str = Field(..., min_length=5, max_length=500)
    source_type: str = "dofe_portal"
    availability_status: str = "active"
    is_active: bool = True
    admin_notes: Optional[str] = None
    metadata_json: Optional[dict[str, Any]] = None


class ReferenceSourceUpdateRequest(BaseModel):
    source_name: Optional[str] = None
    official_url: Optional[str] = None
    availability_status: Optional[str] = None
    is_active: Optional[bool] = None
    admin_notes: Optional[str] = None


class AiConversationCreateRequest(BaseModel):
    title: str = "New conversation"
    mode: Literal["case", "help", "dofe"] = "help"
    case_id: Optional[int] = None
    language: str = "en"


class AiMessageCreateRequest(BaseModel):
    content: str = Field(..., min_length=1, max_length=4000)
    language: Optional[str] = None
