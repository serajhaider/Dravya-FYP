import os
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient
from fpdf import FPDF
import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.core.database import Base, get_db, get_dofe_db
from app.core.security import hash_password
from app.main import create_app
from app.models.user import User
from app.services.ai_provider import AiCompletionResult
from app.services.comparison_service import _evaluate_field
from app.services.dofe_reference_service import _compute_freshness, _normalize_job_entry


@pytest.fixture()
def test_ctx(tmp_path):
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

    # Redirect private storage to tmp_path and skip live PostgreSQL schema check during SQLite tests
    with patch("app.core.config.Settings.storage_path", new=tmp_path / "storage"), patch(
        "app.main.ensure_app_schema", return_value=None
    ), patch("app.services.document_extraction_service.SessionLocal", TestingSessionLocal):
        with TestClient(app) as client:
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


def _register_and_headers(client: TestClient, email: str, full_name: str = "Test Worker"):
    res = client.post(
        "/api/v1/auth/register",
        json={"full_name": full_name, "email": email, "password": "Password123!", "preferred_language": "en"},
    )
    assert res.status_code == 201, res.text
    token = res.json()["access_token"]
    return {"Authorization": f"Bearer {token}"}, res.json()["user"]


def test_auth_and_role_permissions(test_ctx):
    client, SessionLocal = test_ctx
    headers, user = _register_and_headers(client, "worker1@example.com")
    assert user["role"] == "worker"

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
    admin_headers = {"Authorization": f"Bearer {login_res.json()['access_token']}"}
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
    client, _ = test_ctx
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
    otp = reg_data["dev_otp_preview"]
    assert otp and len(otp) == 6
    assert reg_data["user"]["email_verified_at"] is None

    # Wrong OTP fails
    bad = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "sita.gurung@gmail.com", "otp_code": "000000"},
    )
    assert bad.status_code == 400

    # Correct OTP verifies email
    ok = client.post(
        "/api/v1/auth/verify-otp",
        json={"email": "sita.gurung@gmail.com", "otp_code": otp},
    )
    assert ok.status_code == 200
    assert ok.json()["user"]["email_verified_at"] is not None

    # Resend OTP works
    resend = client.post("/api/v1/auth/resend-otp", json={"email": "sita.gurung@gmail.com"})
    assert resend.status_code == 200
    assert len(resend.json()["dev_otp_preview"]) == 6

    # Google login auto-creates profile in development mode
    g = client.post(
        "/api/v1/auth/google",
        json={
            "email": "ram.thapa@gmail.com",
            "full_name": "Ram Thapa",
            "avatar_url": "https://example.com/avatar.png",
        },
    )
    assert g.status_code == 200
    g_data = g.json()
    assert g_data["is_new_user"] is True
    assert g_data["user"]["auth_provider"] == "google"
    assert g_data["user"]["email_verified_at"] is not None

    # Extended profile update works
    headers = {"Authorization": f"Bearer {g_data['access_token']}"}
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
