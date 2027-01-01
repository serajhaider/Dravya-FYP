# Dravya verification · 1 January 2027 · Nepal time

**Local readiness** — 21 of 24 checklist checks passed (87.5%). Six cards have no open checks. Two depend on missing operating history or human testing. This percentage covers the requested checks only. No public deployment or human acceptance is claimed.

## What changed for a worker

Open a new private case at http://localhost:5173. Leave the lot blank and upload an offer letter, contract or both. Check the original page, correct unclear numbers and confirm a role only after verifying the employer, country, recruitment agency and job. Add the second document whenever available. Compare terms, review findings, ask about pay and download the report. The public search remains available without a private upload.

The regular Vite proxy sends `/api` to FastAPI on port 8000. Document processing saves page evidence and sends only the lot identifier to the local lookup. It queries committed observations, the latest source view and the check for that exact revision. Incomplete listings appear in case review. A unique matching job title without identity contradictions can generate a provisional comparison. A permanent link requires confirmation. A salary alone cannot select a role. Neither interviews nor stored listings establish an application deadline.

## Eight cards and 24 checks

| Card | Check 1 | Check 2 | Check 3 | Status |
|---|---|---|---|---|
| 20 Historical evidence | FIXED AND PASSED | FIXED AND PASSED | FIXED AND PASSED | FIXED AND PASSED |
| 21 OCR and agencies | FIXED AND PASSED | IMPLEMENTED AND PASSED | FIXED AND PASSED | FIXED AND PASSED |
| 22 Payments | FIXED AND PASSED | IMPLEMENTED AND PASSED | FIXED AND PASSED | FIXED AND PASSED |
| 23 Bilingual mobile | FIXED AND PASSED | FIXED AND PASSED | IMPLEMENTED AND PASSED | FIXED AND PASSED |
| 24 Ask Dravya | FIXED AND PASSED | FIXED AND PASSED | IMPLEMENTED AND PASSED | FIXED AND PASSED |
| 25 Collection | BLOCKED | BLOCKED | IMPLEMENTED AND PASSED | BLOCKED |
| 26 Worker tests | IMPLEMENTED AND PASSED | HUMAN CHECK PENDING | IMPLEMENTED AND PASSED | HUMAN CHECK PENDING |
| 27 Release | IMPLEMENTED AND PASSED | IMPLEMENTED AND PASSED | IMPLEMENTED AND PASSED | IMPLEMENTED AND PASSED |

| Check | Input and expected behavior | Observed evidence |
|---|---|---|
| 20.1 | Historical, expired, unknown or pending lot should allow a draft | Manual draft 201 with no saved role. Explicit expired role rejected. DOFE transactions read-only before and after rollback. |
| 20.2 | Extract the labelled number only | Repeated prose no longer adds false evidence. Digital PDF, Nepali digits, Tesseract image and scanned PDF, repeated page labels, unrelated phone/ID, missing lot and conflict passed. The available older 343793 sample informed the repeated-label regression. Generated practice documents replaced unavailable v2 files for tests. |
| 20.3 | A new commit should appear automatically and old evidence remain protected | Unknown → listing → provisional match → confirmed in one running app. Both document orders, duplicate revision, incorrect employer, reused ad, service outage, salary-only case and stale-tab 409 passed. Five visible retries after 10, 20, 30, 40 and 50 seconds, then fresh on reopen. |
| 21.1 | Cleared or unreadable pay must stay reviewed | Empty, unknown and unreadable stayed under review across refresh, recalculation and export. Original AED 1,000 stayed separately labelled on page 1. Ask Dravya did not restore cleared pay. |
| 21.2 | Compare agency names only where available | Punctuation and case matched, near name required review, a different name was flagged. Fourteen terms when agency was present. |
| 21.3 | Avoid invented omissions | Single document had no false missing-document finding. Heavy blur gave no trusted lot. Two documents gave one AED 200 monthly reduction and omitted housing. No inferred denial or DOFE pay period. |
| 22.1 | Medical AED 35 with receipt and no fee clause | Requested written fee clarification without requesting another receipt. |
| 22.2 | Repeated request, receipt replacement, changed amount and second user | Retry returned the same ID. Intentional repeat succeeded. Two uploads and one edit recorded three history entries. Wrong owner returned 404. |
| 22.3 | AED 200 against stated zero and NPR 10 | AED 200 excess, no currency mixing. AED 235.10 in amended summary and PDF, then 270.10 in local AI after another AED 35. Chrome verified the corrected medical charge on Payments and Findings and the Nepali correction history. |
| 23.1 | Worker needs to know what to upload | Private case explanation, offer only, contract only, later second upload and lot-only guidance. Public links retained. |
| 23.2 | English and Nepali through report download | Both locales, Nepali PDF shaping and three-page visual review. Existing grouping, pagination, safe entity text and Show More retained. Show Less added. Source evidence keeps its original language. |
| 23.3 | Desktop and narrow viewport | Chrome 159 at 1366×900 and 360×800. Upload, retry, edit, save, six Nepali case pages, navigation and PDF download passed with no horizontal overflow. Physical phone testing pending separately. |
| 24.1 | Country, job title, hours, difference | Local answers returned UAE, Painter, eight hours daily and AED 200 monthly lower. Nepali follow-up passed. |
| 24.2 | One document, two documents and combined questions | Packaging assistant stayed in the other case. A three-part prompt returned every requested field. Salary focus excluded housing and citations were unique. Confirmed role and fee answers checked. |
| 24.3 | Handle downtime without exposing another case | Local answers with provider disabled, switched cases, different owner 404, simulated timeout and invalid-response errors passed. No authorized live test provider used. |
| 25.1 | Prove unattended execution | Trigger 232 and Windows events verified below. Continuous daily success cannot be established from retained history. |
| 25.2 | Measure actual role coverage | SQL and admin service agreed. Attempt, failure and ambiguity totals unavailable in this installation. |
| 25.3 | Follow a real listing | 330329 before refresh, 352682 and 317730 after collection. All five interview filters and deadline views checked. See evidence below. |
| 26.1 | Cover real worker scenarios with fictional files | Isolated 343793 retained five roles. Painter, Brick Layer and Building Demolish Labor at AED 1,200. DEMOLITION OF BUILDING LABOUR and House Builder at AED 1,000. Painter suggested on each upload despite different salaries. Incomplete 351792 and mismatched 319380 simulation did not link. |
| 26.2 | Measure worker understanding | No participant feedback available. Blank anonymous sheet below. |
| 26.3 | Demonstrate a complete case in five minutes | Walkthrough and six screenshots below. No private user material. |
| 27.1 | Inventory, quarantine and package | Verified 67 files in quarantine. One scanned source ZIP outside the project. |
| 27.2 | Reinstall and test | New environment, migrations 0001–0003, test suites, Chrome and production build passed. Provider integration limits below. |
| 27.3 | Rehearse recovery | Disposable dump restored into another database. All 27 table counts and file checksums agreed. Forced rollback returned the initial counts. |

**VERIFIED AND SKIPPED** — Kept original page storage, reviewed-value precedence, existing Tesseract/PDF processing, identity proof checks, currency and period guards, decimal payment arithmetic and request IDs, owner isolation, interview filters, deduplication, pagination, authentication and Vite routing. Changes address missing behavior around these paths.

## Automatic collection and real evidence

All times are Asia/Kathmandu. Read-only n8n metadata showed the original 37-node workflow active at 21:50. Run 230 was manual. Scheduled 231 completed December 19 at 22:18:09. Scheduled 232 began January 1 at 21:50:50. At 21:52:52 PostgreSQL contained 2,569 new observations for 1,029 lots under `live-232`, including 636 previously unseen lots. No retained successful runs establish daily continuity for December 20–31.

Windows Task Scheduler recorded scheduled events 107 followed by 102 at 20:55, 21:10, 21:25, 21:40 and 21:55. The last ran 21:55:08–21:55:35, exit 0. Five new matches across four lots were independently verified in PostgreSQL. Several prior exits had no new evidence.

| Measured value | Before 232 | Just after commit | After 21:55 worker |
|---|---:|---:|---:|
| Observations | 32,109 | 34,678 | 34,678 |
| Distinct lots | 3,043 | 3,679 | 3,679 |
| Logical roles | 7,493 | 9,037 | 9,037 |
| Latest role targets | 7,511 | 9,057 | 9,057 |
| Checked and matched current targets | 146 | 3 | 8 |
| Unchecked targets | 7,365 | 9,054 | 9,049 |
| Current coverage | 1.94% | 0.03% | 0.09% |
| Fully checked / partially checked lots | 36 / 14 | 1 / 0 | 4 / 1 |
| Historical checks | 174 | 174 | 179 |
| Tied targets / recorded identity conflicts | 36 / 0 | 40 / 0 | 40 / 0 |
| Public upcoming lots / roles | 39 / 125 | 1 / 3 | 5 / 8 |

[SQL audit](../../backend/app/services/coverage.sql) and [schema guard](../../backend/app/services/coverage.py) are shared with the admin monitor. A logical role groups lot, normalized employer, country and skill. Distinct identifiers tied at the latest observation count separately. The check must match that exact revision. Old evidence remains stored. The public view omits ambiguous roles. New snapshots can temporarily reduce coverage sharply. Ties do not measure failed or ambiguous requests. The live attempt ledger was absent. The monitor returns unknown for those totals. Last observation moved from December 19 at 21:56:29 to January 1 at 21:52:52. Last check moved from 21:10:16 to 21:55:34.

**Actual data, isolated case writes.** The real DOFE connection enforced read-only by default and on transaction begin, verified after rollback. The independent app database was `cards_only`. All user documents were fictional. No private information went to a collector or external provider.

- Before 232, the API and [Chrome search for 330329](public-role.png) returned Electrician, January 5 at 10:00. A time-controlled service query returned zero at the cutoff. The historical preview required salary review. After the refresh its latest records needed new checks.
- The API and [pending listing for 352682](scheduled-listing.png) showed five new unverified roles, including BLDG PAINTER at AED 1,500. Both upload types detected the lot. Confirmation was withheld.
- The 21:55 worker matched 317730, 317771, 317920 and two roles on 318593. [Added Today](scheduled-interview.png) showed 317730 BRICKLAYER, January 7 at 10:00, Motherland Overseas, Tokha, Kathmandu. Stored publisher Madhyanha National Daily. [Upload preview](live-preview.png) shows the same role, employer and agency. A blank-lot offer and contract separately suggested the match. After confirmation, fictional AED 1,200 and AED 1,000 monthly terms yielded two findings, a local AED 200 answer and a PDF. These figures describe the test documents.
- Before collection the five interview filters returned 39, 0, 0, 0 and 2 lots in UI order. At 21:55 they returned 5, 4, 4, 0 and 0. All 3,679 lots had unknown application status at that snapshot. Valid, closing today and closing tomorrow returned zero. No deadline was inferred.

**Isolated acceptance.** [Harness](check.py), [API checks](checks.py) and [Chrome tests](browser.mjs) used loopback PostgreSQL 55497. A random unseen lot went from an initial miss to a committed listing from a separate writer, then a separately committed identity check. In the running browser the pending panel refreshed automatically to [role preview](automatic-role.png). No restart, import or manual lot entry. [360px comparison](mobile-evidence.png) shows the reduction. A new lot needs no developer intervention for discovery. A supported comparison depends on what evidence arrives. Collection throughput and recency remain material constraints.

**22:10 verification.** Windows events 107 and 102 show another unattended execution from 22:10:08 to 22:10:37, exit 0. Five additional roles matched on 318593, 320540, 320560, 321338 and 321576. At 22:11 SQL and the admin service agreed on 184 historical checks, 13 checked and matched of 9,057 latest targets (0.14%), 9,044 unchecked, nine fully checked lots, zero partially checked lots, zero current recorded conflicts and 40 tied targets. Latest check at 22:10:37. The public service showed eight lots with 12 upcoming roles. The five FastAPI totals were 8 upcoming, 7 recent, 7 added today, 0 today and 1 tomorrow. These matched the service. All three deadline views returned zero. A matched identity does not guarantee an upcoming schedule. No reliable catch-up time can be computed from these two batches.

**Final scheduled result.** n8n marked scheduled execution 232 successful at 22:12:42 NPT. The detail log for 250 distinct lots shows 235 completed and 15 failed with messages containing “invalid” and “response”. Those failures need collector-side investigation. No retries were triggered here. The detail log is separate from the 2,569 listing observations and from interview attempts. Both 352682 and 317730 were present under live-232. A search of real stored listings returned zero rows for fictional 987001. No collector or scheduler was changed. Daily continuity remains unverified despite this successful execution.

## Tests and evidence

Baseline main f9d42db, clean working tree. The supplied brief was in Downloads. Before changes and after cleanup the network-disabled backend suite passed 90 tests with no skips, Vite passed 43 tests across 12 files, the offline advertisement validator passed 17 checks and the production build passed. The 150 checks exclude the separate PostgreSQL and browser scenarios. Vite warned about a 672 kB minified chunk. The PDF engine logged an unsupported MERG font table during subsetting. Rendered Nepali pages and download were verified with shaping installed.

| What to run from the project root | Isolation |
|---|---|
| `.\backend\.venv\Scripts\python.exe -B docs/fyp-review/run_offline.py` | Temporary SQLite and files with networking disabled |
| `npm.cmd --prefix frontend test` and `npm.cmd --prefix frontend run build` | Local frontend, build directed to temporary storage during verification |
| `node docs/n8n/recovery/validate.test.mjs` | Offline validator |
| `.\backend\.venv\Scripts\python.exe -B docs/fyp-final/check.py all` | Guarded disposable PostgreSQL, external secrets disabled |
| Same harness with `recovery`, then `browser` | Requires Windows PostgreSQL 18 tools, Chrome, Playwright available through NODE_PATH, Tesseract and free test ports. Browser replaces only the two synthetic screenshots. Use an extracted test copy. |

The earlier academic integration checks also passed in a disposable copy on port 55498. Two scenarios originally attempted to link a different lot to a document. They now assert rejection and explicitly correct the practice number before comparing pay. No existing demo cases or supervisor outputs were replaced.

**Five-minute supervisor walkthrough.** Use the [isolated academic guide](../fyp-review/single-document-demo/README.md) at http://127.0.0.1:5194 with API 8194. Keep demo accounts, 987xxx fixtures and review storage separate. The normal site has no demo fallback.

1. First minute — start an empty case, upload fictional offer 01 and show page 1 and the automatic suggestion.
2. Second minute — verify identity and confirm the role. Add fictional contract 08.
3. Third minute — compare monthly AED 1,200 with AED 1,000 and point out the omitted accommodation clause.
4. Fourth minute — ask “How much is the difference?” and open the original pages. Show the [insufficient evidence example](scheduled-listing.png).
5. Fifth minute — switch language and download the report. Explain why an interview is separate from an open application.

**Anonymous usability sheet.** Use fictional files with consent. One row per participant and task. Do not collect names, contact details or personal documents.

| Anonymous code | Task | Time | Mistakes | Assistance | Participant's own interpretation | Outcome and retest |
|---|---|---|---|---|---|---|
| | Upload with blank lot and explain the proposed role | | | | | |
| | Explain the reduction and omitted accommodation | | | | | |
| | Correct a payment and download the report | | | | | |

## Cleanup and release

Before cleanup Git listed 290 tracked paths, nine new paths at inventory time and 16 ignored entries with directories collapsed. Checked imports, SQL, runtime file lookups, styles, fonts, project links, deployment and test references. No identical hashes among 86 media files then present. Preserved the unique audit screenshots, demo folders, PDFs and application assets. In particular, changed-1 through changed-3, driver-3, comparison-mobile, fees-mobile, report-mobile and dravya-logo.jpg had no literal reference and remain for owner review. One broken audit link was repaired. Playwright outputs have narrow ignore rules.

Verified copies of 61 ignored bytecode files and six unused December 26 Vite outputs, 1,451,470 bytes total. Removed those originals, eleven cache directories, the empty dist tree and empty output/pdf and output directories. No private uploads, dependencies, credentials, workflow or tracked evidence removed. Immediately after cleanup the collapsed ignored inventory contained only the existing environment file, dependencies and private storage. Five ignored bytecode files later regenerated during normal runtime. Their hashes match the originals. They can recur on each worker run.

- Quarantine is `%LOCALAPPDATA%\DravyaFinal20270101\quarantine-20270101`. The local `manifest.json` records original paths, SHA-256, sizes and reasons. From the project root, `.\backend\.venv\Scripts\python.exe -B "$env:LOCALAPPDATA\DravyaFinal20270101\quarantine-20270101\restore.py"` restores missing files after verification and skips existing ones. Empty output folders may be recreated as needed. Prefer rebuilding generated files.
- Source ZIP is `%LOCALAPPDATA%\DravyaFinal20270101\Dravya-20270101.zip`, 180 entries, 700,011 bytes, SHA-256 `6f97c565b33ed220f6553aea93fc5f91be2f9564c2f71985baa737d7ac3d3244`. The package contains START.md, sanitized configuration, application and migration sources, npm lockfile, Python requirements, tests and two practice PDFs. The packaged database fallback is blank. No actual .env, private storage, credentials, Git metadata, logs, dependencies, compiled output or data dumps. The initial package omitted a module imported by the worker safety test. It was restored as source and remains unmounted. No workflow was installed.
- Recovery used pg_dump and pg_restore only on temporary databases. Restored counts matched across 27 tables and file digests agreed for 43 uploads in the first rehearsal and 28 in the final clean-install rehearsal. A rolled-back insert left counts unchanged. No schema change required for this release. For a future deployment retain the previous application and matching database and upload backups. Roll back code together, and validate any data restore in a separate target before a controlled switch.

## Start the existing site

Run from the original project root in two separate PowerShell terminals. Use the existing backend settings. The current project virtual environment lacked uharfbuzz during inspection. Install the listed dependencies once for Nepali reports. The isolated release environment included it. Existing frontend dependencies were retained. Use `npm.cmd ci` in frontend on a fresh install.

```powershell
Set-Location "$env:USERPROFILE\OneDrive\Desktop\Dravya\backend"
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
Set-Location "$env:USERPROFILE\OneDrive\Desktop\Dravya\frontend"
npm.cmd run dev -- --host localhost --port 5173 --strictPort
```

Start the updated app processes once. No restart per lot. The browser checks ran Vite and Uvicorn on the normal ports using test storage and a disposable app database. Test servers were stopped. Live schema version was read as 0003_auth_identity_email_profile. No new migration is required. Never apply the test fixtures or demo setup to the real database.

**Before real-world rollout**

- The current development SECRET_KEY matched a placeholder in a tracked negative test. The test now constructs a different placeholder. Replace the secret privately before deployment, invalidate affected sessions and review Git history. No live credential was changed. Never use development defaults publicly.
- Review APP_ENV, APP_DEBUG, DATABASE_URL, DOFE_READONLY_DATABASE_URL, APP_DB_SCHEMA, STORAGE_DIR, FRONTEND_URL, CORS_ORIGINS and VITE_API_BASE. Protect storage outside public and synced locations. Use a least-privilege DOFE account.
- SMTP_HOST, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, GOOGLE_CLIENT_ID, AI_PROVIDER and provider credentials need authorized end-to-end checks before claiming live integrations. Google token and OTP flows were tested with mocked transport. No email, paid AI call or external sign-in attempted.
- TESSERACT_CMD and DRAVYA_REPORT_FONT are optional overrides. English OCR and digital Nepali digits passed. Install nep.traineddata for native Nepali scans. No physical handset, human participant or hosted deployment was verified.
- App edits are in backend/app/api/v1, db/database.py and services for role lookup, coverage, comparison, payments, AI and reports, plus backend tests. React changes cover lot and fee review, interview cards, translations, admin, chat and case pages. Supporting files include the offline demo assertions, documentation link, ignore rules and this evidence directory. No Git commit, push, live database write, migration, Docker change, task change, workflow change or external publication was performed by the implementation work.
