# Dravya — Website Requirements & User Journey

**Project Title:** Dravya: Design and Development of an Explainable Web Platform for Foreign Employment Contract Discrepancy and Recruitment Risk Analysis among Nepali Migrant Workers

---

## 1. Who Will Use the Website
1. **Visitors / Prospective Migrant Workers (Unauthenticated):** Workers or family members who have received a DOFE lot number or employment offer and want to check available DOFE reference records or learn what to verify before registering.
2. **Registered Workers (Authenticated):** Nepali migrant workers (and family members assisting them) who need a private workspace to upload offer letters and contracts, compare conditions, track recruitment expenses, complete checklists, and ask questions via Ask Dravya AI.
3. **Administrators:** University/project operators who monitor DOFE data collection status (`public.dofe_*`), manage curated reference sources, review user feedback, and inspect audit logs without modifying raw DOFE records.

---

## 2. Problems Workers Face
- **Document Mismatch:** Offer letters and final employment contracts often differ in basic salary, currency, working hours, food, accommodation, or contract duration.
- **Unverified Verbal Promises:** Recruitment agents may quote a DOFE lot number or promise benefits verbally that do not appear in written documents.
- **Language & Format Barriers:** Employment contracts are frequently multi-page English PDFs or scanned photos that are difficult to read on a mobile phone.
- **Expense Opacity:** Workers may pay multiple recruitment-related charges in different currencies without a structured record.
- **Lack of Explainable Guidance:** Workers need plain-language, source-cited explanations—never black-box risk scores or automatic fraud accusations.

---

## 3. Core Actions Users Need to Perform
- **Publicly (No Login Required):**
  - Search DOFE lot numbers, countries, employers, or job positions backed by PostgreSQL (`public.dofe_*`).
  - Inspect multi-role lot details and exact snapshot retrieval timestamps.
  - Read guidance on what to verify before signing or paying, and switch between English and नेपाली.
- **Authenticated Worker Workspace:**
  - Register/sign in via Email + 6-digit OTP verification or Google Sign-In, and edit personal profile.
  - Create one verification case per employment opportunity.
  - Upload offer letters, contracts, and supporting files securely.
  - Review and correct extracted employment conditions with page citations.
  - Run deterministic comparisons across Offer Letter, Contract, and linked DOFE records.
  - Inspect plain-language findings with source evidence.
  - Record recruitment expenses grouped by currency (manual record-keeping only; no payment processing).
  - Complete a 10-item verification checklist and export JSON/PDF reports.
  - Ask **Ask Dravya AI** grounded questions in English or Nepali.
- **Administrator Console:**
  - Monitor DOFE collection queues, snapshots, jobs, and collection logs.
  - Enable/disable curated reference sources and review user feedback and audit logs.

---

## 4. Necessary Screens
- **Public:** Home (`/`), DOFE Search (`/references`), DOFE Lot Detail (`/references/:lot`), How It Works (`/how-it-works`), Help & Contact (`/help`, `/contact`), About (`/about`), Privacy & Terms (`/privacy`, `/terms`), Login (`/login`), Register (`/register`), Verify OTP (`/verify-otp`).
- **Worker Workspace:** Dashboard (`/dashboard`), My Cases (`/cases`), Create Case (`/cases/create`), Case Overview (`/cases/:caseId`), Documents (`/cases/:caseId/documents`), Extraction Review (`/cases/:caseId/extraction`), Comparison (`/cases/:caseId/comparison`), Findings (`/cases/:caseId/findings`), DOFE Reference Link (`/cases/:caseId/references`), Expense Records (`/cases/:caseId/payments`), Checklist (`/cases/:caseId/checklist`), Report (`/cases/:caseId/report`), Ask Dravya AI (`/ai`), Profile & Settings (`/settings`).
- **Administrator:** Overview (`/admin`), DOFE Monitoring (`/admin/dofe-collection`), Reference Sources (`/admin/sources`), Users (`/admin/users`), Feedback (`/admin/feedback`), Audit Logs (`/admin/audit-logs`).

---

## 5. Complete User Journey
1. **Arrival & Quick Check:** A worker visits `/` and enters a DOFE lot number in the Quick DOFE Search box to see whether the lot exists in the collected PostgreSQL snapshot and when it was retrieved.
2. **Registration & Verification:** To review personal documents, the worker clicks **Verify My Documents**, registers with email + 6-digit OTP (or Google Sign-In), and lands on the Worker Dashboard.
3. **Case & Document Upload:** The worker creates a case (e.g., *UAE Carpenter Offer*), uploads their offer letter and contract, and opens **Extraction Review** to confirm or edit extracted fields.
4. **Comparison & DOFE Linking:** The worker links the matching DOFE lot and specific job role, runs **Comparison**, and reviews plain-language **Findings** showing exact matches, differences, or missing clauses with page citations.
5. **Expense Tracking, Checklist & AI:** The worker logs any recruitment expenses by currency, completes the verification checklist, asks **Ask Dravya AI** follow-up questions in Nepali or English, and downloads a PDF summary report before making a decision.
