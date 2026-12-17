# Dravya — Project Structure & MVC-Inspired Architecture

Dravya uses a **React + JavaScript + Vite** frontend and a **Python + FastAPI + PostgreSQL** backend, organised into an MVC-inspired separation so each layer has a single clear responsibility.

---

## 1. Backend Architecture (`backend/app/`)

```text
backend/app/
├── api/
│   ├── routes/             # MVC Controllers: FastAPI route handlers (auth, cases, documents, ai, public, admin)
│   └── v1/                 # Backwards-compatible v1 router re-exports
├── core/                   # Application configuration (config.py), JWT/password security, rate limiting
├── db/                     # Database engine, SessionLocal, and schema initialization (database.py)
├── models/                 # MVC Models: SQLAlchemy ORM models in isolated `dravya` schema
├── repositories/           # Data-access helpers encapsulating SQLAlchemy queries
├── schemas/                # Pydantic request/response validation schemas
├── services/               # Business logic: auth, extraction, OCR, comparison, DOFE lookup, AI, reports
└── main.py                 # FastAPI application factory & router registration
```

### Key Modules
- **`models/`**: `User`, `UserAuthIdentity`, `UserSession`, `EmailOtpToken`, `EmailChangeToken`, `VerificationCase`, `Document`, `ExtractedCondition`, `Comparison`, `Finding`, `RecruitmentPayment` (expense log), `VerificationChecklistItem`, `AiConversation`, `AiMessage`, `AuditLog`.
- **`db/database.py`**: Manages SQLAlchemy engine and session lifecycle. Application tables live in the isolated `dravya` schema; `public.dofe_*` tables collected by `n8n` are queried read-only.
- **`repositories/`**: Encapsulates reusable PostgreSQL queries (e.g., `user_repository.py`, `case_repository.py`, `dofe_repository.py`).
- **`services/`**:
  - `auth_service.py` & `email_service.py`: Verified email signup/login, OTP/password-reset/email-change delivery, Google ID-token verification, identity linking and session management.
  - `profile_service.py`: Validates, normalizes, stores and removes private profile photos.
  - `document_extraction_service.py` & `ocr_service.py`: PDF/image text extraction with page citations.
  - `comparison_service.py`: Deterministic field-by-field comparison across Offer Letter, Contract, and DOFE snapshot.
  - `dofe_reference_service.py`: Read-only search across `public.dofe_reference_jobs`, `public.dofe_reference_snapshot`, and `public.dofe_lots`.
  - `ai_conversation_service.py` & `context_retrieval_service.py`: Grounded, prompt-injection-fenced Ask Dravya AI with SSE streaming.
- **`api/routes/`**: HTTP controllers (`auth_routes.py`, `case_routes.py`, `document_routes.py`, `dofe_reference_routes.py`, `ai_routes.py`, `admin_routes.py`) mounted under `/api/v1`.

---

## 2. Frontend Architecture (`frontend/src/`)

```text
frontend/src/
├── api/                    # HTTP client & authorized fetch/download helpers (client.js)
├── assets/                 # Local SVG/media assets
├── components/             # Reusable UI (layout/SiteHeader, layout/SiteFooter, auth/*, home/*, StatusBadge, CaseSubNav)
├── context/                # Shared React state (AuthContext.jsx, I18nContext.jsx)
├── features/               # Feature-specific helpers (e.g., DOFE search & verification helpers)
├── hooks/                  # Reusable React hooks (useDebounce.js, useDocumentTitle.js)
├── i18n/                   # English & Nepali localization (locales/en.json, locales/ne.json, translations.js)
├── pages/                  # Route-level View screens (HomePage, DashboardPage, CasesPages, etc.)
├── App.jsx                 # Client-side routing & authentication guards
└── main.jsx                # React DOM entry point
```

---

## 3. Data Flow (React ↔ FastAPI ↔ PostgreSQL)
1. **React View (`pages/` / `components/`)** collects user input and calls **`api/client.js`** (adding the Bearer JWT token when authenticated).
2. **FastAPI Controller (`api/routes/`)** validates the payload with **Pydantic (`schemas/`)** and enforces rate limits and permissions (`core/security.py`).
3. **Service Layer (`services/`)** executes business rules (extraction, deterministic comparison, AI grounding) and reads/writes via **Repositories & Models (`repositories/`, `models/`)**.
4. **PostgreSQL (`dravya_db`)** persists worker data in the `dravya` schema while **n8n** independently populates `public.dofe_*`, which Dravya reads without modifying.
