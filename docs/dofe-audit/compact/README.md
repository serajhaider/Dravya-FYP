# Dravya DOFE interview cards

**27 December 2026, Nepal time**

In Chrome at 1440 × 940, the first result row shrank from **4,731 to 444 pixels**. Lot 343793 now shows one upcoming interview and eight additional entries. Opening details leaves the other cards in place. The screenshots below use live public data from the local Dravya application.

## Before and after

| View | Original | Compact |
| --- | --- | --- |
| English desktop | [Before](before-desktop.png) | [After](after-desktop.png) |
| English mobile | [Before](before-mobile.png) | [After](after-mobile.png) |
| Lot 343793 | [Full original card](before-343793.png) | [Compact card](after-343793.png) |
| Nepali desktop | [Before](before-nepali.png) | [After](after-nepali.png) |

The original page had no details dialog. The new [role and pay view](after-343793-details.png) and [grouped schedule](after-343793-schedule.png) show the top and bottom of the same dialog. Additional checks covered [tablet](after-tablet.png), [mobile details](after-mobile-details.png), [Nepali mobile](after-mobile-nepali.png) and [Nepali details](after-nepali-details.png).

## What caused the repetition

PostgreSQL stores checked interview lists by position. The API expands each eligible list, groups positions under their lot, then paginates lots. This preserves the role relationships. The previous component compared entire arrays as JSON strings. Different ordering prevented equivalent schedules from matching. Partly overlapping schedules also repeated. The grid stretched adjacent cards to the tallest one. Encoded venue and newspaper text passed through unchanged.

The presentation now compares individual upcoming entries within a recruitment group. It preserves official role titles, individual ad identifiers, employer, agency, destination, round, dates, times, locations and publication associations. A verified master lot can cover multiple role advertisements. Different venues at one time share a heading. The combined Janakpur venue description is kept as its own official entry because splitting or merging it would change the recorded wording.

The API adds role identifiers and listing pay. The detail lookup runs on the current page only. It shows contract and benefit information only when a single reference matches the lot, role, employer, agency, destination, pay and currency. It associates the publication date by matching the recorded interview fields. The UI decodes entities as text and retains React escaping. The schedule remains separate from application eligibility.

## Live validation

The 10:07 read-only comparison found **3,043 historical lots and 32,109 observations**. The API returned 10 eligible lots and 57 roles. All 138 upcoming role-level entries matched the database by lot, role, discovery timestamp, ad ID, start, end date, venue and publisher. These are role assignments, so multiple entries can refer to the same interview.

| Lot | Positions | Upcoming role entries | Distinct schedule entries |
| --- | ---: | ---: | ---: |
| 343793 | 5 | 45 | 9 |
| 319380 | 3 | 3 | 1 |
| 351602 | 2 | 4 | 2 |

The live records for 343793 included Brick Layer alongside the four originally described positions. Its nine entries span five start dates. A Painter search displayed Painter first. Show More loaded the other eligible positions without changing the search. Lot 351602 displayed “S&S TRAINING CENTER”. Two five-lot pages covered the same ten lots in the same order with no duplicates. Recently Added, Added Today, Interviews Today, Interviews Tomorrow and the separate valid-deadline query each returned zero at the check. No eligibility logic was loosened.

Chrome showed three cards per row at 1440 pixels, two at 820 and one at 390. English and Nepali fit the mobile layout. Enter, Tab, Escape and the close button worked. The selected role survived refresh. Closing restored focus and the original scroll position. The browser still requested the missing favicon and received the existing 404. Guest authentication checks also returned the expected 401. No new application errors appeared.

## Isolated checks

- The production build succeeded. Vite warned about the approximately 630 kB JavaScript bundle. The build went to a temporary directory, leaving the deployed build alone.
- All 36 frontend tests and 53 backend tests passed. No failures. The optional practice-document test was skipped because the PDF fixtures were unavailable. Backend tests used disposable SQLite, temporary storage and blocked external integrations.
- Fixtures covered single and shared schedules, different roles and employers, rounds, dates, end times, multiple locations, publication ownership, very long names, missing optional values, entity decoding and expired entries. A 360-pixel Chrome viewport showed one 436-pixel card for 20 positions sharing 50 entries. The dialog retained 50 entries with internal scrolling.
- A controlled browser clock advanced the preview after expiry, preserved the selected role and replaced the open dialog content with a notice when the last session passed. A separate intercepted deadline response verified that selecting the second role retained its lot and job key through the login redirect. No case was created.

## Scope and limitations

No changes were made to PostgreSQL records, schema, collection workers, scheduled tasks, n8n, Docker, credentials or cases. The API reads existing evidence. The data can continue to change as scheduled jobs run. Verification actions remain on the existing deadline-confirmed role flow. Interview-only results have no verified application job key and retain the availability warning. The UI cannot supply end times or conditions that were never recorded.

### Code and tests

- [Reference page](../../../frontend/src/pages/ReferencesPage.jsx), [interview cards and dialog](../../../frontend/src/features/dofe/InterviewCard.jsx), [grouping and text decoding](../../../frontend/src/features/dofe/interviewDisplay.js) and [Ask Dravya results](../../../frontend/src/components/ai/DofeResultList.jsx)
- [English](../../../frontend/src/i18n/locales/en.json) and [Nepali](../../../frontend/src/i18n/locales/ne.json) labels
- [Interview response service](../../../backend/app/services/dofe_interview_service.py) and [backend tests](../../../backend/tests/test_dofe_interviews.py)
- [Grouping tests](../../../frontend/src/test/InterviewDisplay.test.js) and [dialog tests](../../../frontend/src/test/InterviewDialog.test.jsx)
