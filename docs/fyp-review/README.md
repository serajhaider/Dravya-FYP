# Dravya verification handover

31 December 2026 · Nepal time · Local review of five FYP cards

All 14 implementation checks passed in isolation. The evidence supports the privacy, risk analysis, report and Ask Dravya cards. The case reference feature works with archived DOFE evidence. Keep confirmation of a **current** Light Driver advertisement separate from historical comparison. The old advertisement URL now identifies a different job. No live deployment or Trello edit was made.

## What a supervisor can verify

1. Open the [fictional offer](practice/01_Offer_Letter.pdf) and [PNG contract](practice/Employment.png). In [comparison](warehouse-comparison.png), the offer says AED 1,200 per month and the contract says AED 1,000. [Findings](findings.png) show the AED 200 reduction. The offer provides housing. The contract omission leaves housing unresolved.
2. Show [lot 319380](role.png), the [three-way comparison](comparison.png) and the [two official responses](official.json). The fictional employer differs deliberately. Compare the role, destination and currency. The DOFE salary lacks a verified period.
3. Show [payment evidence](fees.png). The AED 35 medical expense contributes to the AED 235 total. Only AED 200 belongs to the recruitment charge. The NPR payment stays separate.
4. Open the [downloaded case PDF](warehouse.pdf) and [corrected version](changed.pdf). See the [report tab](report.png), the [three rendered pages](warehouse-1.png), [findings](warehouse-2.png) and [payment evidence](warehouse-3.png).
5. Show the [local assistant](ai.png), [interview search](counts.png), [expired lot](expired.png) and [second account](unavailable.png). The [verification data](checks.json) contains the comparisons, role identities, payment calculations, questions, responses, file hashes and access matrix.

## Checklist

| Item | Expected | Observed and evidence | Status |
|---|---|---|---|
| 01 | Missing and foreign cases show the same safe state | Reproduced stuck overview and exposed uploader first. Direct URL and reload now show [Case unavailable](unavailable.png) with a return link. A forced 503 recovered on Retry. [Nepali at 360 px](unavailable-ne.png) | Passed |
| 02 | Only owners read or change private resources | [36 operations](checks.json) each returned 404 for account two and 401 without authentication. Checked response bodies. Owner could download both file types, attach a receipt and download a report. Automated owner deletion triggered recalculation. | Passed |
| 03 | Find an exact lot, distinguish roles and persist a confirmed selection | [Three archived roles](checks.json) for 319380. Switched Driver → Kitchen Helper → Driver, unlinked and reopened. Invalid selection returned 409. Unknown lot, mismatched identity and source outage checked. [Official check](official.json) below. | Passed |
| 04 | Compare the offer, contract and selected role | [Driver](comparison.png) matched job and country, detected the differing employer and withheld pay subtraction with missing DOFE period. Two-document [Warehouse](warehouse-comparison.png) produced 13 terms and 11 matches. | Passed |
| 05 | Explain source disagreements and preserve review evidence | [Expanded evidence](comparison.png) shows page, excerpt, original value, review, role and time. [Correction](changed.pdf) retained the extraction and note and reset review to pending. | Passed |
| 06 | Sum matching payments once per currency and purpose | Decimal calculations. Chrome simulated a lost success response, reloaded and retried. Two POSTs saved one payment. Changed payload replay rejected. [Totals](fees.png) | Passed |
| 07 | Recognize extra charges and evidence gaps | AED 0 paid against 0 gave no extra. AED 200 against 0 gave 200 to clarify. Medical expense lacked a stated charge even with receipt. NPR vs AED produced review without subtraction. [Tests](../../backend/tests/test_case_evidence.py) | Passed |
| 08 | Share actionable warnings | [Case](fees.png), [PDF p.3](warehouse-3.png) and [assistant](checks.json) agree on evidence, reason and next step. Missing receipts appear separately. | Passed |
| 09 | Download an owner-authorised PDF | Chrome saved [warehouse.pdf](warehouse.pdf) from the Report tab. Verified PDF signature, content and denied access. | Passed |
| 10 | Include sources, terms, changes, notes and payments | [Unlinked sample](warehouse.pdf) and [linked sample](driver.pdf) show case ID, time, document pages, review, findings, role identifiers when linked, payments and limitations. | Passed |
| 11 | Wrap and paginate English and Nepali text correctly | Inspected all nine rendered pages with PDFium. [Long title](driver-1.png), [Nepali notes](warehouse-2.png), [repeated header](driver-2.png). Changing AED 1,000 to 1,100 changed the reduction to AED 100. Restored 1,000. | Passed |
| 12 | Answer questions about reviewed documents | [Salary and housing](ai.png), fees and findings used saved results. No housing denial inferred. A new conversation without a case asked for selection. | Passed |
| 13 | Answer DOFE questions with matching evidence | [Assistant responses](checks.json) identify multiple roles, archived Driver, missing lot 987654321 and zero upcoming interviews for [351602](expired.png). Five filters agreed across all layers. | Passed |
| 14 | Handle unavailable providers, malicious text and isolation | Local answers worked without a key. Unrelated generation returned unconfigured. Tested mocked configured provider, streamed answers, refused another user's salary, checked conversation reads/writes and document instructions. [Integration tests](../../backend/tests/test_dravya_suite.py) | Passed |
| Prior regression | Case details and lists remain private | Both returned 404. A missing case returned the same body as a foreign case. Owner snapshot unchanged after denied requests. Logout redirected two tabs and the next login saw no owner files. | Passed |

## DOFE evidence and limitations

The [official pre-permission query](https://foreignjob.dofe.gov.np/Home/GetPrePermissionDetail?LotNo=319380) confirmed Light Driver, Kuwait, KHOKH WE MESHMESH REFRESHMENT, LIGHT SNAKS & ICE CREAM CO. and R.B. OVERSEAS PVT. LTD. at 19:02:58 NPT. The stored check at 13:38:57 NPT on 26 December records listing 32359, ad 29976, master lot 375770, skill 121 and agency 814. The stored salary was 150.00 KD. The [current detail endpoint](https://foreignjob.dofe.gov.np/api/LotSearch/GetLotDetailByID/29976) returned lot 338541, Malaysia, restaurant workers and master lot 394663 at 19:03:01 NPT. A targeted employer search did not locate a replacement. Current advertisement verification is **Blocked**. The case uses the archived proof only. A schedule or validity date cannot establish that applications are open.

Read-only PostgreSQL counts at 18:56 NPT and isolated verification around 19:02 NPT agreed. Counts can change with time and collection. React and Ask Dravya reported lot totals. SQL and FastAPI also agreed on role totals.

| Filter | Lots | Roles |
|---|---:|---:|
| Upcoming | 41 | 123 |
| Recently added | 0 | 0 |
| Added today | 0 | 0 |
| Interviews today | 0 | 0 |
| Interviews tomorrow | 9 | 11 |

Used only public matched records from the live DOFE source inside a read-only transaction. The isolated database held a 135-row copy with matching check evidence, a simplified read schema and an empty supplemental jobs table. It did not contain any real user data. The checks cover this snapshot and the exercised filters. Other source formats are untested. Exact historical linking requires consistent stored evidence. Older cases may need **Recalculate** to populate the new evidence fields. External AI responses were not requested. The provider tests used a mock and an unconfigured instance. Some descriptive text and findings remain in English when the Nepali interface is selected. [Mobile comparison](comparison-ne.png), [fees](payment-ne.png), [report](report-ne.png) and [assistant](ai-mobile.png) showed no page overflow in Chrome at 360 × 800. Physical phones and Safari were untested.

## Environment and repeatable checks

- Baseline ran 53 backend tests with one optional practice-file skip and 36 frontend tests. Final run used the generated practice PDFs and passed 67 backend tests and 39 frontend tests with no skips. The helper was updated after 16 PDF deprecation warnings and the final offline run passed without warnings. Vite built 1,666 modules. The 641 kB JavaScript bundle triggered the size advisory. No dedicated lint or type-check command was configured. Git whitespace check passed.
- A fresh PostgreSQL 18 cluster on loopback port 55492 used database fyp_review and private temporary uploads. Verified database name, port and data directory before writing. Alembic upgraded the empty cluster to 0003_auth_identity_email_profile. No schema change was needed. Two synthetic accounts and isolated cases 1 and 2 only. PDF extraction used pypdf and image recognition used Tesseract English. The optional two-PDF unit workflow and the full PNG integration run used different inputs.
- FastAPI ran at 127.0.0.1:8193. Vite on 5193 proxied only to that API. Chrome used a disposable profile at 1366 × 900 and 360 × 800. Console checks found no uncaught application errors on the final flows. The original live database, Case 3, uploads, authentication records, Docker, n8n and scheduled worker were left alone. The isolated services were stopped after verification. The original cluster-start wrapper timed out waiting on an inherited pipe. The database was independently verified before seeding, and the final shutdown succeeded.
- The offline runner below disables network connections and .env loading and uses temporary SQLite fixtures. The PostgreSQL and browser checks above were separate. The included practice files are fictional. Never use real uploaded files for these checks.

From the repository root with the project's backend and frontend dependencies installed, run

```powershell
.\backend\.venv\Scripts\python.exe -B docs\fyp-review\run_offline.py
Set-Location frontend
npm.cmd test
npm.cmd run build
```

For a separate local demonstration, use a fresh development environment with the backend requirements, Tesseract and a dedicated disposable PostgreSQL database. Set DATABASE_URL and DOFE_READONLY_DATABASE_URL to the isolated targets, STORAGE_DIR to a fresh private folder and APP_ENV to test. Use a fresh secret, disable external providers and verify database name, server port and data directory before proceeding. For a fresh test database only, run Alembic upgrade head from backend. A DOFE demonstration also requires the existing DOFE read views and matching public evidence. The app migration alone does not create that source. Run these commands in separate terminals from the project root after configuring the isolated environment.

```powershell
Set-Location backend
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
Set-Location frontend
npm.cmd run dev
```

## Code and rollout

- Backend routes in `api/v1/cases.py` and `documents.py`, schemas in `schemas/all.py`. Services changed in `case_service.py`, `document_extraction_service.py`, `comparison_service.py`, `payment_service.py`, `report_service.py` and `ai_conversation_service.py`. Added `amounts.py` and `case_reference.py`. Updated `backend/requirements.txt`.
- React changes cover `App.jsx`, `AuthContext.jsx`, `CaseAccess.jsx`, `FeeReview.jsx`, `CasesPages.jsx`, `CaseDocumentsPage.jsx`, `CaseReferencesPage.jsx`, `CaseComparisonPage.jsx`, `CasePaymentsPage.jsx`, `CaseReportPage.jsx` and `AskDravyaPage.jsx`.
- Tests in `test_case_evidence.py`, `test_dravya_suite.py` and `CaseAccess.test.jsx`. Supporting evidence is in this folder. No commit, push or publication.
- Before a separately authorised rollout, back up PostgreSQL and private storage consistently and verify a restore in isolation. Retain the current executable environment and matching frontend build. Install the updated backend requirements in a new environment. Nepali PDF output needs fpdf2 2.9+, uharfbuzz and a local Devanagari font. Tested with Windows Nirmala. DRAVYA_REPORT_FONT can select another supported local font. HarfBuzz was installed in the review directory only. No new migration or collection run is required on an up-to-date deployment. Roll back by restoring the previous application builds and dependency environment. Preserve new user records and investigate any data issue on a restored copy before intervening in live data.
