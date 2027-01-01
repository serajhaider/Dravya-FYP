# Dravya · 23–27 · verification tracker

**10/15 fully evidenced (66.7%).** Each card has two supported checks. Leave all five open. This percentage measures checklist verification, not the whole website. Public release remains pending. Trello was unavailable for reading and was left untouched. The supplied five-card brief is the checklist source.

| Check | Requirement and test | Expected | Observed | Evidence | Status |
|---|---|---|---|---|---|
| 23.1 | Blank lot, both upload orders, public and lot-only routes | Suggest, confirm, reopen, export | Chrome and isolated API passed. Added a second-document shortcut and one-job guidance. | browser.mjs, checks.py | FIXED AND PASSED |
| 23.2 | Bilingual UI, status and error paths, shaped PDF and image OCR | Recover Devanagari amount, hours, lot | Isolated eng+nep recognized ३४३७९३, १२०० दिराम and दैनिक आठ घण्टा from an image-only sample. Separate selectable PDF lot passed. System pack still absent. | check.py nepali, test_remaining.py | FIXED AND PASSED |
| 23.3 | Desktop, 360px and handset | Full journey on all devices | 1366×900 and 360×800 passed. No physical phone observed. | browser.mjs, participant sheet | HUMAN CHECK PENDING |
| 24.1 | Factual questions and genuine Gemini | Local facts plus separate authorized call | Local results passed. Approved test configuration location still pending. | provider_check.py, check.py 24 | BLOCKED |
| 24.2 | Review evidence, pages, payment and role in both languages | Answers match source and calculations | Checked one/two documents, AED 200, omitted housing, two currencies, agency edits, cleared pay and DOFE identity. | checks.py | FIXED AND PASSED |
| 24.3 | User and case isolation, follow-up, timeout, malformed reply | No cross-case evidence or invented answers | Wrong user 404. Short follow-ups kept the subject. Local answers bypassed wrong mock output. Unconfigured service and failure simulations passed. | check.py 24 | FIXED AND PASSED |
| 25.1 | Reconcile unattended schedules with rows | Verify real triggers and note missing days | 232 scheduled 21:50:50–22:12:42, 636 new lots. Windows 15-minute triggers and checks. Dec 20–31 unknown. | Read-only n8n and Windows metadata, audit SQL | VERIFIED AND SKIPPED |
| 25.2 | Coverage, failures and batch fairness | All attempt outcomes and current target totals | Source and admin agreed. Failure cause identified. Attempt ledger absent. Fairness patch offline only. | collection-audit.sql and check.py trial | BLOCKED |
| 25.3 | Future lot and expiry | New listing → matched evidence → confirmed role without restart | Separate commit and classification passed. Five filters, expiry, AI, PDF and old evidence retention verified. | check.py all and browser | IMPLEMENTED AND PASSED |
| 26.1 | Fresh fictional cases and corrections | Recognize evidence and avoid salary-only selection | Larch Valley Furnishings AED 1,675 matching pair. OCR-like O corrected, page retained. Same pay for two positions, title chose Upholsterer. | checks.py, demo integration | IMPLEMENTED AND PASSED |
| 26.2 | Consent, participant tasks and feedback | Observed anonymous worker results | Bilingual guide ready. No participant data received. | phone-and-demo.md | HUMAN CHECK PENDING |
| 26.3 | Rehearse demo and record outcomes | 5-minute scenario and evidence | Fictional workflow and older demo regression passed on disposable copies. Presentation timing is a script. | phone-and-demo.md and evidence index | IMPLEMENTED AND PASSED |
| 27.1 | Create and verify clean source release | Versioned archive with sanitized configuration | 185 entries verified, no earlier file removed. Old archive checksum unchanged. | ZIP and START.md below | IMPLEMENTED AND PASSED |
| 27.2 | Fresh install and real identity services | Build, secure access and real external authentication | Clean install, build, private files, migration, login/logout and mock auth passed. Live Google and delivered OTP lack authorized test access. | test_dravya_suite.py, check.py security | BLOCKED |
| 27.3 | Regression, restore, rollback and handoff | Equal table counts and file hashes, repeatable startup | 154 automated passes, independent PG and browser runs. Restored 27 tables and 15 files. Rollback preserved counts. | check.py recovery and runbook | IMPLEMENTED AND PASSED |

## What the live records show

**1 January 2027, Asia/Kathmandu.** Access was limited to retained n8n execution metadata in read-only mode, Windows task events and settings, and bounded DOFE reads. [Audit SQL](collection-audit.sql) uses a repeatable read-only snapshot, 18-second statement timeout, 1-second lock timeout and rollback. With a preauthorized read-only PostgreSQL profile, run `psql -X -v ON_ERROR_STOP=1 -f docs/fyp-final/collection-audit.sql` from the repository. Historical cutoffs reconstruct observation times and check times. They do not establish exact transaction commit times.

| Evidence | Before 21:50 | After listing at 21:52:52 | 22:11 baseline | 22:41:34 snapshot |
|---|---:|---:|---:|---:|
| Distinct lots | 3,043 | 3,679 | 3,679 | 3,679 |
| Observations | 32,109 | 34,678 | 34,678 | 34,678 |
| Role identities | 7,493 | 9,037 | 9,037 | 9,037 |
| Latest targets | 7,511 | 9,057 | 9,057 | 9,057 |
| Saved interview checks | 174 | 174 | 184 | 194 |
| Matched current targets | 146 | 3 | 13 | 23 |
| Unchecked targets | 7,365 | 9,054 | 9,044 | 9,034 |

- The original 37 nodes remained active on the daily 21:50 schedule. Execution 230 was manual. Scheduled 231 completed on December 19. December 20–31 continuity is unknown. Scheduled 232 completed successfully on January 1 from 21:50:50 to 22:12:42. Its 2,569 listing observations covered 1,029 lots, including 636 new ones. Older records include 23,979 historical import observations and 8,130 other rows.
- The separate **detail** log has 235 completed and 15 invalid responses. All 15 reported refused connections on port 443 with empty or invalid results. Which network component refused them remains unknown. These failures do not measure interview requests.
- Grouping by lot and trimmed, case-insensitive role, country and employer yields 9,017 single identities and 20 identities with two equally recent IDs each. Keeping both yields 9,057. Match on lot, listing ID and observation time. At the snapshot, 23/9,057 matched (0.254%), 14 lots fully checked, zero partially checked and zero current conflicts. The worker view excludes 40 tied targets. Of 8,994 remaining unchecked there, 2,531 were within six hours.
- 171 saved events concerned superseded observations. 28 repeat events for the same revision overlap that count. 11,275 consecutive equal payloads, zero duplicate revision keys and zero stale checks with an identical latest payload for the same ID. A newer observation can invalidate an earlier match. No safe basis emerged for carrying those matches forward. The admin service agreed with the SQL. The UI now explains the counts. Missing queue and attempt tables mean all attempts, failures and ambiguous outcomes cannot be reconstructed. Blank counts remain unknown.
- Windows events 107 and 102 and new rows support unattended 15-minute processing. The 21:55, 22:10, 22:25 and 22:40 batches each added five matches. That is 20 role checks per hour, up to 120 in six hours. Backlog grew by 1,669 versus before the listing run. An ETA based on dividing by 20 would ignore new revisions, ties, retries and rediscovery limits.
- Auto mode prioritizes the six-hour pool, then rediscovers older listings through paginated searches restricted by the current Gender=Male parameter. Checks can repeat after 24 hours. A bad queue head or another listing refresh can delay older work. The [inactive patch](worker-fairness.patch) rotates the head and allows one older rediscovered role in an hourly slot. The isolated [trial](worker_trial.py) used nine simulated calls versus ten, four roles including the older one versus five recent ones, and retained the ID checks. No live request or scheduler change.

**Public eligibility.** At the read-only service check, Upcoming returned 13 lots with 22 roles, Recently Added 12 lots, Added Today 12, Interviews Today zero and Tomorrow one. All 3,679 lots lacked confirmed application deadlines. A stored interview never establishes application availability. Historical example 352682 had five pending roles. Example 317730, BRICKLAYER, was observed in the 21:55 batch with January 7 at 10:00 NPT. The stored role and local Ask Dravya lookup agreed. A controlled time query went from one to zero at the interview start. These examples can change on later collection. No fresh portal request was made.

**Independent browser test.** A generated lot began unknown. A separate writer committed its listing. A blank-lot offer and a separate contract-only case detected it while identity was pending. A second commit went through the real classifier using fictional permission and advertisement data. The open page refreshed, the user confirmed the suggestion, added the contract, reopened the case, obtained two findings, a local AED 200 answer and a PDF. No restart. Tests also rejected stale selections and mismatched IDs, exercised all five filters and three deadline views, and preserved private historical lookup after controlled expiry. This checks the application boundary after a commit. No n8n job was run by hand.

## Evidence index and results

- [Fresh desktop suggestion](five-role-preview.png) shows fictional lot 545910 waiting for confirmation. [Mobile comparison](mobile-evidence.png) is byte-identical to the new 360px capture. [Stored listing](scheduled-listing.png) and [stored schedule](scheduled-interview.png) are retained screenshots from the earlier real-data review. They are historical evidence.
- Chrome ran at 1366×900 and 360×800 on http://127.0.0.1:5187 against the normal FastAPI code on 8187. Both servers were temporary. The separate [academic demonstration](../fyp-review/single-document-demo/README.md) uses 5194/8194 in its own copy. No demo fallback was introduced. Use a disposable copy for its setup commands. The [bilingual task sheet](phone-and-demo.md) includes a five-minute script, consent and blank records.
- Verified existing public lookup, historical matching, owner checks, saved OCR corrections and source pages, fee history and receipt guidance, agency comparisons, PDF download and confirmation rules. Kept those services. Added case instructions, second-letter actions, mobile and Nepali fixes, clearer admin counts, stronger production configuration validation and local answer handling.
- Real Tesseract read the image-only PNG and image-only PDF, both generated from fictional Nepali text. Neither was a field scan from a participant. With English alone there was a language warning. With eng+nep the lot, salary and hours were extracted. A separate shaped selectable PDF yielded the lot. Damaged embedded characters made its salary unreliable, so the UI now warns the user to review it. Missing text never proves a clause is absent. The isolated [official Nepali model](https://raw.githubusercontent.com/tesseract-ocr/tessdata_best/main/nep.traineddata) has SHA-256 `54907633D05BB9FAE7DBFB3D8A61DDF2F579127375AA53B8AFC657EFB34A79F0`. System OCR still lacks Nepali. Normal operation requires separately authorized installation of the language file alongside English and Nirmala or a compatible shaping font with uharfbuzz.
- [Case assertions](checks.py) use local answers for UAE, Painter, eight hours daily, AED 1,200 versus 1,000 monthly, omitted housing, confirmed agency and separate AED/NPR payments. Short English and Nepali follow-ups, cleared salary, two cases and a second user were checked. Explicit questions now take priority over the last topic. Local facts bypassed a deliberately wrong mock. Unconfigured service, simulated timeout, malformed and unavailable provider were tested separately. No external answer is counted. Matching AED 1,675 documents, a corrected OCR letter O, same-salary roles, unsupported charges, missing evidence and unknown lots were also exercised.

## Clean release and owner runbook

ZIP on this PC — `%LOCALAPPDATA%\DravyaFive20270101\Dravya-20270101-v2.zip`. 185 entries, 715,444 bytes. SHA-256 `917ae1d49fe2a91833876c47e8827ff7d666ca17b3297a61a651ce6dcd835ab3`. The previous archive still hashes to `6f97c565b33ed220f6553aea93fc5f91be2f9564c2f71985baa737d7ac3d3244`. Quarantine untouched. The new archive contains selected source, lockfile, requirements, migrations, two fictional fixtures, inactive test materials, blank configuration template and START.md. The distributable strips the default database connection and requires a signing key. Entries were checked against the allowlist, source bytes, known local sensitive values and common credential formats. The ZIP passed its integrity check.

Fresh baseline from the earlier clean release reproduced 90 backend, 43 frontend and 17 advertisement checks. The new ZIP was extracted to a separate empty folder. Python installation, pip check, npm ci, 94 backend, 43 frontend, 17 advertisement checks and Vite production build passed. **154 automated checks** excludes the separate integration runs. Vite warned about bundle size and npm about a deprecated transitive dependency. Fonts emitted a non-fatal MERG subsetting warning. Production-mode settings on the test cluster passed startup, 401 before login, successful login, logout and 401 afterward. Independent accounts could not read another case, document, receipt or PDF. Invalid file signatures were rejected. The migration ran to head in a disposable cluster. Recovery matched all 27 table counts and 15 file hashes after a new restore, and rollback preserved the originals. No live restore was performed.

### Repeat the release checks

Use a clean PowerShell window with Python 3.14, Git, Node/npm, Chrome, PostgreSQL 18 tools in Program Files, English Tesseract and Nirmala installed. Keep the real app and its environment out of this shell. Every integration mode checks the disposable cluster, storage and read-only DOFE engine. Run the following only in a fresh extraction.

```powershell
$zip = "$env:LOCALAPPDATA\DravyaFive20270101\Dravya-20270101-v2.zip"
if ((Get-FileHash -LiteralPath $zip).Hash -ne '917ae1d49fe2a91833876c47e8827ff7d666ca17b3297a61a651ce6dcd835ab3') { throw 'Unexpected release' }
$folder = Join-Path $env:LOCALAPPDATA ("DravyaVerify-" + [guid]::NewGuid())
Expand-Archive -LiteralPath $zip -DestinationPath $folder
Set-Location $folder
python -m venv backend\.venv
.\backend\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
npm.cmd --prefix frontend ci
.\backend\.venv\Scripts\python.exe -B docs\fyp-review\run_offline.py
npm.cmd --prefix frontend test
npm.cmd --prefix frontend run build
node docs\n8n\recovery\validate.test.mjs
$env:LOCALAPPDATA = Join-Path $env:LOCALAPPDATA ("DravyaTest-" + [guid]::NewGuid())
$env:DRAVYA_RELEASE_CHECK = '1'
.\backend\.venv\Scripts\python.exe -B docs\fyp-final\check.py all
.\backend\.venv\Scripts\python.exe -B docs\fyp-final\check.py trial
.\backend\.venv\Scripts\python.exe -B docs\fyp-final\check.py security
.\backend\.venv\Scripts\python.exe -B docs\fyp-final\check.py recovery
npm.cmd install --prefix "$env:TEMP\dravya-browser-check" --no-save playwright
$env:NODE_PATH = "$env:TEMP\dravya-browser-check\node_modules"
.\backend\.venv\Scripts\python.exe -B docs\fyp-final\check.py browser
$env:TESSDATA_PREFIX = "$env:USERPROFILE\AppData\Local\DravyaFive20270101\tessdata"
.\backend\.venv\Scripts\python.exe -B docs\fyp-final\check.py nepali
```

The recovery mode performs the disposable pg_dump, file copy, pg_restore into a newly named database, verification and rollback. For a release rollback, retain the prior build and protected database/upload pair, switch application code back in isolation, retain the rotated key and repeat the checks before an owner-approved switch. No schema rollback is required for these changes.

### Normal local website

Use two new PowerShell windows on the configured owner machine. These are normal startup instructions, separate from the test harness. Use the existing configured database, private storage and installed frontend dependencies. Confirm the two ports are free. No migration, worker launch or scheduler change is needed. The dedicated web environment leaves the scheduled worker's Python installation alone. The first setup and dependency install may be skipped on later runs. The local command generates a process-only key on every start, which ends previous login continuity. For a persistent rotated key use the private owner-managed environment instead of that generation line.

```powershell
Set-Location "$env:USERPROFILE\OneDrive\Desktop\Dravya"
$web = "$env:LOCALAPPDATA\DravyaWeb\venv"
python -m venv $web
& "$web\Scripts\python.exe" -m pip install -r .\backend\requirements.txt
if ($LASTEXITCODE -ne 0) { throw 'Dependency installation failed' }
Set-Location backend
$env:SECRET_KEY = & "$web\Scripts\python.exe" -c "import secrets; print(secrets.token_urlsafe(48))"
if (!$env:SECRET_KEY -or $LASTEXITCODE -ne 0) { throw 'Signing key unavailable' }
& "$web\Scripts\python.exe" -m uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```powershell
Set-Location "$env:USERPROFILE\OneDrive\Desktop\Dravya\frontend"
npm.cmd run dev -- --host localhost --port 5173 --strictPort
```

Open http://localhost:5173. These commands were **not** run against the owner's live configuration. Both UI and API were exercised with isolated settings. The normal project uses the Vite /api proxy. The extracted archive additionally needs the owner's separately provisioned DATABASE_URL, DOFE_READONLY_DATABASE_URL, STORAGE_DIR, FRONTEND_URL and CORS_ORIGINS. Keep staging and production separate.

### Release gates, in order

1. **Owner action before any public use.** Treat the development signing key as exposed. In a private secret manager generate a fresh independent random value of at least 32 bytes per environment. Replace SECRET_KEY consistently on every API instance during authorized maintenance. Set APP_ENV=production and APP_DEBUG=false. Remove old key access and revoke existing sessions through the authorized account or administrative process. Each owner can list GET /api/v1/auth/sessions and revoke their own DELETE /api/v1/auth/sessions/{session_id} with authenticated CSRF protection. Clear session and CSRF cookies, confirm the old token returns 401, then sign in and log out with the new configuration. Keep secrets out of source and logs. This follows [OWASP rotation guidance](https://cheatsheetseries.owasp.org/cheatsheets/Secrets_Management_Cheat_Sheet.html). No live values were changed.
2. **Test services.** Await the promised approved configuration location. In the extracted test shell use a secret store for DRAVYA_TEST_GEMINI_KEY, DRAVYA_TEST_GEMINI_MODEL and DRAVYA_AUTHORIZED_NO_COST=yes only for an approved no-cost Gemini endpoint. Run `.\backend\.venv\Scripts\python.exe -B docs\fyp-final\provider_check.py`. It sends only the fictional salary question. Record the outcome without credentials. Then on an authorized isolated staging instance set AI_PROVIDER, GEMINI_MODEL and GEMINI_API_KEY for that test account and repeat the bilingual prompts. Check provider origin separately from local responses. Use GOOGLE_CLIENT_ID with the authorized origin, SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASSWORD, SMTP_FROM, SMTP_USE_SSL and SMTP_USE_STARTTLS for test-only delivery. Register a fictional account at the approved inbox, verify the delivered code, test rejection of reuse, sign out, then use the approved Google identity and verify the account, isolation and logout. The offline suite tested simulated OTP, SMTP transport and Google token handling only.
3. **Coverage.** Reconcile the missing per-attempt record from an authorized historical source if one exists. Future collection of such evidence requires separate owner review. Do not apply the patch or enable another scheduler.
4. **Human validation.** Complete the phone and participant sheet with consent, observe native file selection, progress, retry and downloads, record only anonymized outcomes and retest observed issues. Include a representative field scan when authorized.

### Supervisor logsheet

I improved bilingual uploads and evidence-based case answers, traced a scheduled DOFE import and measured the interview backlog. I tested automatic matching across two separate commits, rehearsed the supervisor journey and restored a disposable release backup. The remaining evidence concerns live test providers, interview attempt history, a physical handset and consenting workers. The live infrastructure and Trello were left unchanged.
