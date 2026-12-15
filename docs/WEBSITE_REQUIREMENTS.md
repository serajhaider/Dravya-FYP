# Dravya — Website Requirements & Page Map

**Project Title:** Dravya: Design and Development of an Explainable Web Platform for Foreign Employment Contract Discrepancy and Recruitment Risk Analysis among Nepali Migrant Workers  
**Purpose:** Independent web-based decision-support platform helping Nepali migrant workers and families review foreign employment offers, compare contracts, inspect collected DOFE records, total expenses, and prepare specific questions before signing or paying fees.

---

## 1. Page Map & User Journeys

| Visitor and need | Screen or action | Outcome |
| --- | --- | --- |
| A worker has an advertisement or a lot number | `/` → `/references` → `/references/:lot` | Find the relevant employer and role, see when the record was collected and open the source. |
| A family member has two letters but no account | Salary comparison → checklist → questions | Check differences and copy or print a short bilingual list. |
| A worker has already paid expenses | Expense calculator → private case if desired | Total the amounts and know which receipts to keep. |
| A worker wants a saved review | Register or sign in → verification if required → `/cases/create` | Upload, correct extracted terms, select a reference, compare, inspect evidence and save follow-up work. |
| A returning worker needs to continue | `/dashboard` → `/cases` → owned case | Resume the document review, expenses, checklist, report or case questions. |
| A visitor needs help | `/help`, `/contact` or an official link | Reach the correct service without sending private files to a public form. |
| An administrator checks collection or feedback | Protected admin routes | Review source dates, collection status, failures and feedback. |

---

## 2. Screen Responsibilities & Empty / Missing-Data Handling

- **Home (`/`):** Immediate access without registration to (1) **Sample / Interactive Salary Comparison** (decimal-safe, currency-safe), (2) **Public DOFE Search** (`lot_no`, `country`, `skill`, `company`, `agency`), (3) **Collected DOFE Records Preview** (3 recent lots), (4) **6-Step How Dravya Works + 4 Core Tools**, (5) **Guest Expense Calculator** (examples separated from user entries), (6) **9-Point Pre-Departure Checklist** generating bilingual printable questions, and (7) **Privacy & FAQ**.
- **DOFE Reference Search (`/references` & `/references/:lot`, alias `/dofe-search`):** Synced with URL search parameters (`lot_no`, `country`, `skill`, `company`, `agency`, `currency`, `page`, `page_size`). Displays distinct loading, empty, stale-snapshot, unknown-date, and DB-offline states without exposing raw server errors. Multi-role lots display every role separately and require explicit role selection before linking to a case.
- **Worker Authentication (`/register`, `/verify-otp`, `/login`, `/forgot-password`, `/reset-password`):** Supports Email + 6-digit OTP and Google Sign-In, preserving validated internal redirect destinations (such as `/cases/create`).
- **Private Case Workspace (`/cases/:caseId/*`):** Document upload, extraction review, deterministic comparison, evidence-linked findings, DOFE role linking, currency-grouped expense records (`/cases/:caseId/payments`), 10-item saved checklist, Ask Dravya AI (`/ai`), and JSON/PDF reports.

---

## 3. Image & Attribution Credits

- **Hero Photograph:** *Machhapuchhre above Pokhara Valley, photographed from Sarangkot* (`https://unsplash.com/photos/a-view-of-a-mountain-range-from-a-distance-xyRSoJO-Mi8`) by **Sushant Moktan** (`https://unsplash.com/@maniac96`) on Unsplash, used under the **Unsplash License** (`https://unsplash.com/license`) and served locally as `frontend/src/assets/dravya-pokhara-wide.webp` and `frontend/src/assets/dravya-pokhara-mobile.webp`.
