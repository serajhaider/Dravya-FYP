# Dravya implementation and verification

25 December 2026 · Asia/Kathmandu

**The current search correctly shows zero jobs for the data that was inspected.** All 4,357 distinct collected roles lack a confirmed application deadline. Both saved verification cases remain in PostgreSQL. The [n8n integration guide](../n8n/README.md) explains the outstanding collection requirement.

## Changes and causes

| Area | Before | After |
| --- | --- | --- |
| Eligibility | Exact lot lookup switched to historical lookup. Recent searches allowed unverified roles. Suggestions used every role. | Public search, details, home preview, case lookup, suggestions and Ask Dravya use the same eligible roles. Each role must have a confirmed future application cutoff without an official closure, withdrawal or cancellation. Authenticated users can explicitly request the expired archive. |
| Counting and navigation | An empty search included a second list of historical lots. Results used several sort orders. | One set of filters applies before grouping, counting and pagination. Roles are deduplicated by lot and normalized position. Each role must match every active filter. Lots sort by earliest discovery descending, then lot number descending. The URL retains filters between pages. |
| Dates | The legacy absolute date could pass validation when the approval date or countdown was missing. | The legacy date and countdown never establish eligibility. Explicit application evidence must parse and agree. Date-only deadlines run through the Nepal calendar day. Timed deadlines expire at the exact instant. Equal-time conflicting evidence is excluded. |
| Live updates | An open page could keep stale results. | The API reports the earlier of Nepal midnight and the next eligible role expiry across all pages. The UI refreshes results and suggestions then, on focus, on return to the tab, and on request. The last page adjusts if the count falls. |
| Cards | Cards displayed reported dates, technical timestamps and encoded names. | Cards show eligible roles, pay, currency, employer, available agency, remaining time and verified application deadlines. Double-encoded entities are decoded as text. Different role deadlines are displayed separately. |
| Verification | A manually entered lot or an older job selection could bypass the filter. Creating and linking were separate requests. | FastAPI validates the selection on submission and saves the selected job and case in a single transaction. Invalid role selection fails before insertion. Changes to a linked lot use role selection. Editing unrelated fields preserves existing historical snapshots. |
| Google Sign-In | An initially hidden host caused the button to align left. Chrome device emulation could also crop the contents of a correctly sized Google frame. | The shared control measures its available width and display density. If the pixel measurements disagree, it keeps Google's own visible inline button when available. Other displays can load the personalized frame. The provider configuration and OTP flow are unchanged. |
| Session | Sign Out was in the sidebar footer. | Settings contains a separate Account Session section and native confirmation dialog. Cancel leaves the session intact. Confirm calls the existing session revocation endpoint, clears the active user's draft and OTP state, and replaces the route with sign-in. Protected routes check the session, including restored pages. |
| Workspace | The document scrolled because the shell only had a minimum height. Signed-in DOFE searches used the public layout. | A viewport-height flex layout keeps the header and sidebar outside the scrolling content. Navigation resets the main scroll position. Short screens can scroll the navigation internally. The mobile drawer closes on navigation, Escape or backdrop click. Chat has its own message scroll area. Public pages scroll normally. |

**Interpretations used** — Recently Added and New cover the current Nepal calendar day plus the prior six days. Added Today uses only today. Closing Soon in chat means today or tomorrow. Recollection cannot reset the earliest listing discovery date. A mixed lot can appear in current search with its eligible roles and in the authenticated archive with its expired roles.

## Real data and official sources

Read-only transactions used the configured PostgreSQL database. The last check verified that `transaction_read_only` was on. No fixture was written to PostgreSQL. The queue and collection schedule were left unchanged.

| Database check | Result |
| --- | ---: |
| Listing rows in `public.dofe_lots` | 8,130 |
| Distinct listing lots | 1,740 |
| Raw rows in `public.dofe_raw_record.response_json` | 1,613 |
| Distinct raw lots | 1,527 |
| Lots common to both sources | 1,477 |
| Listing only / raw only | 263 / 50 |
| Distinct lots across sources | 1,790 |
| Reference jobs / snapshots | 4,765 / 1,508 |
| Comparable lots / exact three-year matches | 1,460 / 1,460 |
| Latest distinct roles / unverified | 4,357 / 4,357 |
| Confirmed valid / confirmed expired / confirmed closed roles | 0 / 0 / 0 |
| Queue rows / collection log rows | 3,028 / 1,617 |
| Saved cases / with owners / with lot numbers / with a saved job key | 2 / 2 / 2 / 1 |

The current count of comparable lots exceeds the earlier audit by one. All 8,130 listing rows copied the same date and countdown as the raw listing JSON. Lot 336164 had a 28 December 2025 approval, a 28 December 2028 stored date and a “Today” label when observed on 12 December 2026. The pattern is consistent with an approval validity period. The precise official meaning remains undocumented in the inspected material. No date was inferred by subtracting years.

The [DOFE portal](https://foreignjob.dofe.gov.np/) separates pre-permission and job searches. The inspected [job advertisement](https://foreignjob.dofe.gov.np/Home/Detail/13951) and [another advertisement](https://foreignjob.dofe.gov.np/Home/Detail/15908) list dates for publication, approval or interviews. No explicit application deadline was established. The [sample listing detail URL](https://foreignjob.dofe.gov.np/Home/Detail/12743) did not identify the original lot and role during the check. The standalone collector adapter requires a matched identity and an explicit application label. Docker Desktop's engine was unreachable and no exported workflow was present. No live n8n execution or workflow edit was performed.

## Verification results

| Check | Result and scope |
| --- | --- |
| FastAPI and pytest | 28 passed, 1 skipped, 9 warnings. The optional supplied-document test requires the absent practice files `01_Offer_Letter.pdf` and `02_Employment_Contract.pdf`. The separate generated-document workflow passed. |
| Vitest | 21 passed across 7 files. Includes Google button sizing and fallback behavior, automatic expiry at midnight, suggestions, focus and manual refresh, filter persistence, failed logout, cancellation and confirmation. |
| Production build | Vite built 1,662 modules. Main JS was 608.78 kB minified, 164.93 kB gzip. The existing 500 kB chunk warning remains. |
| Live API and browser | All five filters and a combined lot, country, employer, job and currency search returned zero. Public AI current, new and Nepali closing-tomorrow counts matched. The expired archive also had zero confirmed results. |
| Positive fixtures | Isolated in-memory listings and SQLite case tests covered valid, expired, unverified, conflicting, closed, cancelled, withdrawn, new, recollected, multi-role and paginated lots. A read-only PostgreSQL SELECT with literal fixture rows also checked the candidate query, entity decoding, first discovery and exact expiry. No database insert was used for this check. |
| Browser expiry | An intercepted browser response supplied a four-second job. The open page dropped the role, count and suggestions automatically. Focus and manual Refresh fetched again. A separate stale selection on the signed-in case form received HTTP 409 at submission. The form removed the selection and the disposable case count stayed unchanged. |
| Authentication | A disposable SQLite user signed in with email and password against FastAPI. Cancel kept access. Confirm removed the session and draft. The session endpoint returned 401 and Back stayed outside the workspace. OTP and Google account handling, including Google logout, passed backend tests using captured mail and test identity claims. No live email or personal Google login was used. |
| Google rendering | On localhost, both forms showed the full Google button at 440 × 956 in Chrome with matching and mismatched display densities. The button measured 374 × 40 CSS pixels. Both forms opened accounts.google.com on tap. Enter also opened Google on login. Tests stopped before entering credentials. |
| Layout | Chrome checked 1920 × 1080, 1366 × 768, 1024 × 768, 768 × 1024, 390 × 844 and 360 × 800. The scroll check kept the header and sidebar stationary. The mobile drawer opened and closed. Short-screen navigation reached Settings at 1024 × 360. |
| Coverage | Across the six sizes, 18 worker routes passed overflow checks, including all sidebar destinations except References, which was checked separately in both languages. The case routes covered overview, documents, extraction, comparison, findings, references, payments, checklist and report. All six administrator screens, an individual finding and a signed-in DOFE detail page passed overflow checks at all six sizes using isolated browser responses. These were layout checks only. No administrator credentials or private case contents were used. |
| n8n adapter | 12 standalone JavaScript assertions passed for accepted, missing, conflicting, mismatched, incorrectly labelled and closed inputs. Live field extraction awaits an authoritative source. |
| Repository | `git diff --check` passed. |

### Google button on mobile

The original checks measured only the outer container. At 440 × 956 with a 3× emulated pixel ratio on a 1× display, Chrome exposed just 131 × 15 pixels inside a 394 × 44 frame. This matches [Chromium issue 590532657](https://issues.chromium.org/issues/590532657). [Google documents the two stages of button rendering](https://developers.google.com/identity/gsi/web/guides/integrate). The workaround depends on the SDK providing a focusable inline button and a pending frame. If either is absent, Dravya leaves the SDK output alone.

Chrome browser checks used English and Nepali with emulated mobile viewports from 280 to 956 CSS pixels wide, including landscape. The checks covered the actual button bounds, frame contents, horizontal overflow and focus order. Desktop checks covered 1024, 1366 and 1920 pixels. Physical phones and a signed-in Google profile were outside this test.

## Browser screenshots

The public search screenshots use the real database. The positive card screenshot is a test fixture. Signed-in screenshots use a disposable test profile.

- [Current search](references.png) · [Nepali public search](public-ne.png) · [Valid test card before expiry](fixture-current.png)
- [Login](login.png) · [Registration](registration.png) · [Mobile registration](registration-mobile.png)
- [Login at 440 × 956](login-440.png) · [Registration at 440 × 956](register-440.png)
- [Nepali login at 320 px](login-320-ne.png) · [Nepali registration at 320 px](register-320-ne.png)
- [Nepali login at 280 px](login-280-ne.png) · [Nepali registration at 280 px](register-280-ne.png)
- [Dashboard](dashboard.png) · [Mobile dashboard](dashboard-mobile.png) · [Mobile drawer](drawer.png)
- [Settings](settings.png) · [Confirmation](confirmation.png) · [Nepali confirmation](confirmation-ne.png) · [Mobile confirmation](confirmation-mobile.png)
- [Nepali workspace search](references-ne-1024.png) · [Mobile Nepali search](references-ne-360.png) · [Mobile Ask Dravya](chat-mobile.png)

## Modified and added files

### Backend

- [`backend/app/api/v1/ai.py`](../../backend/app/api/v1/ai.py)
- [`backend/app/api/v1/cases.py`](../../backend/app/api/v1/cases.py)
- [`backend/app/api/v1/public.py`](../../backend/app/api/v1/public.py)
- [`backend/app/schemas/all.py`](../../backend/app/schemas/all.py)
- [`backend/app/services/ai_conversation_service.py`](../../backend/app/services/ai_conversation_service.py)
- [`backend/app/services/case_service.py`](../../backend/app/services/case_service.py)
- [`backend/app/services/context_retrieval_service.py`](../../backend/app/services/context_retrieval_service.py)
- [`backend/app/services/dofe_open_lot_service.py`](../../backend/app/services/dofe_open_lot_service.py)
- [`backend/tests/test_dravya_suite.py`](../../backend/tests/test_dravya_suite.py)

### Frontend

- [`frontend/src/App.jsx`](../../frontend/src/App.jsx)
- [`frontend/src/api/client.js`](../../frontend/src/api/client.js)
- [`frontend/src/components/Layout.jsx`](../../frontend/src/components/Layout.jsx)
- [`frontend/src/components/ai/AiChatWindow.jsx`](../../frontend/src/components/ai/AiChatWindow.jsx)
- [`frontend/src/components/ai/DofeResultList.jsx`](../../frontend/src/components/ai/DofeResultList.jsx)
- [`frontend/src/components/auth/GoogleLoginButton.jsx`](../../frontend/src/components/auth/GoogleLoginButton.jsx)
- [`frontend/src/components/home/DofeSearchSection.jsx`](../../frontend/src/components/home/DofeSearchSection.jsx)
- [`frontend/src/components/layout/SiteHeader.jsx`](../../frontend/src/components/layout/SiteHeader.jsx)
- [`frontend/src/components/layout/WorkerSidebar.jsx`](../../frontend/src/components/layout/WorkerSidebar.jsx)
- [`frontend/src/context/AuthContext.jsx`](../../frontend/src/context/AuthContext.jsx)
- [`frontend/src/features/dofe/useDofeRefresh.js`](../../frontend/src/features/dofe/useDofeRefresh.js)
- [`frontend/src/i18n/locales/en.json`](../../frontend/src/i18n/locales/en.json)
- [`frontend/src/i18n/locales/ne.json`](../../frontend/src/i18n/locales/ne.json)
- [`frontend/src/index.css`](../../frontend/src/index.css)
- [`frontend/src/pages/AskDravyaPage.jsx`](../../frontend/src/pages/AskDravyaPage.jsx)
- [`frontend/src/pages/CaseReferencesPage.jsx`](../../frontend/src/pages/CaseReferencesPage.jsx)
- [`frontend/src/pages/CasesPages.jsx`](../../frontend/src/pages/CasesPages.jsx)
- [`frontend/src/pages/ReferencesPage.jsx`](../../frontend/src/pages/ReferencesPage.jsx)
- [`frontend/src/pages/SettingsPage.jsx`](../../frontend/src/pages/SettingsPage.jsx)
- [`frontend/src/test/AccountSession.test.jsx`](../../frontend/src/test/AccountSession.test.jsx)
- [`frontend/src/test/App.test.jsx`](../../frontend/src/test/App.test.jsx)
- [`frontend/src/test/DofeResultList.test.jsx`](../../frontend/src/test/DofeResultList.test.jsx)
- [`frontend/src/test/GoogleLoginButton.test.jsx`](../../frontend/src/test/GoogleLoginButton.test.jsx)
- [`frontend/src/test/References.test.jsx`](../../frontend/src/test/References.test.jsx)

### Collector and evidence

- [`docs/n8n/README.md`](../../docs/n8n/README.md)
- [`docs/n8n/confirm-application.js`](../../docs/n8n/confirm-application.js)
- This report and the 22 screenshots linked above under `docs/verification/`.
