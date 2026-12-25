# Dravya DOFE recovery review

25 December 2026 · Asia/Kathmandu · local development and isolated rehearsal

**No production write was made.** The live site still has zero roles with confirmed application time. There are two independent problems. The published collector writes one listing per execution, and the source fields it does collect do not establish an application cutoff. Fixing the first problem restores missing listing history. It cannot establish which jobs are open.

## Live evidence

1. The browser requested `GET http://localhost:5173/api/v1/references?page=1&page_size=12` and `GET /api/v1/references/options`. Both returned HTTP 200 and `Cache-Control: no-store`. The default filter was `valid`. The API returned `db_available=true`, `items=[]`, totals of zero for lots and roles, empty suggestions, `scope=public_deadline_eligible`, and the next refresh at Nepal midnight. Clicking Refresh made both requests again with new server timestamps.
2. [ReferencesPage](../../frontend/src/pages/ReferencesPage.jsx) uses [the API client](../../frontend/src/api/client.js) through the Vite proxy to [FastAPI](../../backend/app/api/v1/public.py). The running response matches the current strict filter. [The eligibility service](../../backend/app/services/dofe_open_lot_service.py) selects candidate lots with explicit application fields or matched advertisement evidence. No row in the live table passed that SQL check. The unfiltered classification of the same records also produced zero eligible roles. The optional reference join, page size, timezone, cache and React rendering did not explain the zero.
3. On the current database the service reads `public.dofe_lots`. After the proposed migration it can read a combined view. Filtering remains per role before grouping, counts and pagination. Nepal date-only deadlines are inclusive, timed deadlines expire at their instant. Recently Added covers today and six prior Nepal dates. The original earliest discovery time drives both discovery filters. Mixed lots retain only eligible positions on public pages.
4. The older [Ask Dravya report](../ASK_DRAVYA_DOFE_TEST_REPORT.md) describes a prior fallback. The [subsequent report](../verification/README.md) describes its removal. The earlier adapter in `docs/n8n` was a standalone example. No DOFE migration, installed adapter, or file named `DOFE_AUTOMATION_AND_DEADLINE_FIX_REPORT.md` was found in this checkout. The earlier desktop workflow PDF describes a five-lot manual test and says the first unattended run had yet to be verified. The working tree already contained 30 changed tracked files and additional new files at the start. Existing edits were retained.

[Before, live](before.png) · [After, live](after.png) · [Isolated browser fixtures](isolated-fixtures.png) · [Isolated timed arrival](isolated-arrival.png)

### Actual n8n instance

The `n8n` Docker container runs n8n 2.34.6. [Workflow export](https://docs.n8n.io/hosting/cli-commands/) showed one published workflow, **Dravya – Automated DoFE Data Collection**, ID `PBNotttuhuXkHOat`. The 33 nodes, connections and settings match the draft. Both have version `8b668fe0-a935-44f2-8394-4277cefb7ae5`, last changed on December 19. The daily trigger is 21:50 in Asia/Kathmandu. The two other workflows, `HGkpz87ErZ1Kgc7t` and `qkPqCPbGrRZbGMcE`, are inactive. None has the prior deadline correction. No active duplicate was created.

The CLI exposes no execution-history listing. Read-only execution metadata and selected public listing outputs from the local n8n SQLite store were examined without changing that store. The last successful trigger was execution **231**, December 19 at 21:50:50–22:18:09 Nepal time. PostgreSQL independently records that execution ID with 231 completed and 19 failed detail attempts. The last listing observation was 21:56:29, the last collection log 22:18:06. Execution 230 was manual. Container logs show shutdown at 22:21 on December 19 and short daytime starts on December 20, 21 and 24. The current start was December 25 at 20:12. There was no later successful scheduled execution at audit time. Docker and the computer must be awake at 21:50. Starting the container during the day does not establish a scheduled collection.

The original discovery request filters for Male, uses 100 rows per page and follows the portal's pagination. The detail queue selects at most 250 pending lots and retries fewer than three attempts. These settings are preserved. The 33-node workflow uses the same PostgreSQL credential reference on its database nodes. Execution IDs, listing IDs, timestamps and counts tie these writes to `dravya_db`. No decrypted n8n credentials were exported.

**The write defect** is in `Insert New Lots`. It has Execute Once enabled and binds the current item's fields. On December 19 the extractor returned 3,204 distinct listing IDs. The write node returned one row, lot 347398. The queue node separately consumes every extracted item. This explains the queue outgrowing the listing table. Retained executions 219, 220, 222, 225, 228, 230 and 231 all show one listing write. The seven writes include updates to previously seen lots. The original upsert also overwrites identity on conflict by detail ID alone. In the retained observations 3,324 rows shared a legacy ID with another lot, involving 1,779 distinct IDs.

### Live PostgreSQL inventory

Read-only repeatable-read queries used the configured DOFE connection with `transaction_read_only=on`. [Recheck SQL](../n8n/recovery/audit.sql). The database timezone was Asia/Katmandu, equivalent to the application's Asia/Kathmandu. Alembic reports `0003_auth_identity_email_profile`. Neither proposed evidence table nor the combined view existed in the live database.

| Population | Count |
| --- | ---: |
| Listing rows / listing lots | 8,130 / 1,740 |
| Raw responses / raw lots | 1,613 / 1,527 |
| Both / listing only / raw only | 1,477 / 263 / 50 |
| Distinct lots across the two sources | 1,790 |
| Latest normalized listing roles | 4,357 |
| Structured job view rows / snapshots / legacy reference rows | 4,765 / 1,508 / 0 |
| Distinct lot-position pairs across listings and structured jobs | 5,328 |
| Queue entries / pending / completed / failed / processing | 3,028 / 1,520 / 1,508 / 0 / 0 |
| Queue identifiers without either source | 1,238 |
| Collection log entries | 1,617 |
| First discovered today / eligible discoveries today | 0 / 0 |
| Confirmed valid / confirmed expired / explicitly closed lots | 0 / 0 / 0 |
| Unverified listing lots / unverified listing roles | 1,740 / 4,357 |
| Unverified including raw-only lots | 1,790 |

**Exclusion accounting.** The single primary reason for all 1,740 listing lots is absent authoritative application evidence. Each of the 50 raw-only lots also lacks a searchable listing. Of these, 48 have structured details and two have only unsuccessful records. Across all listing rows the two mapped legacy fields agree with the original JSON. No supported native cutoff key or matched ad exists. There were zero invalid explicit cutoff formats, competing explicit cutoffs, official closures, confirmed expiries or unmatched listing roles within the 1,460 lots with structured jobs. No other primary exclusion was needed. The 971 additional normalized detail positions lack a matching listing position. The 105 raw error objects and 1,508 response arrays are preserved. Details, snapshots, logs and source URLs supplied no application cutoff.

The following diagnostics **overlap** those groups. 263 listing lots lack a raw response, 280 lack structured details, 1,460 have comparable approval dates, and all 1,460 match approval plus three years. No legacy absolute dates were blank or unparsable. Each of the 1,740 listing lots has a legacy countdown inconsistent with its legacy absolute date at the stored observation time. These discrepancies do not prove expiry. No lot can be declared open or expired from this evidence.

## Official source investigation

The [portal](https://foreignjob.dofe.gov.np/) separates [pre-permission](https://foreignjob.dofe.gov.np/Home/PrePermissionDetail) from [job search](https://foreignjob.dofe.gov.np/Home/Index). The browser's job search used `GetLotList`. Its View Details link passes the **current response's** detail ID to `/Home/Detail/{id}`. The browser then requests `/api/LotSearch/GetLotDetailByID/{id}`. The pre-permission request uses the lot number. An old detail link can now return an entirely different job. ID 6110 formerly meant 347398, Qatar, Waiter, but returned 348366, Saudi Arabia, Loading & Unloading Worker. ID 12743 formerly meant 336164, UAE, PACKER WORKER, but returned 344264, Japan, CAREGIVER WORKER.

On December 25 at 20:24 Nepal time three current search results were checked against the matching detail responses. These are public observations, **not certified vacancies**. Links can change as IDs are reused.

| Lot and observed detail link | Employer, UAE | Position and pay | Master lot / skill | Listing label / interview end |
| --- | --- | --- | --- | --- |
| [330802](https://foreignjob.dofe.gov.np/Home/Detail/35898) | JESR AL YARMOUKAL THAHABI CONCRETE CARPENTER CONT | Steel Fixer, AED 1,500 | 386923 / 148 | Today / Dec 25 |
| [350527](https://foreignjob.dofe.gov.np/Home/Detail/12288) | APEX ALWATANIAH CATERING SERVICES LLC | Cleaners, AED 1,100 | 406246 / 7451 | 3 days / Dec 27 |
| [336880](https://foreignjob.dofe.gov.np/Home/Detail/54298) | care cleaning services | Cleaner General, AED 1,000 | 393010 / 321 | 8 days / Jan 1, 2027 |

The first two are already in the live listing database. Their earlier IDs differ from the new ones. The numeric detail countdown values 1, 3 and 8 correspond to the interview end date with today counted as day one. No sample supplied a separate application closing date or a rule certifying that a person can still apply until that event. No Tomorrow label occurred in the stored sample. The detail pages include approval, publication, interviews and an online application route. A link to apply, an interview, and remaining headcount cannot certify remaining application time. The explicit application keys supported in code are prospective fields. The audited portal did not supply them.

**Practical next source** — Request a documented per-position application cutoff and withdrawal feed from [DOFE](https://dofe.gov.np/contact-us/), including stable master lot and skill identifiers, Nepal timezone, closing-day inclusivity, publication/revision times and cancellation semantics. Alternatively, use an official published notice with an explicit application cutoff matched to the same lot, employer, country and position, subject to review of that source. No private FEIMS login or application was attempted. No messages were sent.

## Implementation and verification

- The local FastAPI service uses the existing table until the optional combined view is available. It checks ad identity, source URL, observation time, explicit cutoff, conflicts, approval-window matches and closure. A role-specific ad link is used on the day verified. Older and multi-position links use the lot's pre-permission reference. The [current search page](../../frontend/src/pages/ReferencesPage.jsx) and its suggestions poll every two minutes while visible, also refetching on focus, manual refresh and at the next expiry or Nepal midnight. An unchanged, unexpired page keeps its cards during a poll.
- Ask Dravya distinguishes observed today, first discovered today and eligible first discoveries. A new independent question clears prior filters. Explicit follow-ups keep them. The authenticated archive remains restricted. No model-generated SQL was used.
- [The new workflow builder](../n8n/recovery/build_workflow.py) preserves the original graph and credential references in a separate inactive copy. Two existing nodes change. Extract Unique DOFE Lots detects conflicting payloads under the same ID in a batch. Insert New Lots binds the full extracted array to [one PostgreSQL statement](../n8n/recovery/insert.sql). New runs write immutable observations rather than overwriting old lots. Normal queue and pre-permission processing continue. Consumers outside this application that only query the legacy table will need the combined view for new listings.
- Four nodes add a separate [claim](../n8n/recovery/claim.sql), credential-referenced detail GET, [validation](../n8n/recovery/validate.js) and [checkpoint](../n8n/recovery/finish.sql) branch. The draft's batch size is **zero** because the current endpoint has no confirmed application field. Enable this branch only for a reviewed source. It accepts 1–25 fresh listings per run, favors least-recently checked roles across runs, spaces requests by three seconds and times out after 12 seconds. Three attempts per observation, two-minute retry spacing, a ten-minute claim lease, a transaction lock and run keys prevent ordinary overlaps and duplicate processing. A new run resumes unfinished checks after the lease. The six-hour limit is for resolving a fresh ID, never for job validity. Failed or mismatched checks provide no deadline. Existing evidence remains in storage.
- Eligibility is independent of queue status. Pending, completed, old and new lots can be checked when the current discovery feed supplies their identities. Raw-only or absent advertisements cannot be resolved from a stale ID. A daily run can process a bounded subset of rediscovered jobs, with no guarantee of covering jobs that disappear. There is no need to clear or replay the 3,028-entry queue.
- [Historical recovery](../n8n/recovery/backfill.py) used the [read-only exporter](../n8n/recovery/export_listings.js) on retained successful n8n executions. Only public listing fields were saved. Repeated copies of prior node outputs were collapsed by extraction time and ID. Eleven distinct snapshots covered 32,109 observations. The exact dry run omitted 8,130 same-payload legacy writes within 60 seconds of extraction. The remaining **23,979 observations** span 2,869 lots, including **1,303 additional listing lots**. All 50 raw-only lots are covered. Fifteen recovered lot numbers were absent even from the queue. No new queue entries are in the backfill. Earliest dates reflect available records, including older observations recovered from history.
- A clean isolated restore and import produced **3,043 lots, 7,490 normalized listing roles, 0 confirmed deadlines**. Replaying the plan a second time proposed zero changes. **1,790** distinct lots already present in the live listing/raw sources need authoritative information, or **3,043** after historical recovery. Do not add these overlapping counts. All 3,043 are already represented in retained history and need deadline evidence rather than a full re-download.
- Both the original graph and inactive candidate imported into an offline, disposable n8n instance using the installed image. Captured responses from the three public ads passed through n8n's actual validation Code node and the isolated PostgreSQL checkpoint. All three were classified missing. Separate fixtures tested confirmed, expired, mismatched, conflicting, cancelled and failed responses. The original schedule, real authenticated HTTP nodes and production database writer were never executed. The n8n validator output was transferred to the isolated SQL harness, not sent to production. A genuine positive end-to-end vacancy could not be verified.
- In a separate fixture run the local React page used FastAPI connected to the isolated PostgreSQL copy. Two eligible roles appeared, one closing today and one tomorrow. A third was in the expired archive. A timed fixture appeared on an already-open page with its suggestion, expired on the server and disappeared from both results and options. The browser interval was accelerated to 5.4 seconds for that demonstration. A separate test advanced the app's normal 120-second timer.
- All ten requested questions ran through the structured AI handler against read-only live data and the isolated test database, including sequential prompts. Live valid, added today, recent, closing today, closing tomorrow, Qatar electrician, observed today and expired totals were all zero. Unknown returned 1,740 listing lots and 4,357 roles. Fixture counts matched the search service, including 2 valid, 1 closing today, 1 closing tomorrow, 1 expired, and 16 observed versus 14 first discovered and 2 eligible new lots. Authentication and existing-case preservation remain covered by endpoint tests.
- Backend tests passed 28 with 1 skipped for absent optional practice PDFs and 9 existing PDF deprecation warnings. Frontend tests passed 22. The [offline validator tests](../n8n/recovery/validate.test.mjs) passed 15. The production build passed with a 609.24 kB JavaScript bundle warning. PostgreSQL tests also covered retries, duplicate insertion, overlapping claims, an interrupted claim, late results, and resume. The isolated database server was stopped after testing.

## Production change review

No earlier recoverable backup was established in the project. Fresh private files are under `%LOCALAPPDATA%\DravyaBackups\20261225-2018`. Keep this directory private and outside Git.

| File | Purpose |
| --- | --- |
| `published.json`, `draft.json`, `all-drafts.json` | Separate actual exports, including the inactive copies. Current draft and published graph matched. |
| `dravya_db.dump` | Full custom-format backup. All archive contents were read by pg_restore. Public DOFE data was restored to isolated PostgreSQL on port 55487 and its counts reconciled. Application-owned tables were not restored into the sandbox. |
| `manifest.sha256`, `review-manifest.sha256` | Integrity checks. These backups contain credential references only for n8n. Reusing the original workflow requires its existing credentials. |
| `listing-observations.jsonl` | Retained public-field observations with extraction timestamps. |
| `review.csv`, `rehearsal.csv`, `second-run.csv` | Final dry-run listing keys, isolated insert manifest and empty repeat plan. Earlier scratch manifests are superseded. |
| `corrected-inactive.json` | Separate 37-node candidate. No live import or publication has occurred. |

### Proposed rollout after explicit approval

1. Recheck active and draft versions, backup hashes, execution state and database counts before the next write. Take a fresh backup if anything changed. Recompute the exact dry run against live read-only data. Stop for review if the set changes. Do not interrupt a running collection.
2. Apply [001_evidence.sql](../n8n/recovery/001_evidence.sql) to `dravya_db`. This adds two public tables, their indexes and a combined view. Verify the existing collector and API roles have the required write and read permissions respectively. No credential changes. Verify the app sees the combined view.
3. Replay the reviewed `review.csv` keys by running `backfill.py` against the same archive and target with the explicit apply option in one transaction. Verify 23,979 additions, zero repeat changes, all legacy counts, queue history and saved cases. Zero historic roles are expected to become eligible from this step.
4. Stage the candidate as an unpublished revision of the original **same workflow ID** using supported n8n version controls. Recheck nodes, references, waits, schedule, timezone and diff before publishing that one revision. Keep all other copies inactive. Preserve the original 21:50 schedule. No manual full run, new active schedule or bulk ad requests are proposed. Leave enrichment at zero pending verified source semantics.
5. Verify the next scheduled execution and reconcile extracted rows, observation writes, queue and collection logs. Check the live API, options, browser and Ask Dravya again. Automatic visibility requires explicit matched evidence. An empty result is expected until that evidence arrives.

### Rollback

Before committing the import, abort the transaction on any discrepancy. After publication, restore the original version on the same workflow ID from version history or the verified export, keeping the unpublished draft separately. Check that only one schedule is active. Revert the application reader to the legacy relation if needed. A database administrator can also rename the new view out of the application's discovery path in a transaction, leaving both evidence tables and every original record intact. Preserve the new history for investigation. Restore the backup into a separate database for reconciliation if required. Do not restore over live records or undo unrelated working-tree changes.
