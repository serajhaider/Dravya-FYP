# Dravya — Explainable Foreign Employment Contract Verification & Recruitment Risk Platform

**Project Title:** *Dravya: Design and Development of an Explainable Web Platform for Foreign Employment Contract Discrepancy and Recruitment Risk Analysis among Nepali Migrant Workers*

Dravya is an independent decision-support web platform built with **React + JavaScript + Vite + Tailwind CSS** (frontend), **Python + FastAPI** (backend & document/OCR processing), **PostgreSQL** (isolated `dravya` schema alongside read-only `public.dofe_*` tables), and **Google Gemini API** (behind a swappable AI provider abstraction).

> **Disclaimer:** Dravya is an independent decision-support platform. It is **not** an official Department of Foreign Employment (DOFE) service, recruitment agency, or legal-advice provider.

---

## Architecture & Key Features

1. **Public Website & Bilingual Interface (English + नेपाली)**
   - Landing page, About, How It Works, Features, Help Centre, Privacy Policy, Terms of Use, Contact/Feedback form.
   - Full English / Nepali language switcher across public, worker, AI, and settings views.
2. **Authentication & Security**
   - `bcrypt` password hashing, email OTP verification through SMTP, Google Identity Services ID-token verification, and revocable `user_sessions`.
   - Browser sessions use HttpOnly SameSite cookies with signed CSRF protection; access tokens are not stored in browser storage or URLs.
   - Password reset links are single-use, time-limited, and sent only to verified password accounts.
   - Strict per-case ownership checks on all cases, documents, findings, payments, and AI conversations.
3. **Verification Cases & Private Document Pipeline**
   - Create/edit/archive/reopen cases (with or without a DOFE lot number).
   - Magic-byte verified PDF & image upload stored outside public static directories (`backend/storage/private_documents/`).
   - Background extraction via `pypdf` + `pytesseract` (when Tesseract OCR is installed) and deterministic field extraction with page & snippet citations.
   - Human review screen preserving original extracted values separately from user-corrected values.
4. **Deterministic Document Comparison & Explainable Findings**
   - Side-by-side Offer Letter vs. Employment Contract vs. Linked DOFE Reference comparison.
   - Explicit outcomes: `match`, `difference`, `missing_from_offer`, `missing_from_contract`, `missing_from_both`, `needs_review`, `insufficient_information`.
   - Never guesses currency conversions or treats missing values as zero or fraud.
   - Print-friendly and downloadable PDF summary reports.
5. **DOFE Reference Search (Read-Only PostgreSQL Integration)**
   - Reads existing `public.dofe_lots`, `public.dofe_reference_snapshot`, `public.dofe_raw_record`, `public.dofe_lot_queue`, `public.dofe_collection_log`, and `public.dofe_reference_record` without modifying n8n's tables or queue states.
   - Supports multiple distinct job roles per DOFE lot and displays data freshness notices.
6. **Recruitment Payment Tracker & Verification Checklist**
   - Currency-separated expense totals, receipt upload/download, qualified DOFE charge comparison note.
   - 10-item persistent verification checklist per case.
7. **Ask Dravya AI (Google Gemini Primary, Swappable)**
   - Retrieval-grounded bilingual chat (Mode A: Current Case evidence; Mode B: Website Help) + Document Summary.
   - Treats uploaded document text inside `<UNTRUSTED_DOCUMENT_TEXT>` fences as passive data to prevent prompt injection.
   - Safely shows an explicit unconfigured state when `GEMINI_API_KEY` is not set.
8. **Administrator Console**
   - Live metrics, read-only DOFE collection monitoring, curated reference metadata (`dravya.reference_sources`), user management, feedback management, and audit logs.

---

## Windows PowerShell Setup Guide

### 1. Configure Backend Environment

```powershell
if (-not (Test-Path backend\.env)) {
    Copy-Item backend\.env.example backend\.env
} else {
    Write-Host "backend\.env already exists; edit it without replacing existing settings."
}
```

Edit `backend\.env` and add only missing settings; preserve the existing PostgreSQL URL and other configured values. Set a private random `SECRET_KEY`, SMTP settings, Google OAuth client ID, and optional Gemini API key. Never commit or share this file:

```env
DATABASE_URL=postgresql+psycopg://postgres:YOUR_PASSWORD@localhost:5432/YOUR_DATABASE_NAME
GEMINI_API_KEY=your_gemini_api_key_here
SMTP_HOST=smtp.gmail.com
SMTP_PORT=587
SMTP_USER=your_sender@gmail.com
SMTP_PASSWORD=your_email_app_password
SMTP_FROM=your_sender@gmail.com
GOOGLE_CLIENT_ID=your-web-oauth-client-id.apps.googleusercontent.com
```

For Google sign-in, create an OAuth **Web application** client in Google Cloud Console and add `http://localhost:5173` to its Authorized JavaScript origins. Keep the public client ID in the backend `.env`; never add a Google client secret to the frontend. For Gmail SMTP, use an App Password (not your account password), a verified sender, port 587, and STARTTLS. SMTP acceptance does not guarantee inbox placement. Set a unique `SECRET_KEY` and `APP_DEBUG=false` when `APP_ENV=production`.

### 2. Check and Run Migrations (Changes Only the `dravya` Schema)

```powershell
cd backend
.\.venv\Scripts\python.exe -m alembic upgrade head
```

Check `alembic current` and `alembic heads` first. The pending additive migration adds provider identity and email-change records plus private profile-photo metadata; it preserves existing users and cases and does not modify `public.dofe_*` or n8n data. Do not run demo seeds to test authentication.

### 3. Start Backend API Server

```powershell
cd backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
```

### 4. Start Frontend Development Server

In a second PowerShell terminal:

```powershell
cd frontend
npm run dev
```

Open **http://localhost:5173** in your browser.

---

## Running Tests

### Backend Tests (`pytest`)

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### Frontend Tests & Production Build

```powershell
cd frontend
npm test
npm run build
```
