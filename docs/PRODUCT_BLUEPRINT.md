# Dravya — Product Blueprint & User-Centered Design Plan

**Project Title:** Dravya: Design and Development of an Explainable Web Platform for Foreign Employment Contract Discrepancy and Recruitment Risk Analysis among Nepali Migrant Workers  
**Purpose:** Independent foreign-employment document verification and recruitment-risk decision support for Nepali migrant workers. Dravya is not a government portal, recruitment agency, or legal-advice service.

---

## 1. Who is the primary user of Dravya?
The primary user is a **Nepali migrant worker** (or a close family member helping them) preparing to take up overseas employment—for example, a worker offered a carpenter position in the UAE. Many users access the platform on a mobile phone, may be more comfortable in Nepali (`नेपाली`) than English, and may be encountering formal multi-page English employment contracts for the first time.

## 2. What problem brings that person to the website?
Workers often receive separate documents and verbal promises from recruitment agencies or sub-agents—an offer letter, a final employment contract, a DOFE lot number, and a requested service charge—without a simple way to check whether those numbers, job titles, employers, and living conditions actually match before paying fees or departing Nepal.

## 3. What information would the worker already have?
Depending on their stage in the recruitment process, the worker typically has one or more of:
- A DOFE demand lot number (`lot_no`).
- An offer letter (PDF or phone photo).
- An employment contract (PDF or phone photo).
- The stated destination country, employer name, recruitment agency name, and job title.
- Receipts or notes of recruitment payments already made.

## 4. What does the worker need to verify first?
First, the worker wants to check **whether the DOFE lot number exists in available records** and whether the employer, job position, and salary line up. Second, they want to compare their **offer letter against their employment contract** to catch differences in salary, currency, working hours, food, accommodation, or contract duration before signing or paying.

## 5. What action should be available without registration?
- **Quick DOFE Reference Search** (by lot number, country, employer, or job title) with exact source retrieval timestamps.
- **Verification Guide / Checklist Preview** ("What Should You Check Before Accepting an Offer?") so workers can learn what to inspect even before uploading files.
- **Language Switching** (`EN` / `नेपाली`) across all public pages.

## 6. When should the website request login?
Login or registration is requested only when the user wants **private, persistent storage**:
- Creating a verification case.
- Uploading private offer letters or contracts.
- Saving reviewed/corrected extracted fields, findings, checklists, or payment receipts.
- Using **Ask Dravya AI** on their personal case documents.

## 7. What can the worker do after login?
Inside the authenticated worker workspace, the user can:
1. Create and manage verification cases (one case per job offer).
2. Upload offer letters, contracts, and supporting documents privately.
3. Review and correct extracted employment conditions.
4. Run deterministic side-by-side comparisons (Offer vs. Contract vs. DOFE snapshot).
5. Inspect plain-language findings linked to exact document page numbers.
6. Record recruitment payments grouped by currency with receipts.
7. Track a 10-item verification checklist.
8. Ask grounded follow-up questions in English or Nepali via **Ask Dravya AI**.
9. Export a JSON or PDF case summary report.

## 8. What should happen after uploading a document?
1. The file is validated (MIME/magic bytes) and stored outside the public web root.
2. Python PDF/OCR extraction parses key fields (job position, salary, currency, hours, overtime, food, accommodation, contract duration, employer) along with page citations.
3. The worker is guided to **Review Extracted Information**, where they can confirm or edit any field while preserving the original extracted value for auditability.

## 9. How should comparison results be explained?
Comparison results use clear, non-accusatory statuses:
- **Match:** Both documents state equivalent terms.
- **Difference:** Documents state conflicting numbers or terms (e.g., 1,200 AED vs. 1,000 AED).
- **Missing Information:** Present in one document but absent from the other.
- **Needs Review:** Different currencies, ambiguous periods, or unclear wording.
- **Unable to Compare:** Insufficient data in both sources.

Dravya **never** labels an employer or agency "fraudulent." Every finding states what was checked, what each source says, where it came from, and what the worker should clarify in writing before signing.

## 10. What should happen when official reference information is unavailable?
If a DOFE lot number is not found in the collected PostgreSQL snapshot (or the worker does not have one yet):
- Dravya clearly reports that no matching record is present in the collected snapshot and displays the snapshot's retrieval nature.
- The worker can still create the case and compare their offer letter and contract without a lot number.
- Official DOFE portals (`dofe.gov.np`, `foreignjob.dofe.gov.np`) are linked so the worker can verify live official status directly.

## 11. How does the worker record recruitment payments?
In the **Recruitment Payments** module, the worker records each payment with amount, currency, date, category/purpose, recipient, notes, and an optional receipt upload. Totals are **grouped strictly by currency** (never silently converted) so workers can track exact out-of-pocket expenses.

## 12. How does the worker know what still needs checking?
Two mechanisms work together:
1. **Dashboard "Continue Where You Stopped" prompts:** Directly tells the worker the next concrete step for each active case (e.g., *"Upload your offer letter to continue"* or *"Your document information is ready for review"*).
2. **Case Verification Checklist:** Tracks 10–11 concrete checks (job title, salary, hours, overtime, accommodation, food, duration, charges, DOFE reference, discrepancies) with an explicit reminder that completing the checklist is for personal readiness, not official approval.

## 13. When is Ask Dravya AI genuinely useful?
Ask Dravya AI is useful **after** a worker has uploaded documents or wants help navigating the platform:
- Explaining unfamiliar contract clauses in plain English or Nepali.
- Summarizing differences already detected by the deterministic comparison engine.
- Pointing out which document and page states a given condition.
- Guiding the worker through platform steps (e.g., how to check a lot number or record a payment).

It is strictly grounded in authorized case data, DOFE snapshots, and platform help guides, and shows an honest unavailable state if no AI provider is configured.

## 14. What information should the administrator manage?
Administrators monitor and curate platform integrity without altering raw DOFE records:
- **DOFE Collection Monitor:** Real-time counts from PostgreSQL (`pending`, `processing`, `completed`, `failed` lots, snapshots, jobs, and logs).
- **Reference Sources:** Curated reference entries and retrieval timestamps (enable/disable).
- **User Management:** View accounts and manage active status/roles.
- **Feedback & Audit Logs:** Review user feedback and system audit trails.

## 15. What functions are essential for a working first version?
1. Public **Quick DOFE Lot Search** & detailed multi-role lot view backed by PostgreSQL.
2. Secure **Email + OTP** and **Google Sign-In** authentication.
3. **Case Creation + Document Upload + Extraction Review** pipeline.
4. **Deterministic Comparison + Explainable Findings** with page evidence.
5. **Recruitment Payment Tracker** (currency-grouped) & **Verification Checklist**.
6. **Grounded Bilingual Ask Dravya AI** + **Admin DOFE Monitor**.
