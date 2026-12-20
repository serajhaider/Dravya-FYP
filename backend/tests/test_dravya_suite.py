from io import BytesIO
from datetime import datetime, timedelta, timezone
import time
import os
from types import SimpleNamespace
from pathlib import Path
from unittest.mock import ANY, MagicMock, patch
from zoneinfo import ZoneInfo

from fastapi.testclient import TestClient
from fpdf import FPDF
from PIL import Image
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, get_db, get_dofe_db
from app.core.config import Settings
from app.core.rate_limit import rate_limiter
from app.core.security import hash_password
from app.main import create_app
from app.models.user import EmailOtpToken, User
from app.services.ai_provider import AiCompletionResult
from app.services.comparison_service import _evaluate_field
from app.services.dofe_reference_service import _compute_freshness, _normalize_job_entry
from app.services.dofe_open_lot_service import DofeOpenLotService, normalize_lot_number, parse_deadline
from app.services.email_service import EmailService


@pytest.fixture()
def test_ctx(tmp_path):
    with rate_limiter._lock:
        rate_limiter._hits.clear()
    db_file = tmp_path / "test_dravya.db"
    # Strip schema="dravya" on SQLite metadata tables for isolated unit/integration tests
    engine = create_engine(f"sqlite:///{db_file}", connect_args={"check_same_thread": False})
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

    # Temporarily clear schema on tables for SQLite execution
    original_schemas = {}
    for tbl in Base.metadata.tables.values():
        original_schemas[tbl.name] = tbl.schema
        tbl.schema = None
    Base.metadata.create_all(bind=engine)

    app = create_app()

    def override_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_db
    app.dependency_overrides[get_dofe_db] = override_db

    outbox = []
    app.state.test_mail_outbox = outbox

    def capture_otp(recipient, name, code, language="en"):
        outbox.append({"kind": "otp", "recipient": recipient, "token": code})

    def capture_reset(recipient, token):
        outbox.append({"kind": "reset", "recipient": recipient, "token": token})

    def capture_email_change(recipient, token):
        outbox.append({"kind": "email-change", "recipient": recipient, "token": token})

    # Redirect private storage to tmp_path and skip live PostgreSQL schema check during SQLite tests
    test_settings = SimpleNamespace(
        APP_ENV="test",
        SMTP_HOST="smtp.test",
        GOOGLE_CLIENT_ID="test-web-client",
        ACCESS_TOKEN_EXPIRE_MINUTES=1440,
    )
    with patch("app.core.config.Settings.storage_path", new=tmp_path / "storage"), patch(
        "app.main.ensure_app_schema", return_value=None
    ), patch("app.services.document_extraction_service.SessionLocal", TestingSessionLocal), patch(
        "app.services.auth_service.get_settings", return_value=test_settings
    ), patch("app.api.v1.auth.get_settings", return_value=test_settings), patch(
        "app.services.auth_service.EmailService"
    ) as test_mail:
        test_mail.send_otp.side_effect = capture_otp
        test_mail.send_password_reset.side_effect = capture_reset
        test_mail.send_email_change.side_effect = capture_email_change
        with TestClient(app) as client:
            csrf = client.get("/api/v1/auth/csrf").json()["csrf_token"]
            client.headers["X-CSRF-Token"] = csrf
            yield client, TestingSessionLocal

    for tbl in Base.metadata.tables.values():
        tbl.schema = original_schemas[tbl.name]


def _make_pdf_bytes(lines: list[str]) -> bytes:
    pdf = FPDF()
    pdf.add_page()
    pdf.set_font("Helvetica", size=11)
    for line in lines:
        pdf.cell(0, 8, line, ln=True)
    out = pdf.output()
    return bytes(out) if isinstance(out, (bytes, bytearray)) else str(out).encode("latin-1")


def _session_headers(client: TestClient, response):
    session_cookie = response.cookies.get("dravya_session")
    csrf_cookie = client.cookies.get("dravya_csrf")
    assert session_cookie and csrf_cookie
    return {
        "Cookie": f"dravya_session={session_cookie}; dravya_csrf={csrf_cookie}",
        "X-CSRF-Token": csrf_cookie,
    }


def _last_mail_token(client: TestClient, kind: str, recipient: str) -> str:
    messages = [
        item
        for item in client.app.state.test_mail_outbox
        if item["kind"] == kind and item["recipient"] == recipient
    ]
    assert messages, f"No {kind} message was sent to {recipient}"
    return messages[-1]["token"]


def _register_and_headers(client: TestClient, email: str, full_name: str = "Test Worker"):
    res = client.post(
        "/api/v1/auth/register",
        json={"full_name": full_name, "email": email, "password": "Password123!", "preferred_language": "en"},
    )
    assert res.status_code == 201, res.text
    assert res.json()["otp_required"] is True
    assert "access_token" not in res.json()
    assert "dev_otp_preview" not in res.json()
    otp = _last_mail_token(client, "otp", email)
    verified = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": email, "otp_code": otp},
    )
    assert verified.status_code == 200, verified.text
    assert "access_token" not in verified.json()
    assert "dravya_session" in verified.headers["set-cookie"]
    return _session_headers(client, verified), verified.json()["user"]


def test_auth_and_role_permissions(test_ctx):
    client, SessionLocal = test_ctx
    headers, user = _register_and_headers(client, "worker1@example.com")
    assert user["role"] == "worker"
    password_login = client.post(
        "/api/v1/auth/login",
        json={"email": "worker1@example.com", "password": "Password123!"},
    )
    assert password_login.status_code == 200
    assert "access_token" not in password_login.json()
    assert "dravya_session" in password_login.headers["set-cookie"]
    assert "httponly" in password_login.headers["set-cookie"].lower()
    assert "samesite=lax" in password_login.headers["set-cookie"].lower()

    # Duplicate email rejected
    dup = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Dup", "email": "worker1@example.com", "password": "Password123!"},
    )
    assert dup.status_code == 409

    # Worker blocked from admin endpoints
    admin_res = client.get("/api/v1/admin/overview", headers=headers)
    assert admin_res.status_code == 403

    # Create admin user directly and verify access
    db = SessionLocal()
    db.add(
        User(
            full_name="Admin",
            email="admin@example.com",
            password_hash=hash_password("AdminPass123!"),
            role="admin",
        )
    )
    db.commit()
    db.close()

    login_res = client.post(
        "/api/v1/auth/login",
        json={"email": "admin@example.com", "password": "AdminPass123!"},
    )
    assert login_res.status_code == 200
    admin_headers = _session_headers(client, login_res)
    assert client.get("/api/v1/admin/overview", headers=admin_headers).status_code == 200

    # Logout revokes session token
    assert client.post("/api/v1/auth/logout", headers=headers).status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401


def test_case_isolation_and_full_verification_workflow(test_ctx):
    client, _ = test_ctx
    h1, _ = _register_and_headers(client, "sita@example.com", "Sita")
    h2, _ = _register_and_headers(client, "ram@example.com", "Ram")

    # Create case without DOFE lot number
    c_res = client.post(
        "/api/v1/cases",
        headers=h1,
        json={"title": "Dubai Warehouse Case", "destination_country": "UAE", "job_position": "Helper"},
    )
    assert c_res.status_code == 201
    case_id = c_res.json()["id"]

    # Another worker cannot access Sita's case
    assert client.get(f"/api/v1/cases/{case_id}", headers=h2).status_code == 404

    # Upload Offer Letter (1200 AED) and Contract (1000 AED)
    offer_pdf = _make_pdf_bytes([
        "Job Position: Warehouse Helper",
        "Monthly Salary: 1200 AED per month",
        "Working Hours: 8 hours per day",
        "Accommodation: Provided by company",
        "Contract Period: 2 years",
    ])
    contract_pdf = _make_pdf_bytes([
        "Job Position: Warehouse Helper",
        "Monthly Salary: 1000 AED per month",
        "Working Hours: 8 hours per day",
        "Contract Period: 2 years",
    ])

    up1 = client.post(
        f"/api/v1/cases/{case_id}/documents",
        headers=h1,
        data={"document_type": "offer_letter"},
        files={"file": ("offer.pdf", offer_pdf, "application/pdf")},
    )
    assert up1.status_code == 201
    doc1_id = up1.json()["id"]

    up2 = client.post(
        f"/api/v1/cases/{case_id}/documents",
        headers=h1,
        data={"document_type": "contract"},
        files={"file": ("contract.pdf", contract_pdf, "application/pdf")},
    )
    assert up2.status_code == 201

    # Invalid file rejected
    bad_up = client.post(
        f"/api/v1/cases/{case_id}/documents",
        headers=h1,
        data={"document_type": "other"},
        files={"file": ("bad.exe", b"MZ-not-a-pdf", "application/octet-stream")},
    )
    assert bad_up.status_code == 400

    # Authorized download works; unauthorized user blocked
    assert client.get(f"/api/v1/documents/{doc1_id}/download", headers=h1).status_code == 200
    assert client.get(f"/api/v1/documents/{doc1_id}/download", headers=h2).status_code == 404

    # Check comparison results
    comp_res = client.get(f"/api/v1/cases/{case_id}/comparison", headers=h1)
    assert comp_res.status_code == 200
    items = {x["compared_field"]: x for x in comp_res.json()["items"]}
    assert items["salary"]["outcome"] == "difference"
    assert items["salary"]["calculation_details"]["difference"] == 200.0
    assert items["job_position"]["outcome"] == "match"
    assert items["accommodation"]["outcome"] == "missing_from_contract"

    # Findings created and reviewable
    findings = client.get(f"/api/v1/cases/{case_id}/findings", headers=h1).json()
    assert len(findings) >= 2

    # Extraction review preserves original extracted_value when user edits
    ext = client.get(f"/api/v1/cases/{case_id}/extraction", headers=h1).json()
    salary_cond = next(
        c for d in ext if d["document_id"] == doc1_id for c in d["conditions"] if c["field_name"] == "salary"
    )
    edit_res = client.patch(
        f"/api/v1/extraction-conditions/{salary_cond['id']}",
        headers=h1,
        json={"user_reviewed_value": "1000 AED per month", "review_status": "edited"},
    )
    assert edit_res.status_code == 200
    assert edit_res.json()["extracted_value"] is not None
    assert edit_res.json()["user_reviewed_value"] == "1000 AED per month"

    # Recalculated comparison now matches on salary
    comp_after = client.get(f"/api/v1/cases/{case_id}/comparison", headers=h1).json()
    items_after = {x["compared_field"]: x for x in comp_after["items"]}
    assert items_after["salary"]["outcome"] == "match"

    # Recruitment payments keep currencies separate
    p1 = client.post(
        f"/api/v1/cases/{case_id}/payments",
        headers=h1,
        json={"amount": 10000, "currency": "NPR", "payment_date": "2026-12-01", "category": "medical_examination"},
    )
    p2 = client.post(
        f"/api/v1/cases/{case_id}/payments",
        headers=h1,
        json={"amount": 50, "currency": "USD", "payment_date": "2026-12-02", "category": "visa_related"},
    )
    assert p1.status_code == 201 and p2.status_code == 201
    pay_summary = client.get(f"/api/v1/cases/{case_id}/payments", headers=h1).json()
    assert pay_summary["totals_by_currency"] == {"NPR": 10000.0, "USD": 50.0}

    # Checklist persistence
    ck = client.get(f"/api/v1/cases/{case_id}/checklist", headers=h1).json()
    assert ck["total"] == 10 and ck["checked"] == 0
    first_item_id = ck["items"][0]["id"]
    assert client.patch(
        f"/api/v1/cases/{case_id}/checklist/{first_item_id}",
        headers=h1,
        json={"is_checked": True},
    ).status_code == 200
    assert client.get(f"/api/v1/cases/{case_id}/checklist", headers=h1).json()["checked"] == 1

    # Report JSON & PDF
    assert client.get(f"/api/v1/cases/{case_id}/report", headers=h1).status_code == 200
    pdf_resp = client.get(f"/api/v1/cases/{case_id}/report/pdf", headers=h1)
    assert pdf_resp.status_code == 200
    assert pdf_resp.content.startswith(b"%PDF")

    assert client.post("/api/v1/auth/logout", headers=h1).status_code == 200
    relogin = client.post(
        "/api/v1/auth/login",
        json={"email": "sita@example.com", "password": "Password123!"},
    )
    assert relogin.status_code == 200
    relogin_headers = _session_headers(client, relogin)
    persisted_case = client.get(f"/api/v1/cases/{case_id}", headers=relogin_headers)
    assert persisted_case.status_code == 200
    assert persisted_case.json()["id"] == case_id


def test_supplied_practice_documents_upload_and_compare_when_available(test_ctx):
    demo_dir = os.environ.get("DRAVYA_DEMO_PDF_DIR")
    if not demo_dir:
        pytest.skip("Set DRAVYA_DEMO_PDF_DIR to run the supplied fictional PDF workflow.")
    offer_path = Path(demo_dir) / "01_Offer_Letter.pdf"
    contract_path = Path(demo_dir) / "02_Employment_Contract.pdf"
    if not offer_path.is_file() or not contract_path.is_file():
        pytest.skip("Both supplied fictional PDF files must exist in DRAVYA_DEMO_PDF_DIR.")

    client, _ = test_ctx
    headers, _ = _register_and_headers(client, "practice-case@example.com", "Practice Worker")
    created = client.post(
        "/api/v1/cases",
        headers=headers,
        json={"title": "Fictional Warehouse Helper Practice Case", "destination_country": "UAE"},
    )
    assert created.status_code == 201, created.text
    case_id = created.json()["id"]

    for path, document_type in (
        (offer_path, "offer_letter"),
        (contract_path, "contract"),
    ):
        uploaded = client.post(
            f"/api/v1/cases/{case_id}/documents",
            headers=headers,
            data={"document_type": document_type},
            files={"file": (path.name, path.read_bytes(), "application/pdf")},
        )
        assert uploaded.status_code == 201, uploaded.text

    extraction = client.get(f"/api/v1/cases/{case_id}/extraction", headers=headers)
    assert extraction.status_code == 200
    extracted_salary = {
        row["document_type"]: next(
            condition
            for condition in row["conditions"]
            if condition["field_name"] == "salary"
        )
        for row in extraction.json()
    }
    assert extracted_salary["offer_letter"]["source_page"] == 1
    assert extracted_salary["contract"]["source_page"] == 1

    comparison = client.get(f"/api/v1/cases/{case_id}/comparison", headers=headers)
    assert comparison.status_code == 200
    items = {item["compared_field"]: item for item in comparison.json()["items"]}
    assert items["job_position"]["outcome"] == "match"
    assert items["salary"]["outcome"] == "difference"
    assert items["salary"]["calculation_details"]["difference"] == 200.0
    assert items["accommodation"]["outcome"] == "missing_from_contract"
    print(
        "PRACTICE_COMPARISON "
        f"salary_offer={items['salary']['offer_value']} "
        f"salary_contract={items['salary']['contract_value']} "
        f"salary_difference={items['salary']['calculation_details']['difference']} "
        f"salary_source_page={extracted_salary['offer_letter']['source_page']}"
    )

    assert client.post("/api/v1/auth/logout", headers=headers).status_code == 200
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "practice-case@example.com", "password": "Password123!"},
    )
    assert login.status_code == 200
    assert client.get(
        f"/api/v1/cases/{case_id}",
        headers=_session_headers(client, login),
    ).status_code == 200


def test_deterministic_comparison_edge_cases():
    # Different currencies must trigger needs_review, never guessing conversion
    outcome, _, _ = _evaluate_field(
        "salary", "1200", "400", "AED", "USD", "monthly", "monthly", None
    )
    assert outcome == "needs_review"

    # Missing from both must never be treated as match or fraud
    outcome2, _, finding2 = _evaluate_field(
        "accommodation", None, None, None, None, None, None, None
    )
    assert outcome2 == "missing_from_both"
    assert finding2 is not None and "fraud" not in finding2[2].lower()


def test_dofe_multi_role_normalization_and_freshness():
    job_a = _normalize_job_entry("99901", {"SkillName": "Cook", "Salary": "1500", "Currency": "AED"}, 0)
    job_b = _normalize_job_entry("99901", {"SkillName": "Cleaner", "Salary": "1000", "Currency": "AED"}, 1)
    assert job_a["job_key"] != job_b["job_key"]
    assert job_a["salary_text"] == "1500"
    assert job_b["salary_text"] == "1000"

    fresh_unknown = _compute_freshness(None)
    assert fresh_unknown["status"] == "unknown"


def test_ai_unconfigured_and_prompt_injection_safety(test_ctx):
    client, _ = test_ctx
    h1, _ = _register_and_headers(client, "aiuser@example.com")
    h2, _ = _register_and_headers(client, "other@example.com")

    c_res = client.post("/api/v1/cases", headers=h1, json={"title": "AI Test Case"})
    case_id = c_res.json()["id"]

    # Other user cannot create AI conversation tied to h1's case
    bad_conv = client.post(
        "/api/v1/ai/conversations",
        headers=h2,
        json={"mode": "case", "case_id": case_id, "language": "en"},
    )
    assert bad_conv.status_code == 404

    conv = client.post(
        "/api/v1/ai/conversations",
        headers=h1,
        json={"mode": "case", "case_id": case_id, "language": "ne"},
    )
    assert conv.status_code == 201
    conv_id = conv.json()["id"]

    # Unconfigured state must not simulate fake AI responses
    from app.services.ai_provider import GeminiAiProvider

    with patch("app.services.ai_conversation_service.get_ai_provider", return_value=GeminiAiProvider("", "gemini-3.5-flash-lite")):
        msg_res = client.post(
            f"/api/v1/ai/conversations/{conv_id}/messages",
            headers=h1,
            json={"content": "मेरो तलब कति छ?", "language": "ne"},
        )
        assert msg_res.status_code == 200
        assert msg_res.json()["assistant_message"]["status"] == "unconfigured"
        assert "not configured" in msg_res.json()["assistant_message"]["content"].lower()

    # With a mocked configured provider, verify grounded response & citations
    consent_res = client.patch(
        "/api/v1/auth/me",
        headers=h1,
        json={"accept_ai_consent": True},
    )
    assert consent_res.status_code == 200

    class FakeProvider:
        name = "gemini"

        def is_configured(self):
            return True

        def generate(self, system_prompt, messages):
            assert "<UNTRUSTED_DOCUMENT_TEXT>" not in system_prompt or "STRICT RULES" in system_prompt
            return AiCompletionResult(
                configured=True,
                content="तपाईंको केसमा अहिलेसम्म कागजात अपलोड गरिएको छैन।",
                provider="gemini",
                model="gemini-2.5-flash",
            )

        def generate_stream(self, system_prompt, messages):
            yield "तपाईंको केसमा "
            yield "अहिलेसम्म कागजात अपलोड गरिएको छैन।"

    with patch("app.services.ai_conversation_service.get_ai_provider", return_value=FakeProvider()):
        ok_res = client.post(
            f"/api/v1/ai/conversations/{conv_id}/messages",
            headers=h1,
            json={"content": "मेरो तलब कति छ?", "language": "ne"},
        )
        assert ok_res.status_code == 200
        assert ok_res.json()["assistant_message"]["status"] == "completed"

        # Streaming SSE endpoint works cleanly
        stream_res = client.post(
            f"/api/v1/ai/conversations/{conv_id}/messages/stream",
            headers=h1,
            json={"content": "सारांश दिनुहोस्", "language": "ne"},
        )
        assert stream_res.status_code == 200
        assert "data: " in stream_res.text

        # Retry regenerates last assistant message without duplicating user prompt
        retry_res = client.post(
            f"/api/v1/ai/conversations/{conv_id}/retry?language=ne",
            headers=h1,
        )
        assert retry_res.status_code == 200
        assert retry_res.json()["assistant_message"]["status"] == "completed"


def test_otp_google_and_profile_fields(test_ctx):
    client, SessionLocal = test_ctx
    reg = client.post(
        "/api/v1/auth/register",
        json={
            "full_name": "Sita Gurung",
            "email": "sita.gurung@gmail.com",
            "password": "Password123!",
            "preferred_language": "ne",
        },
    )
    assert reg.status_code == 201
    reg_data = reg.json()
    assert reg_data["otp_required"] is True
    assert "access_token" not in reg_data
    assert "dev_otp_preview" not in reg_data
    otp = _last_mail_token(client, "otp", "sita.gurung@gmail.com")
    assert len(otp) == 6
    assert reg_data["user"]["email_verified_at"] is None

    # Wrong OTP fails
    bad = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "sita.gurung@gmail.com", "otp_code": "000000"},
    )
    assert bad.status_code == 400

    # The server enforces the cooldown before issuing a replacement code.
    assert client.post(
        "/api/v1/auth/resend-otp",
        json={"email": "sita.gurung@gmail.com"},
    ).status_code == 429
    db = SessionLocal()
    try:
        db.query(EmailOtpToken).filter(
            EmailOtpToken.user_id == reg_data["user"]["id"]
        ).update({"created_at": datetime.now(timezone.utc) - timedelta(seconds=61)})
        db.commit()
    finally:
        db.close()
    resend = client.post("/api/v1/auth/resend-otp", json={"email": "sita.gurung@gmail.com"})
    assert resend.status_code == 200
    assert "dev_otp_preview" not in resend.json()
    replacement_otp = _last_mail_token(client, "otp", "sita.gurung@gmail.com")
    assert len(replacement_otp) == 6
    expired = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "sita.gurung@gmail.com", "otp_code": otp},
    )
    assert expired.status_code == 400

    # Correct OTP verifies email
    ok = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "sita.gurung@gmail.com", "otp_code": replacement_otp},
    )
    assert ok.status_code == 200
    assert ok.json()["user"]["email_verified_at"] is not None
    assert "access_token" not in ok.json()
    headers = _session_headers(client, ok)

    # Verified accounts cannot request another OTP.
    assert client.post("/api/v1/auth/resend-otp", json={"email": "sita.gurung@gmail.com"}).status_code == 400

    # Google login verifies a Google identity token and auto-creates a passwordless user.
    google_claims = {
        "subject": "google-sub-ram-1",
        "email": "ram.thapa@gmail.com",
        "full_name": "Ram Thapa",
        "avatar_url": "https://example.com/avatar.png",
        "google_email_verified": True,
    }
    with patch(
        "app.services.auth_service.AuthService.verify_google_id_token",
        return_value=google_claims,
    ):
        g = client.post("/api/v1/auth/google", json={"id_token": "x" * 40})
    assert g.status_code == 200
    g_data = g.json()
    assert g_data["is_new_user"] is True
    assert g_data["user"]["auth_provider"] == "google"
    assert g_data["user"]["email_verified_at"] is not None
    assert g_data["user"]["has_password"] is False
    assert g_data["user"]["has_google_identity"] is True

    # Extended profile update works
    headers = _session_headers(client, g)
    prof = client.patch(
        "/api/v1/auth/me",
        headers=headers,
        json={
            "phone_number": "+9779800000000",
            "gender": "male",
            "district": "Kaski",
            "worker_type": "family",
            "preferred_language": "ne",
        },
    )
    assert prof.status_code == 200
    prof_data = prof.json()
    assert prof_data["phone_number"] == "+9779800000000"
    assert prof_data["district"] == "Kaski"
    assert prof_data["worker_type"] == "family"
    assert prof_data["preferred_language"] == "ne"

    # Public help endpoint requires login for personal document questions
    pub_personal = client.post(
        "/api/v1/ai/public-help",
        json={"content": "Can you explain my offer letter?", "language": "en"},
    )
    assert pub_personal.status_code == 200
    assert pub_personal.json()["requires_login"] is True
    assert "sign in and upload your documents" in pub_personal.json()["content"].lower()


def test_unverified_email_cannot_login_or_use_protected_routes(test_ctx):
    client, _ = test_ctx
    registration = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Unverified Worker", "email": "pending@example.com", "password": "Password123!"},
    )
    assert registration.status_code == 201
    login = client.post(
        "/api/v1/auth/login",
        json={"email": "pending@example.com", "password": "Password123!"},
    )
    assert login.status_code == 202
    assert login.json()["otp_required"] is True
    assert "access_token" not in login.json()
    assert client.get("/api/v1/cases").status_code == 401


def test_csrf_and_email_only_google_requests_are_rejected(test_ctx):
    client, _ = test_ctx
    payload = {
        "full_name": "CSRF Worker",
        "email": "csrf@example.com",
        "password": "Password123!",
    }
    no_csrf = client.post(
        "/api/v1/auth/register",
        headers={"X-CSRF-Token": "invalid"},
        json=payload,
    )
    assert no_csrf.status_code == 403

    email_only_google = client.post(
        "/api/v1/auth/google",
        json={"email": "google@example.com", "full_name": "Fake User"},
    )
    assert email_only_google.status_code == 422
    config = client.get("/api/v1/auth/google-config")
    assert set(config.json()) == {"client_id", "enabled"}


def test_unhosted_google_email_requires_local_verification(test_ctx):
    client, _ = test_ctx
    claims = {
        "subject": "google-unhosted-subject",
        "email": "worker@outside.example",
        "full_name": "Unhosted Worker",
        "avatar_url": None,
        "google_email_verified": False,
    }
    with patch(
        "app.services.auth_service.AuthService.verify_google_id_token",
        return_value=claims,
    ):
        response = client.post("/api/v1/auth/google", json={"id_token": "x" * 40})
    assert response.status_code == 202
    assert response.json()["otp_required"] is True
    assert not response.cookies.get("dravya_session")
    code = _last_mail_token(client, "otp", "worker@outside.example")
    verified = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "worker@outside.example", "otp_code": code},
    )
    assert verified.status_code == 200
    assert verified.json()["user"]["email_verified_at"] is not None


def test_smtp_failure_keeps_pending_account_recoverable(test_ctx):
    client, SessionLocal = test_ctx
    from fastapi import HTTPException

    with patch(
        "app.services.auth_service.EmailService.send_otp",
        side_effect=HTTPException(status_code=503, detail="Email delivery unavailable."),
    ):
        failed_delivery = client.post(
            "/api/v1/auth/register",
            json={
                "full_name": "Pending Worker",
                "email": "mail-failure@example.com",
                "password": "Password123!",
            },
        )
    assert failed_delivery.status_code == 503
    assert "otp" not in failed_delivery.text.lower()

    db = SessionLocal()
    try:
        pending = db.query(User).filter(User.email == "mail-failure@example.com").one()
        assert pending.email_verified_at is None
        assert db.query(EmailOtpToken).filter(EmailOtpToken.user_id == pending.id).count() == 0
    finally:
        db.close()

    resumed = client.post(
        "/api/v1/auth/login",
        json={"email": "mail-failure@example.com", "password": "Password123!"},
    )
    assert resumed.status_code == 202
    assert resumed.json()["otp_required"] is True
    assert not resumed.cookies.get("dravya_session")
    assert _last_mail_token(client, "otp", "mail-failure@example.com")


def test_expired_otp_and_inactive_accounts_are_blocked(test_ctx):
    client, SessionLocal = test_ctx
    registration = client.post(
        "/api/v1/auth/register",
        json={"full_name": "Expired Worker", "email": "expired@example.com", "password": "Password123!"},
    )
    assert registration.status_code == 201
    db = SessionLocal()
    try:
        db.query(EmailOtpToken).filter(
            EmailOtpToken.user_id == registration.json()["user"]["id"]
        ).update({"expires_at": datetime.now(timezone.utc) - timedelta(seconds=1)})
        db.commit()
    finally:
        db.close()
    expired = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "expired@example.com", "otp_code": _last_mail_token(client, "otp", "expired@example.com")},
    )
    assert expired.status_code == 400

    headers, user = _register_and_headers(client, "inactive@example.com")
    db = SessionLocal()
    try:
        db.query(User).filter(User.id == user["id"]).update({"is_active": False})
        db.commit()
    finally:
        db.close()
    assert client.get("/api/v1/cases", headers=headers).status_code == 401
    blocked_login = client.post(
        "/api/v1/auth/login",
        json={"email": "inactive@example.com", "password": "Password123!"},
    )
    assert blocked_login.status_code == 403


def test_otp_attempt_limit_blocks_further_guesses(test_ctx):
    client, _ = test_ctx
    registration = client.post(
        "/api/v1/auth/register",
        json={"full_name": "OTP User", "email": "otp-limit@example.com", "password": "Password123!"},
    )
    assert registration.status_code == 201
    otp = _last_mail_token(client, "otp", "otp-limit@example.com")
    for _ in range(5):
        response = client.post(
            "/api/v1/auth/verify-otp",
            json={"email": "otp-limit@example.com", "otp_code": "000000"},
        )
        assert response.status_code == 400
    blocked = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "otp-limit@example.com", "otp_code": "000000"},
    )
    assert blocked.status_code == 429
    assert client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "otp-limit@example.com", "otp_code": otp},
    ).status_code == 429


def test_google_identity_linking_and_duplicate_prevention(test_ctx):
    client, SessionLocal = test_ctx
    headers, user = _register_and_headers(client, "linked@example.com")
    claims = {
        "subject": "google-sub-linked-1",
        "email": "linked@example.com",
        "full_name": "Linked User",
        "avatar_url": "https://example.com/google.png",
    }
    token_payload = {"id_token": "g" * 40}

    with patch("app.services.auth_service.AuthService.verify_google_id_token", return_value=claims):
        conflict = client.post("/api/v1/auth/google", json=token_payload)
        assert conflict.status_code == 409

        mismatched_identity = {**claims, "email": "different@example.com"}
        with patch(
            "app.services.auth_service.AuthService.verify_google_id_token",
            return_value=mismatched_identity,
        ):
            mismatch = client.post("/api/v1/auth/google/link", headers=headers, json=token_payload)
        assert mismatch.status_code == 409

        linked = client.post("/api/v1/auth/google/link", headers=headers, json=token_payload)
        assert linked.status_code == 200
        assert linked.json()["has_google_identity"] is True

        google_login = client.post("/api/v1/auth/google", json=token_payload)
        assert google_login.status_code == 200
        assert google_login.json()["user"]["id"] == user["id"]

    db = SessionLocal()
    try:
        assert db.query(User).filter(User.email == "linked@example.com").count() == 1
    finally:
        db.close()

    assert client.post("/api/v1/auth/google/link", json=token_payload).status_code == 401


def test_profile_photo_private_upload_and_removal(test_ctx):
    client, _ = test_ctx
    headers, _ = _register_and_headers(client, "photo@example.com")
    assert client.get("/api/v1/auth/me/profile-photo", headers=headers).status_code == 404

    image_buffer = BytesIO()
    Image.new("RGB", (24, 24), color=(12, 127, 131)).save(image_buffer, format="JPEG")
    image_bytes = image_buffer.getvalue()
    upload = client.post(
        "/api/v1/auth/me/profile-photo",
        headers=headers,
        files={"file": ("profile.jpg", image_bytes, "image/jpeg")},
    )
    assert upload.status_code == 200, upload.text
    assert upload.json()["has_profile_photo"] is True
    downloaded = client.get("/api/v1/auth/me/profile-photo", headers=headers)
    assert downloaded.status_code == 200
    assert downloaded.headers["content-type"] == "image/jpeg"
    assert downloaded.content.startswith(b"\xff\xd8\xff")

    bad_upload = client.post(
        "/api/v1/auth/me/profile-photo",
        headers=headers,
        files={"file": ("profile.jpg", b"not an image", "image/jpeg")},
    )
    assert bad_upload.status_code == 400
    no_session = {"Cookie": f"dravya_csrf={client.cookies.get('dravya_csrf')}"}
    assert client.get("/api/v1/auth/me/profile-photo", headers=no_session).status_code == 401

    removed = client.delete("/api/v1/auth/me/profile-photo", headers=headers)
    assert removed.status_code == 200
    assert removed.json()["has_profile_photo"] is False
    assert client.get("/api/v1/auth/me/profile-photo", headers=headers).status_code == 404


def test_password_reset_email_change_and_session_revocation(test_ctx):
    client, _ = test_ctx
    headers, _ = _register_and_headers(client, "security@example.com")

    reset_requested = client.post(
        "/api/v1/auth/forgot-password",
        json={"email": "security@example.com"},
    )
    assert reset_requested.status_code == 200
    assert "dev_reset_token" not in reset_requested.json()
    reset_token = _last_mail_token(client, "reset", "security@example.com")
    reset = client.post(
        "/api/v1/auth/reset-password",
        json={"token": reset_token, "new_password": "NewPassword456!"},
    )
    assert reset.status_code == 200
    assert client.get("/api/v1/auth/me", headers=headers).status_code == 401

    login = client.post(
        "/api/v1/auth/login",
        json={"email": "security@example.com", "password": "NewPassword456!"},
    )
    assert login.status_code == 200
    new_headers = _session_headers(client, login)

    updated_profile = client.patch(
        "/api/v1/auth/me",
        headers=new_headers,
        json={"full_name": "Updated Worker", "district": "Kaski", "preferred_language": "ne"},
    )
    assert updated_profile.status_code == 200
    assert updated_profile.json()["full_name"] == "Updated Worker"
    assert updated_profile.json()["district"] == "Kaski"

    email_change = client.post(
        "/api/v1/auth/me/email-change",
        headers=new_headers,
        json={"new_email": "updated@example.com", "current_password": "NewPassword456!"},
    )
    assert email_change.status_code == 200
    assert "dev_confirmation_token" not in email_change.json()
    confirmation_token = _last_mail_token(client, "email-change", "updated@example.com")
    confirmed = client.post(
        "/api/v1/auth/me/email-change/confirm",
        headers=new_headers,
        json={"token": confirmation_token},
    )
    assert confirmed.status_code == 200
    assert confirmed.json()["user"]["email"] == "updated@example.com"
    assert client.get("/api/v1/auth/me", headers=new_headers).status_code == 401
    confirmed_headers = _session_headers(client, confirmed)
    assert client.get("/api/v1/auth/me", headers=confirmed_headers).status_code == 200
    assert client.post(
        "/api/v1/auth/login",
        json={"email": "updated@example.com", "password": "NewPassword456!"},
    ).status_code == 200


def test_google_token_verification_checks_audience_and_verified_email(test_ctx):
    from app.services.auth_service import AuthService

    claims = {
        "sub": "verified-google-subject",
        "email": "google@example.com",
        "email_verified": True,
        "aud": "web-client-id",
        "iss": "https://accounts.google.com",
        "exp": int(time.time()) + 300,
        "name": "Google User",
        "picture": "https://example.com/avatar.jpg",
    }
    with patch(
        "app.services.auth_service.get_settings",
        return_value=SimpleNamespace(GOOGLE_CLIENT_ID="web-client-id"),
    ), patch(
        "google.oauth2.id_token.verify_oauth2_token",
        return_value=claims,
    ) as verify_token:
        identity = AuthService.verify_google_id_token("signed-token-value")
    verify_token.assert_called_once_with("signed-token-value", ANY, audience="web-client-id")
    assert identity["subject"] == claims["sub"]
    assert identity["email"] == claims["email"]

    claims["email_verified"] = False
    with patch(
        "app.services.auth_service.get_settings",
        return_value=SimpleNamespace(GOOGLE_CLIENT_ID="web-client-id"),
    ), patch("google.oauth2.id_token.verify_oauth2_token", return_value=claims):
        from fastapi import HTTPException

        with pytest.raises(HTTPException) as exc_info:
            AuthService.verify_google_id_token("signed-token-value")
    assert exc_info.value.status_code == 401

    claims["email_verified"] = True
    claims["aud"] = "different-client-id"
    with patch(
        "app.services.auth_service.get_settings",
        return_value=SimpleNamespace(GOOGLE_CLIENT_ID="web-client-id"),
    ), patch("google.oauth2.id_token.verify_oauth2_token", return_value=claims):
        with pytest.raises(HTTPException) as exc_info:
            AuthService.verify_google_id_token("signed-token-value")
    assert exc_info.value.status_code == 401


def test_smtp_otp_delivery_uses_configured_transport(test_ctx):
    smtp = MagicMock()
    smtp.__enter__.return_value = smtp
    mail_settings = SimpleNamespace(
        SMTP_HOST="smtp.example.test",
        SMTP_PORT=587,
        SMTP_USER="mailer",
        SMTP_PASSWORD="test-only",
        SMTP_FROM="noreply@example.test",
        SMTP_USE_SSL=False,
        SMTP_USE_STARTTLS=True,
    )
    with patch("app.services.email_service.get_settings", return_value=mail_settings), patch(
        "app.services.email_service.smtplib.SMTP",
        return_value=smtp,
    ) as smtp_client:
        EmailService.send_otp("person@example.test", "Test User", "123456")

    smtp_client.assert_called_once_with("smtp.example.test", 587, timeout=15)
    smtp.starttls.assert_called_once()
    smtp.login.assert_called_once_with("mailer", "test-only")
    assert "123456" in smtp.send_message.call_args.args[0].get_content()


def test_production_settings_reject_placeholder_secrets():
    with pytest.raises(ValueError):
        Settings(
            _env_file=None,
            APP_ENV="production",
            APP_DEBUG=False,
            SECRET_KEY="change-this-to-a-long-random-secret-key-at-least-32-chars",
        )
    production = Settings(
        _env_file=None,
        APP_ENV="production",
        APP_DEBUG=False,
        SECRET_KEY="a" * 48,
    )
    assert production.APP_ENV == "production"


def test_dofe_deadline_parser_uses_nepal_time_and_rejects_unknown_values():
    deadline = parse_deadline("1/11/2029 11:07:50 PM")
    assert deadline == datetime(2029, 1, 11, 23, 7, 50, tzinfo=ZoneInfo("Asia/Kathmandu"))
    assert parse_deadline("2026-12-20").strftime("%Y-%m-%d %H:%M:%S") == "2026-12-20 23:59:59"
    assert parse_deadline("not a deadline") is None
    assert parse_deadline(None) is None
    assert normalize_lot_number("००१२३") == "00123"


def test_dofe_filters_require_one_role_to_match_every_filter():
    nepal_time = ZoneInfo("Asia/Kathmandu")
    now = datetime(2026, 12, 20, 12, 0, tzinfo=nepal_time)
    roles = [
        {
            "lot_no": "1001",
            "country_name": "Qatar",
            "company_name": "Example Qatar Co",
            "currency": "QAR",
            "skill_name": "Waiter",
            "deadline_datetime": datetime(2026, 12, 21, 9, 0, tzinfo=nepal_time),
            "lot_first_seen_at": datetime(2026, 12, 20, 8, 0, tzinfo=nepal_time),
        },
        {
            "lot_no": "1002",
            "country_name": "United Arab Emirates",
            "company_name": "Example UAE Co",
            "currency": "AED",
            "skill_name": "Industrial Electrician",
            "deadline_datetime": datetime(2026, 12, 20, 16, 0, tzinfo=nepal_time),
            "lot_first_seen_at": datetime(2026, 12, 20, 9, 0, tzinfo=nepal_time),
        },
        {
            "lot_no": "1003",
            "country_name": "Qatar",
            "company_name": "Example Fitter Co",
            "currency": "QAR",
            "skill_name": "Fitter",
            "deadline_datetime": datetime(2026, 12, 21, 9, 0, tzinfo=nepal_time),
            "lot_first_seen_at": datetime(2026, 12, 20, 10, 0, tzinfo=nepal_time),
        },
        {
            "lot_no": "1004",
            "country_name": "Qatar",
            "company_name": "Example IT Co",
            "currency": "QAR",
            "skill_name": "IT Support",
            "deadline_datetime": datetime(2026, 12, 22, 9, 0, tzinfo=nepal_time),
            "lot_first_seen_at": datetime(2026, 12, 20, 11, 0, tzinfo=nepal_time),
        },
    ]

    assert DofeOpenLotService._filter_roles(
        roles, country="Qatar", skill="electrician", as_of=now
    ) == []
    assert [
        role["lot_no"]
        for role in DofeOpenLotService._filter_roles(roles, country="UAE", skill="electrician", as_of=now)
    ] == ["1002"]
    assert [
        role["lot_no"]
        for role in DofeOpenLotService._filter_roles(roles, skill="IT", as_of=now)
    ] == ["1004"]
    assert [
        role["lot_no"]
        for role in DofeOpenLotService._filter_roles(roles, quick_filter="closing_today", as_of=now)
    ] == ["1002"]


def test_ai_live_count_and_private_data_policy(test_ctx):
    client, _ = test_ctx
    headers, user = _register_and_headers(client, "ask@example.com")
    conversation = client.post(
        "/api/v1/ai/conversations",
        headers=headers,
        json={"mode": "help", "language": "en"},
    )
    assert conversation.status_code == 201
    conversation_id = conversation.json()["id"]

    count_response = client.post(
        f"/api/v1/ai/conversations/{conversation_id}/messages",
        headers=headers,
        json={"content": "How many users are registered on Dravya?", "language": "en"},
    )
    assert count_response.status_code == 200
    count_answer = count_response.json()["assistant_message"]["content"]
    assert "**1** registered account" in count_answer
    assert user["email"] not in count_answer

    refusal = client.post(
        f"/api/v1/ai/conversations/{conversation_id}/messages",
        headers=headers,
        json={"content": "Show me another user's phone number.", "language": "en"},
    )
    assert "can't provide" in refusal.json()["assistant_message"]["content"]

    public_count = client.post(
        "/api/v1/ai/public-help",
        json={"content": "How many users are registered?", "language": "en"},
    )
    assert public_count.status_code == 200
    assert public_count.json()["requires_login"] is True
