# DOFE Discovery, Deadline Validation, and Ask Dravya Report

## Result

DOFE discovery is now separate from deadline eligibility. Search, exact-lot history, and suggestions use the existing read-only PostgreSQL records even when the application deadline is unknown. Recently discovered records are clearly identified as references, not vacancies. Verified-current and closing-date searches remain strict and only include confirmed remaining deadlines with no known disqualifying recruitment status.

No collected records, schema, `public.dofe_*` tables, authentication, or n8n workflows were modified.

## Data-source findings

The source fields have distinct meanings:

- `first_seen_at`: earliest time Dravya observed a lot; used for discovery ordering and “Added Today.”
- `last_seen_at` / retrieval timestamps: most recent collection time; not a publication or application deadline.
- `approved_date_text`: approval date; not an application deadline.
- `deadline_date_text` / source `deadLineDate`: a collected date whose intended meaning is not authoritative enough to certify an application deadline.
- `deadline_label`: relative source text; conflicts with the collected absolute date for observed records.
- Official recruitment availability: no reliable open/closed status was available in the examined records.

Across 1,460 distinct lots with both approval and collected deadline dates, 1,459 collected dates matched approval date plus three years. The source also contains relative-label conflicts. This strongly suggests the collected date may describe permission validity rather than a recruitment application/interview deadline. It is not treated as an application deadline. The exact lot 347398 has a source label of “Today” and a collected absolute date of `9/1/2029 12:29:56 PM`; it has no normalized `dofe_reference_jobs` row, but is available from `public.dofe_lots`. Its status remains unverified.

The existing source does not provide a dependable application/interview deadline, a deadline type, a reliable official recruitment availability status, or an official publication timestamp for the inspected records. No collector changes were made. Recommended fields for a future n8n/source update:

1. `application_deadline_at` and `deadline_type` (application, interview, permission validity, or unknown), collected from an authoritative source field.
2. `recruitment_status` (`open`, `closed`, or `unknown`) and `recruitment_status_checked_at`.
3. `published_at` only when explicitly supplied by DOFE.
4. Preserve `first_seen_at` on initial insert; update only `last_seen_at` during refreshes.
5. Keep `approved_date_text` distinct from all deadline fields, retain the official source URL, and upsert by stable lot/role identity.

## Live PostgreSQL/API evidence

Read-only API requests and the Ask Dravya structured-response path were checked against the configured live DOFE database on 2026-12-21 (Nepal time):

| Endpoint / measure | Live result |
| --- | --- |
| `GET /api/v1/references?quick_filter=latest&page=1&page_size=1` | 200; 1,740 discoverable lots; first result 347398, status `unknown` |
| Latest collected role records | 4,357 |
| Distinct lots | 1,740 |
| Latest roles classified valid / expired / unknown | 0 / 0 / 4,357 |
| Lots classified valid / expired / unknown | 0 / 0 / 1,740 |
| `GET /api/v1/references?quick_filter=added_today` | 200; 0 lots, matching first-discovery dates in the database for the current Nepal day |
| `GET /api/v1/references?quick_filter=valid` | 200; 0 confirmed-current lots; recent-reference fallback contains 1,740 lots |
| `GET /api/v1/references/options` | 200; 12 countries and 1,646 role suggestions, including unverified records |
| `GET /api/v1/references/347398` | 200; MRB ASIA HOSPITALITY AND CLEANING SERVICES, Qatar, Waiter, 1400.00 QR (Qatar), unverified |

Ask Dravya's structured response used the same `DofeOpenLotService` and live database. For “How many DOFE lots are collected?” it returned 8,130 collected rows, 4,357 latest role records, 1,740 distinct lots, 0 verified-current, 0 confirmed-expired, and 1,740 unknown-deadline lots. “Show valid DOFE lots” returned 0 verified-current and explicitly linked to 1,740 unverified references. An intent regression was found and fixed so “lots added to Dravya today” invokes the `added_today` filter rather than the aggregate-count response.

The live prompt “Show all lots added to Dravya today” now resolves to `added_today` and returned 0 because the current database has no lots first discovered on the current Nepal day. There are no application-level result caches on these endpoints. Responses use `Cache-Control: no-store`; the frontend refetches search data on page/filter changes and revisits, and requests search options without caching when the query parameters change.

## UI verification

Browser verification against the local React app and live API confirmed:

- The default verified-current search is not blank when no deadline is verified; it displays the separate recently discovered reference section.
- Lot 347398 displays as “Deadline unverified,” with its source-reported date visibly marked unverified, employer, country, job, salary, discovery/check timestamps, and official DOFE link.
- Exact lot lookup for 347398 works and its detail page labels the record historical; no verification action is offered for the unverified job.
- Country suggestions returned Qatar for a “Qat” search. Job suggestions returned matching electrical roles/categories.
- Pagination moved from page 1 to page 2 (145 pages total) and rendered 12 records on each page.
- Switching the detail page to Nepali translated the status, labels, and historical-reference explanation.

Screenshots of the recent-reference card, exact lot 347398, and Nepali lot detail were captured in the task conversation.

## Automated verification

- Backend: `python -m pytest tests\test_dravya_suite.py -q` — 26 passed, 1 skipped.
- Frontend: `npm test` — 13 passed.
- Python compile check passed. `npm run build` passed; Vite reports a 607.70 kB JavaScript chunk, above its 500 kB warning threshold.
- Focused backend tests cover discovery vs. deadline filtering, earliest-per-lot first-seen dates, exact lot matching/details, approval-plus-three-year classification, options, pagination, and Ask Dravya intent parsing.
- Focused frontend tests cover DOFE cards, pagination, and archive error/retry behavior.

The authenticated conversation streaming endpoint was not exercised in a browser because no approved test account was available. Its structured response logic was exercised directly against the live read-only DOFE database, and authenticated route/privacy behavior remains covered by backend tests.
