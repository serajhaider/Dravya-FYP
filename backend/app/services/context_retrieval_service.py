from typing import Any, Optional
from sqlalchemy.orm import Session

from app.models.user import User
from app.services.case_service import VerificationCaseService


WEBSITE_HELP_DOCS = [
    {
        "id": "help_platform_overview",
        "title": "Dravya Platform Overview",
        "content": (
            "Dravya is an independent foreign employment verification and contract-comparison platform for Nepali migrant workers. "
            "Key modules: (1) Verification Cases, (2) Private Document Upload (PDF/images) with PDF text extraction & OCR, "
            "(3) Extraction Review where workers confirm or edit extracted fields while preserving originals, "
            "(4) Deterministic Document Comparison across Offer Letter, Employment Contract, and DOFE Reference, "
            "(5) Explainable Findings with page/snippet evidence links, (6) Read-only DOFE Reference Search supporting multiple job roles per lot, "
            "(7) 10-item Verification Checklist, (8) Print & PDF Case Summary Reports, (9) Bilingual English & Nepali UI, and (10) Ask Dravya AI."
        ),
    },
    {
        "id": "help_create_case",
        "title": "How to create a verification case",
        "content": (
            "Go to 'New Verification' in the dashboard sidebar, enter a case name, destination country, "
            "job position, employer, and an optional DOFE lot number (you can still create a case without a lot number)."
        ),
    },
    {
        "id": "help_upload_docs",
        "title": "How to upload and review documents",
        "content": (
            "Inside your case, open 'Documents' to upload PDF or image files of your Offer Letter and Employment Contract. "
            "After extraction completes, open 'Extraction Review' to verify or edit any field before comparing."
        ),
    },
    {
        "id": "help_compare_findings",
        "title": "How comparison and findings work",
        "content": (
            "Dravya compares 13 core conditions and recruitment agency when available (job position, employer, country, salary, currency, "
            "payment frequency, working hours, overtime, accommodation, food, contract duration, recruitment charges, other conditions). "
            "Outcomes are Match, Difference, Missing from Offer, Missing from Contract, Missing from Both, Needs Review (e.g. different currencies), "
            "or Insufficient Information. Missing values are never treated as zero or fraud."
        ),
    },
    {
        "id": "help_dofe_search",
        "title": "How to check a DOFE lot number",
        "content": (
            "Open 'DOFE References' (or the public reference search) and search by lot number, country, employer, or job position. "
            "One lot can contain multiple job positions—select your exact role to compare it with your case."
        ),
    },
    {
        "id": "help_checklist_reports",
        "title": "How to use the verification checklist and reports",
        "content": (
            "Open 'Checklist' inside a case to mark each of the 10 employment checks as reviewed. "
            "Open 'Report' to print or download a PDF summary report with a decision-support disclaimer."
        ),
    },
    {
        "id": "help_language_privacy",
        "title": "Languages, Accounts, and Privacy",
        "content": (
            "Use the EN / नेपाली switcher in the top bar or Account Settings to switch between English and Nepali. "
            "Uploaded documents are stored privately outside the public web root and are accessible only to your account."
        ),
    },
]


class ContextRetrievalService:
    """Builds authorized, retrieval-grounded context and citations for Ask Dravya AI."""

    @staticmethod
    def build_context(
        db: Session,
        user: User,
        mode: str,
        case_id: Optional[int] = None,
    ) -> dict[str, Any]:
        sources: list[dict[str, Any]] = []
        blocks: list[str] = []

        blocks.append(
            "DRAVYA APPLICATION GUIDE:\n"
            + "\n\n".join(f"[{d['title']}]\n{d['content']}" for d in WEBSITE_HELP_DOCS)
        )
        for d in WEBSITE_HELP_DOCS[:3]:
            sources.append({"type": "help_doc", "id": d["id"], "label": d["title"]})

        if case_id is None:
            return {
                "mode": "help",
                "sources": sources,
                "context_text": "\n\n".join(blocks),
            }

        case = VerificationCaseService.get_owned_case(db, case_id, user, allow_admin=False)
        blocks.append(
            f"ACTIVE VERIFICATION CASE (#{case.id}):\nTitle: {case.title}\nCountry: {case.destination_country or 'Not specified'}\n"
            f"Position: {case.job_position or 'Not specified'}\nEmployer: {case.employer_name or 'Not specified'}\n"
            f"Recruitment Agency: {case.recruitment_agency or 'Not specified'}\nDOFE Lot: {case.dofe_lot_no or 'Not linked'}"
        )

        from app.services.lot_detection import active_documents
        for doc in active_documents(case).values():
            sources.append(
                {
                    "type": "document",
                    "id": doc.id,
                    "label": f"{doc.document_type} document",
                }
            )
            cond_lines = []
            for c in doc.extracted_conditions:
                if c.field_name in ("dofe_lot", "lot_occurrence"):
                    continue
                if c.review_status in ("confirmed", "edited") and c.user_reviewed_value:
                    src = f" (Page {c.source_page})" if c.source_page else ""
                    cond_lines.append(f"  - {c.field_name}: {c.user_reviewed_value}{src}")
            blocks.append(
                f"REVIEWED FIELDS ({doc.document_type}):\n"
                + ("\n".join(cond_lines) if cond_lines else "  No reviewed fields are available.")
            )

        if case.selected_reference_snapshot:
            ref = case.selected_reference_snapshot
            sources.append(
                {
                    "type": "dofe_reference",
                    "id": case.dofe_lot_no,
                    "label": f"DOFE Lot {case.dofe_lot_no} ({ref.get('skill_name', 'Role')})",
                    "url": ref.get("source_url"),
                }
            )
            blocks.append(
                "Saved comparison snapshot only. Never infer current recruitment availability from it.\n"
                f"LINKED DOFE REFERENCE (Retrieved: {ref.get('retrieved_at', 'Unknown')}):\n"
                f"  Skill: {ref.get('skill_name')}\n  Salary: {ref.get('salary_text')} {ref.get('currency') or ''}\n"
                f"  Company: {ref.get('company_name')}\n  Country: {ref.get('country_name')}\n"
                f"  Accommodation: {ref.get('accommodation')}\n  Food: {ref.get('food')}\n"
                f"  Contract Period: {ref.get('contract_period')}"
            )

        return {
            "mode": "case",
            "case_id": case.id,
            "sources": sources,
            "context_text": "\n\n".join(blocks),
        }
