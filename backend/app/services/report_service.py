from datetime import datetime, timezone
from typing import Any

from fpdf import FPDF
from fpdf.enums import XPos, YPos
from sqlalchemy.orm import Session

from app.models.case import VerificationCase
from app.services.payment_service import RecruitmentPaymentService


DISCLAIMER_TEXT = (
    "IMPORTANT DISCLAIMER: Dravya is an independent decision-support summary. "
    "It is NOT an official Department of Foreign Employment (DOFE) labour approval certificate, "
    "recruitment agency endorsement, or legal advice. Always inspect original documents and verify "
    "official records directly with DOFE before signing contracts or paying fees."
)


def _latin_safe(text: Any) -> str:
    if text is None:
        return "-"
    s = str(text)
    return s.encode("latin-1", errors="replace").decode("latin-1")


class CaseReportService:
    @staticmethod
    def build_report_data(db: Session, case: VerificationCase) -> dict[str, Any]:
        docs = [
            {
                "id": d.id,
                "document_type": d.document_type,
                "original_filename": d.original_filename,
                "processing_status": d.processing_status,
                "ocr_engine": d.ocr_engine,
                "page_count": d.page_count,
                "created_at": d.created_at.isoformat() if d.created_at else None,
            }
            for d in case.documents
        ]

        comparisons = [
            {
                "compared_field": c.compared_field,
                "offer_value": c.offer_value,
                "contract_value": c.contract_value,
                "reference_value": c.reference_value,
                "outcome": c.outcome,
                "is_outdated": c.is_outdated,
            }
            for c in case.comparisons
        ]

        findings = [
            {
                "id": f.id,
                "finding_type": f.finding_type,
                "title": f.title,
                "description": f.description,
                "review_status": f.review_status,
                "user_notes": f.user_notes,
            }
            for f in case.findings
        ]

        payment_summary = RecruitmentPaymentService.get_summary(db, case)
        checklist = [
            {
                "checklist_key": item.checklist_key,
                "is_checked": item.is_checked,
                "reviewed_at": item.reviewed_at.isoformat() if item.reviewed_at else None,
            }
            for item in case.checklist_items
        ]
        checked_count = sum(1 for i in checklist if i["is_checked"])

        return {
            "generated_at": datetime.now(timezone.utc).isoformat(),
            "disclaimer": DISCLAIMER_TEXT,
            "case": {
                "id": case.id,
                "title": case.title,
                "destination_country": case.destination_country,
                "job_position": case.job_position,
                "employer_name": case.employer_name,
                "recruitment_agency": case.recruitment_agency,
                "dofe_lot_no": case.dofe_lot_no,
                "status": case.status,
                "notes": case.notes,
            },
            "documents": docs,
            "comparisons": comparisons,
            "findings": findings,
            "dofe_reference": case.selected_reference_snapshot,
            "payment_summary": {
                "count": payment_summary["count"],
                "totals_by_currency": payment_summary["totals_by_currency"],
                "with_receipt": payment_summary["with_receipt"],
                "without_receipt": payment_summary["without_receipt"],
                "dofe_reference_charge_note": payment_summary["dofe_reference_charge_note"],
            },
            "checklist": {
                "checked": checked_count,
                "total": len(checklist),
                "items": checklist,
            },
        }

    @classmethod
    def generate_pdf_bytes(cls, db: Session, case: VerificationCase) -> bytes:
        report = cls.build_report_data(db, case)
        pdf = FPDF()
        pdf.set_auto_page_break(auto=True, margin=15)
        pdf.add_page()

        pdf.set_font("Helvetica", "B", 16)
        pdf.cell(0, 10, "Dravya - Verification Case Summary Report", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

        pdf.set_font("Helvetica", "", 9)
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(0, 5, _latin_safe(report["disclaimer"]))
        pdf.ln(3)

        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, "1. Case Details", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font("Helvetica", "", 10)
        c = report["case"]
        for label, val in [
            ("Title", c["title"]),
            ("Destination Country", c["destination_country"]),
            ("Job Position", c["job_position"]),
            ("Employer", c["employer_name"]),
            ("Recruitment Agency", c["recruitment_agency"]),
            ("DOFE Lot No", c["dofe_lot_no"]),
            ("Status", c["status"]),
        ]:
            pdf.cell(0, 6, _latin_safe(f"{label}: {val or 'Not specified'}"), new_x=XPos.LMARGIN, new_y=YPos.NEXT)

        pdf.ln(3)
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, "2. Document Comparisons", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font("Helvetica", "", 9)
        if not report["comparisons"]:
            pdf.cell(0, 6, "No comparisons generated yet.", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        else:
            for comp in report["comparisons"]:
                line = (
                    f"- {comp['compared_field']}: Offer='{comp['offer_value'] or 'Missing'}' | "
                    f"Contract='{comp['contract_value'] or 'Missing'}' | "
                    f"DOFE='{comp['reference_value'] or '-'}' -> {comp['outcome']}"
                )
                pdf.set_x(pdf.l_margin)
                pdf.multi_cell(0, 5, _latin_safe(line))

        pdf.ln(3)
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, "3. Explainable Findings", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font("Helvetica", "", 9)
        if not report["findings"]:
            pdf.cell(0, 6, "No discrepancy findings recorded.", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        else:
            for f in report["findings"]:
                pdf.set_x(pdf.l_margin)
                pdf.multi_cell(
                    0,
                    5,
                    _latin_safe(f"[{f['review_status'].upper()}] {f['title']}: {f['description']}"),
                )

        pdf.ln(3)
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, "4. Recruitment Payments & Checklist", new_x=XPos.LMARGIN, new_y=YPos.NEXT)
        pdf.set_font("Helvetica", "", 9)
        ps = report["payment_summary"]
        totals_str = ", ".join(f"{amt:g} {cur}" for cur, amt in ps["totals_by_currency"].items()) or "None recorded"
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(
            0,
            5,
            _latin_safe(
                f"Recorded payments: {ps['count']} ({totals_str}). "
                f"With receipts: {ps['with_receipt']}, Without receipts: {ps['without_receipt']}."
            ),
        )
        ck = report["checklist"]
        pdf.cell(0, 6, f"Checklist progress: {ck['checked']} of {ck['total']} items reviewed.", new_x=XPos.LMARGIN, new_y=YPos.NEXT)

        out = pdf.output()
        return bytes(out) if isinstance(out, (bytes, bytearray)) else str(out).encode("latin-1")
