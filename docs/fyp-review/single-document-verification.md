# Dravya · Private document verification

**Supervisor review · 1 January 2027 · Windows · main at ef5b7ba plus local changes**

[Card 18](https://trello.com/c/d6R2EL3t/18-detect-the-dofe-lot-in-an-uploaded-offer-or-contract) and [Card 19](https://trello.com/c/gUU4CApv/19-fix-misleading-results-when-only-one-document-is-uploaded) have working implementations and isolated test evidence. The board remains unchanged. No production deployment, commit or push was performed.

## What changed for the worker

The earlier pipeline kept the lot only in raw text. The comparison engine evaluated all 13 fields as if both documents existed. Its primary outcome could disagree with the linked role. I reproduced 13 missing terms and 13 findings for each of the offer-only, contract-only and supporting-only cases in a disposable PostgreSQL database.

| Isolated case | Result after the change |
|---|---|
| No employment document, including supporting files alone | Zero comparison rows and zero discrepancies |
| Offer or contract alone | Extracted terms and page evidence remain available. Zero completed comparisons, zero findings. |
| Matching offer or contract and confirmed fixture role | Six matches, seven unavailable reference terms and zero findings |
| Contract at AED 1,000 per month and reference at AED 1,200 per month | One finding. The contract is AED 200 lower each month. |
| Offer at AED 1,200 and contract at AED 1,000, no reference | 13 terms, 11 matches, one salary difference and one accommodation omission |
| Same documents with lot 987001 | The offer matches the role on salary. The contract differs from both. The missing contract clause remains visible. |

**Detection.** The existing private upload, pypdf and local Tesseract paths now record labelled lots, document identity, page, excerpt, method, original digits, normalized digits and corrections. An automatic candidate requires six digits based on the observed lot format. Manual historical search keeps its existing wider numeric range. Bare IDs are ignored. Repeated evidence for one number is consolidated. Uncertain characters and conflicting numbers need human review.

**Reference matching.** Extraction initiates parameterized exact lookup through the existing read-only session. The source/check join pins the listing revision, check time and advertisement. The identity checks include lot, employer, country, agency and role. Observations and reference jobs provide display-only fallback listings. Availability and interview date filters do not govern this private search. The case stores the lookup result for refreshes. Job, employer, country and agency evidence rank the choices. One plausible role can produce a provisional preview. Confirmation rechecks the role and saves the snapshot. Unverified listings have no confirmation action. Retry, edit, manual search, skip and unlink remain available.

**Comparison.** Each active source pair is evaluated independently using the same 13 fields. Lot metadata is separate. Explicit currencies, periods and pay types govern salary arithmetic. A missing reference term is unavailable. A failed or uncertain extraction requires review. Changes recalculate the case, retain previous notes and reopen changed findings. The newest document of each employment type is active. Repeated processing is guarded. For older one-document results, open **Comparison → Recalculate** on the individual case. Reads suppress obsolete results and do not rewrite cases. Ambiguous legacy page boundaries remain unspecified.

## Verification and card checklist

| Evidence | Actual result |
|---|---|
| Offline backend | Baseline 67. Final **90 passed, 0 failed, 0 skipped**. Includes auth, OTP, Google identity/token logic, CSRF, role checks, payment evidence, DOFE and comparison tests. |
| Frontend | Baseline 39. Final **43 passed, 0 failed, 0 skipped** across 12 files. Includes checklist, public search, bilingual views, provisional selection and stale response handling. |
| Offline advertisement validator | **17 passed**. Standalone checks only. |
| Vite production build | Passed. Main JS 658.99 kB before gzip. Vite warned about chunks above 500 kB. |
| Temporary PostgreSQL 18 | **38 numbered scenarios passed** plus seven additional checks. [Recorded results and six case answers](single-document-demo/integration.json). |
| Real local text and OCR | pypdf read English and Nepali digits. Tesseract read two PNGs, JPG, WEBP and the image-only PDF. OCR failure, parser failure and reference outage were simulated separately. |
| Privacy | 13 operations per actor. Second fictional account received 404. Anonymous requests received 401. Covered case, documents/download, extraction and correction, lookup and link, comparison, findings, report and PDF. |
| Browser | Chrome at 1366×950 and 360×800. **14 captures**, zero measured horizontal page overflow and zero captured script errors. [Browser checks](single-document-demo/browser.json). |
| Report delivery | Seven generated reports across six source combinations. Text checks on the API PDFs. Rendered and inspected 22 pages including seven input PDFs. A font subsetting warning about MERG did not prevent rendering. |

- **Card 18** · T01–T06 cover file extraction, digits and ignored numbers. T07–T10 cover invalid, unknown, conflicting and repeated labels. T11–T13 cover role ranking, document conflicts and confirmed-link protection. T26–T28 cover historical, incomplete and offline evidence. T30 covers corrections. T37–T39 cover language, width and repeat processing. Chrome also exercised refresh, explicit confirmation, manual selection and continuing without a link. [Nine replaceable inputs and synthetic records](single-document-demo/README.md).
- **Card 19** · T14–T23 cover every source combination, the salary differences and empty states. T24–T25 cover unknown periods and incompatible currencies. T29–T33 cover field review, clearing, replacement, deletion and unlinking. T34–T36 cover access control, PDFs and six Ask Dravya questions. T37–T40 cover both languages, mobile, repeat processing and the original 13-term regression. Additional checks cover stale confirmation, retained review notes, failed extraction and per-case legacy recalculation.

### Collected DOFE records

The [read-only snapshot](single-document-demo/live-read.json) was taken on 1 January at approximately 18:14 Nepal time. These counts describe stored reference identity evidence. They do not establish current recruitment, salary payment or labour approval.

| Lot | Identity-matched roles | Incomplete listings | Observation |
|---|---:|---:|---|
| 351792 | 0 | 2 | Auto Electrician and Auto Mechanic, display only |
| 319380 | 3 | 0 | Cleaners (Male), Kitchen Helper, Light Driver |
| 343793 | 5 | 0 | Five distinct construction roles |
| 349642 | 39 | 18 | Both categories preserved |
| 000000 | 0 | 0 | Unknown |

The public filters returned 38 upcoming lots with 119 roles, zero recently added, zero added today, zero interviewing today and two lots with two roles tomorrow. Those are time-sensitive counts. No production user documents or test cases were used. Existing automation, collection relations, Docker, scheduled tasks, user accounts, files and environment configuration were left untouched. No migration is required. The test launcher applies existing migrations only during creation of its separate local database.

## Evidence for the meeting

[Offer detection](single-document-demo/offer-detection.png) · [Offer alone](single-document-demo/offer-only.png) · [Contract alone](single-document-demo/contract-only.png) · [Role choice](single-document-demo/role-selection.png) · [Unknown lot](single-document-demo/unknown-lot.png) · [Incomplete listing](single-document-demo/incomplete-listing.png)

[Salary match](single-document-demo/salary-match.png) · [Salary difference](single-document-demo/salary-difference.png) · [Three sources](single-document-demo/three-sources.png) · [Findings](single-document-demo/findings.png) · [Website report](single-document-demo/report-web.png) · [Mobile English](single-document-demo/mobile-en.png) · [Mobile Nepali](single-document-demo/mobile-ne.png) · [Mobile salary](single-document-demo/mobile-comparison.png)

[Report preview](single-document-demo/report-preview.png) · [Offer](single-document-demo/offer-only.pdf) · [Contract](single-document-demo/contract-only.pdf) · [Offer and DOFE](single-document-demo/offer-linked.pdf) · [Contract and DOFE](single-document-demo/contract-linked.pdf) · [Two documents](single-document-demo/two-documents.pdf) · [Three sources](single-document-demo/three-sources.pdf) · [Salary difference](single-document-demo/salary-difference.pdf)

## Change inventory

Paths are relative to the repository root. The evidence links above and the [demo guide](single-document-demo/README.md) enumerate the generated files.

| Path | Purpose |
|---|---|
| `backend/app/api/v1/cases.py`, `backend/app/schemas/all.py` | Owned review, retry and correction requests, previous role check, counts, filtering and legacy recalculation |
| `backend/app/services/lot_detection.py` | Label detection, per-page evidence, current documents, lookup caching and candidate ranking |
| `backend/app/services/document_extraction_service.py`, `backend/app/services/ocr_service.py` | Upload and processing lifecycle, metadata, failure handling and local OCR fallback |
| `backend/app/services/case_reference.py`, `backend/app/services/case_service.py` | Read-only historical terms, incomplete listings, snapshot history and dashboard recommendations |
| `backend/app/services/comparison_service.py` | Source presence, pair outcomes, compatible units, preserved review history and stale data handling |
| `backend/app/services/report_service.py` | Dynamic report sources, evidence and pending messages |
| `backend/app/services/ai_conversation_service.py`, `backend/app/services/context_retrieval_service.py` | Authorized case answers and reviewed active document context |
| `frontend/src/components/LotReview.jsx` | Evidence, corrections, selection, preview, status and empty states |
| `frontend/src/pages/CaseDocumentsPage.jsx`, `frontend/src/pages/CaseExtractionPage.jsx` | Upload, polling and detection panel |
| `frontend/src/pages/CaseReferencesPage.jsx`, `frontend/src/pages/CaseComparisonPage.jsx` | Manual search, unavailable sources, filters, dynamic tables and mobile cards |
| `frontend/src/pages/CaseFindingsPage.jsx`, `frontend/src/pages/CaseReportPage.jsx`, `frontend/src/pages/CasesPages.jsx` | Findings, report columns and case overview |
| `frontend/src/i18n/locales/en.json`, `frontend/src/i18n/locales/ne.json` | Bilingual status and upload guidance |
| `backend/tests/test_single_documents.py`, `frontend/src/test/LotReview.test.jsx` | 23 backend and four component regression cases |
| `docs/fyp-review/single-document-demo/` | README.md, generate.py, fixtures.py, roles.json, review.py, integration.py, preview.mjs, browser.cjs, generated files and JSON evidence |
| `docs/fyp-review/single-document-verification.md` | This handover |

## Reproduction and limitations

Start with the [Windows commands and four-step walkthrough](single-document-demo/README.md). For the two-source regression use 01 and 08 before linking. For the three-source walkthrough confirm 987001. Run the following from the root for offline regression checks.

```powershell
.\backend\.venv\Scripts\python.exe -B docs/fyp-review/run_offline.py
node docs/n8n/recovery/validate.test.mjs
Set-Location frontend
npm.cmd test
npm.cmd run build -- --outDir "$env:TEMP\dravya-single-build"
```

- Tesseract had English and orientation data. Nepali OCR needs nep.traineddata. Digital Nepali digits passed. Image quality and unsupported labels can still require manual correction.
- The browser used desktop Chrome with viewport emulation. Physical phones and other browser engines were not tested. Original document values retain their original language. Some existing screens and generated explanations remain in English.
- No live email delivery, Google sign-in, external AI or official-site requests were exercised. Case answers used authorized local logic. The tests used synthetic historical records. Real records without explicit pay periods remain subject to review.
- For full Unicode PDF export install the declared uharfbuzz dependency and a supported Devanagari font. The review used a temporary dependency directory, leaving the existing virtual environment unchanged.
- No deployment, migration of saved data or scheduler execution was part of this review.

**Project log · 1 January 2027** — Reproduced false single-document findings, added labelled lot detection and worker-confirmed historical matching, corrected comparisons across available sources, and verified the workflow using isolated PostgreSQL, local OCR, Chrome, generated PDFs and case-based answers.
