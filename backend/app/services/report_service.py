from datetime import datetime, timezone
from typing import Any
from importlib.util import find_spec
from pathlib import Path
from zoneinfo import ZoneInfo
import os
import re

from fastapi import HTTPException

from fpdf import FPDF
from fpdf.enums import XPos, YPos
from sqlalchemy.orm import Session

from app.models.case import VerificationCase
from app.services.comparison_service import source_state, obsolete
from app.services.payment_service import RecruitmentPaymentService


DISCLAIMER_TEXT = (
    "IMPORTANT DISCLAIMER: Dravya is an independent decision-support summary. "
    "It is NOT an official Department of Foreign Employment (DOFE) labour approval certificate, "
    "recruitment agency endorsement, or legal advice. Always inspect original documents and verify "
    "official records directly with DOFE before signing contracts or paying fees."
)


NE = {
    "job_position": "पद / काम",
    "salary": "तलब",
    "currency": "मुद्रा",
    "salary_frequency": "भुक्तानी अवधि",
    "working_hours": "कार्यघण्टा",
    "overtime": "ओभरटाइम सर्त",
    "contract_duration": "करार अवधि",
    "employer": "रोजगारदाता / कम्पनी",
    "destination_country": "गन्तव्य देश",
    "recruitment_agency": "म्यानपावर एजेन्सी",
    "accommodation": "आवास व्यवस्था",
    "food": "खाना व्यवस्था",
    "recruitment_charges": "भर्ना शुल्क",
    "other_conditions": "अन्य सर्तहरू",
    "pending": "बाँकी",
    "queued": "पालो पर्खिँदै",
    "processing": "प्रक्रियामा",
    "failed": "असफल",
    "review_required": "समीक्षा आवश्यक",
    "edited": "सच्याइएको",
    "confirmed": "पुष्टि भयो",
    "reviewed": "समीक्षा भयो",
    "dismissed": "हटाइएको",
    "reference_unavailable": "सन्दर्भमा उपलब्ध छैन",
    "unavailable": "उपलब्ध छैन",
    "match": "मिलान भयो",
    "difference": "फरक देखियो",
    "missing_from_offer": "अफर लेटरमा छुटेको",
    "missing_from_contract": "करारपत्रमा छुटेको",
    "missing_from_both": "दुवैमा छुटेको",
    "needs_review": "समीक्षा आवश्यक",
    "insufficient_information": "तुलना गर्न अपर्याप्त",
    "recruitment_service_charge": "भर्ना सेवा शुल्क",
    "medical_examination": "स्वास्थ्य परीक्षण",
    "insurance": "बीमा",
    "document_preparation": "कागजात तयारी",
    "visa_related": "भिसा सम्बन्धी भुक्तानी",
    "travel_expense": "यात्रा खर्च",
    "other": "अन्य",
    "Offer": "अफर",
    "Contract": "करार",
    "case": "केस"
}


def nepali_finding(finding):
    comp = finding.comparison
    if not comp:
        return "प्रमाण जाँच्नुहोस्।"
    details = comp.calculation_details or {}
    lines = [NE.get(comp.compared_field,comp.compared_field) + " · " + NE.get(comp.outcome,"समीक्षा गर्नुहोस्")]
    for pair, outcome in details.get("pairs",{}).items():
        amount = details.get("amounts",{}).get(pair,{})
        if outcome in ("difference","needs_review"):
            label = " / ".join(NE.get(k,k) for k in pair.split(" / "))
            if amount.get("higher"):
                lines.append(f"{label} · {NE.get(amount['higher'],amount['higher'])} मा {amount['currency']} {amount['difference']} बढी छ।")
            else:
                lines.append(label + " · " + NE[outcome])
    if comp.compared_field == "accommodation" and comp.outcome.startswith("missing"):
        lines.append("उल्लेख नभएकै कारण आवास नदिने निष्कर्ष ननिकाल्नुहोस्। लिखित पुष्टि माग्नुहोस्।")
    return " ".join(lines)


def printable(value):
    text = str(value if value is not None else "-")
    text = re.sub(r"(?i)(?:https?://|file:/|[a-z]:[\\/]|/(?:home|var|users|tmp|srv)/)\S+", "[private link removed]", text)
    text = re.sub(r"(?i)\b(password|secret|token|api[_-]?key|authorization)\s*[:=]\s*\S+", "[redacted]", text)
    return re.sub(r"[\x00-\x08\x0b-\x1f]", " ", text)


class VerificationPDF(FPDF):
    def __init__(self, case_id, generated):
        super().__init__()
        self.case_id = case_id
        self.generated = generated
        self.set_margins(15, 24, 15)
        self.set_auto_page_break(True, 18)
        self.set_title(f"Dravya verification report - Case {case_id}")
        self.set_creator("Dravya")
        fonts = [os.environ.get("DRAVYA_REPORT_FONT"), "C:/Windows/Fonts/Nirmala.ttc",
                 "/usr/share/fonts/truetype/noto/NotoSansDevanagari-Regular.ttf"]
        font = next((Path(path) for path in fonts if path and Path(path).is_file()), None)
        self.unicode_ready = False
        if font and find_spec("uharfbuzz"):
            self.add_font("Report", fname=font)
            self.set_text_shaping(True)
            self.unicode_ready = True

    def header(self):
        self.set_xy(15, 9)
        self.set_font("Helvetica", "B", 12)
        self.set_text_color(9, 101, 102)
        self.cell(75, 8, f"DRAVYA    /    CASE {self.case_id}")
        self.set_font("Helvetica", "", 9)
        self.cell(105, 8, self.generated, align="R")
        self.set_draw_color(179, 210, 212)
        self.line(15, 19, 195, 19)
        self.set_xy(15, 24)

    def footer(self):
        self.set_y(-14)
        self.set_font("Helvetica", "", 9)
        self.set_text_color(75, 97, 115)
        self.cell(135, 7, "Private case report   /   Check original documents before acting")
        self.cell(45, 7, f"Page {self.page_no()}", align="R")

    def heading(self, text):
        if self.will_page_break(24):
            self.add_page()
        self.set_font("Helvetica", "B", 12)
        self.set_text_color(9, 101, 102)
        self.ln(3)
        self.cell(0, 9, text, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    def paragraph(self, value, *, strong=False):
        value = printable(value)
        if any(ord(ch) > 255 for ch in value):
            if not self.unicode_ready:
                raise HTTPException(503, "Unicode PDF support requires a Devanagari font and uharfbuzz.")
            self.set_font("Report", size=10)
            self.set_fallback_fonts(["Helvetica"], exact_match=False)
        else:
            self.set_font("Helvetica", "B" if strong else "", 10)
        self.set_text_color(*((20, 43, 63) if strong else (54, 75, 94)))
        self.multi_cell(0, 5.6, value, new_x=XPos.LMARGIN, new_y=YPos.NEXT)

    def terms(self, items):
        # Use a repeating column key and flowing rows so even a single long correction can split.
        for item in items:
            if self.will_page_break(36):
                self.add_page()
                self.heading("Reviewed terms (continued)")
            name = item["compared_field"].replace("_", " ").title()
            self.set_fill_color(231, 245, 243)
            self.set_text_color(15, 62, 73)
            self.set_font("Helvetica", "B", 10)
            self.cell(0, 7, f"  {name}   /   {item['outcome'].replace('_', ' ')}",
                      fill=True, new_x=XPos.LMARGIN, new_y=YPos.NEXT)
            details = item["calculation_details"] or {}
            evidence = details.get("evidence", {})
            for source in ("offer", "contract"):
                doc = evidence.get(source + "_document")
                if not doc:
                    continue
                page = doc.get("source_page")
                label = source.title() + (f" p.{page}" if page else "")
                label += " / " + (doc.get("review_status") or "unverified")
                self.paragraph(f"{label}  |  {item[source + '_value'] or 'Unavailable'}")
                if doc.get("reviewed_value") is not None and doc["reviewed_value"] != doc.get("extracted_value"):
                    self.paragraph(f"Original extraction  |  {doc.get('extracted_value') or 'Missing'}")
            if evidence.get("dofe_reference") or item["reference_value"] is not None:
                self.paragraph(f"DOFE  |  {item['reference_value'] or 'Unavailable'}")
            if details.get("prior_review", {}).get("notes") and item["outcome"] == "match":
                self.paragraph("Previous review note  |  " + details["prior_review"]["notes"])
            if details.get("reason"):
                self.paragraph(details["reason"])
            if item["is_outdated"]:
                self.paragraph("Recalculate before relying on this result.")
            self.ln(2)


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

        legacy = obsolete(case)
        comparisons = [] if legacy else [
            {
                "compared_field": c.compared_field,
                "offer_value": c.offer_value,
                "contract_value": c.contract_value,
                "reference_value": c.reference_value,
                "outcome": c.outcome,
                "calculation_details": c.calculation_details,
                "is_outdated": c.is_outdated,
            }
            for c in case.comparisons
        ]

        findings = [] if legacy else [
            {
                "id": f.id,
                "finding_type": f.finding_type,
                "title": f.title,
                "summary_ne": nepali_finding(f),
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
            **source_state(case), "requires_recalculation": legacy,
            "comparisons": comparisons,
            "findings": findings,
            "dofe_reference": case.selected_reference_snapshot,
            "payment_summary": {
                "risks": payment_summary["risks"],
                "entries": [dict(id=p.id, payment_date=p.payment_date, amount=f"{p.amount:.2f}", currency=p.currency,
                                 category=p.category, has_receipt=bool(p.receipt_storage_path))
                            for p in payment_summary["items"]],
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
    def generate_pdf_bytes(cls, db: Session, case: VerificationCase, language="en") -> bytes:
        report = cls.build_report_data(db, case)
        local = datetime.fromisoformat(report["generated_at"]).astimezone(ZoneInfo("Asia/Kathmandu"))
        pdf = VerificationPDF(case.id, local.strftime("%d %b %Y   %H:%M:%S Nepal time"))
        pdf.add_page()
        if language == "ne":
            return nepali_report(pdf, report)
        pdf.heading("Employment verification report")
        pdf.paragraph(case.title, strong=True)
        pdf.paragraph(" / ".join(x for x in (case.job_position, case.destination_country, case.status.replace("_", " ")) if x))
        if case.notes:
            pdf.paragraph(f"Case notes  |  {case.notes}")
        ref = report["dofe_reference"]
        if not ref:
            pdf.paragraph("DOFE reference not linked")
        else:
            pdf.heading(f"DOFE lot {case.dofe_lot_no}")
            pdf.paragraph(" / ".join(str(ref[k]) for k in ("skill_name", "company_name", "country_name", "recruitment_agency") if ref.get(k)))
            pdf.paragraph(f"DOFE listing | Retrieved {ref.get('retrieved_at') or 'unknown'}")
            if ref.get("historical"):
                pdf.paragraph(f"Archived ad {ref['ad_id']} / Round {ref['master_lot_id']} / Skill {ref['skill_id']} / Agency {ref['agency_id']}")
                pdf.paragraph("Historical evidence only. Ad IDs can change. Application availability is unconfirmed.")
        if report["requires_recalculation"]:
            pdf.paragraph("Saved comparison needs recalculation. Open Comparison and select Recalculate.")
        elif report["mode"] in ("offer_only", "contract_only"):
            pdf.paragraph("Comparison pending. Link a reference or upload the other employment document.")
        elif report["mode"] == "review":
            pdf.paragraph("Review extraction against the original document.")
        pdf.heading(" / ".join(report["sources"]) or "Employment documents")
        pdf.terms(report["comparisons"])
        if not report["comparisons"]:
            pdf.paragraph("No comparisons generated yet.")
        pdf.heading("Findings and review")
        if not report["findings"]:
            pdf.paragraph("No findings recorded.")
        for finding in report["findings"]:
            pdf.paragraph(f"{finding['title']} / {finding['review_status']}", strong=True)
            pdf.paragraph(finding["description"])
            if finding["user_notes"]:
                pdf.paragraph("Review notes  |  " + finding["user_notes"])
        if pdf.will_page_break(135) and report["payment_summary"]["entries"]:
            pdf.add_page()
        pdf.heading("Payment evidence")
        payments = report["payment_summary"]
        for row in payments["entries"]:
            receipt = "Receipt attached" if row["has_receipt"] else "Receipt missing"
            pdf.paragraph(f"#{row['id']} / {row['payment_date']} / {row['category'].replace('_', ' ')} / "
                          f"{row['currency']} {row['amount']} / {receipt}")
        for risk in payments["risks"]:
            pdf.paragraph(risk["evidence"], strong=True)
            pdf.paragraph(risk["reason"] + " " + risk["action"])
        totals = ", ".join(f"{k} {v:.2f}" for k, v in payments["totals_by_currency"].items())
        pdf.paragraph("Totals  |  " + (totals or "No payments recorded"))
        ck = report["checklist"]
        pdf.paragraph(f"Checklist  |  {ck['checked']} of {ck['total']} items reviewed")
        pdf.heading("Scope of this report")
        pdf.paragraph(report["disclaimer"])
        return bytes(pdf.output())


def nepali_report(pdf, report):
    """Render the same evidence in Nepali. Values and original excerpts stay verbatim."""
    def title(value):
        pdf.ln(3)
        pdf.paragraph(value,strong=True)
    title("रोजगारी प्रमाण जाँच प्रतिवेदन")
    pdf.paragraph(report["case"]["title"])
    if report["case"]["notes"]:
        pdf.paragraph(report["case"]["notes"])
    ref = report["dofe_reference"]
    if ref:
        pdf.paragraph(" · ".join(str(ref[k]) for k in ("lot_no","skill_name","company_name","country_name","agency","retrieved_at") if ref.get(k)))
        pdf.paragraph("ऐतिहासिक अभिलेख। आवेदन खुला रहेको पुष्टि छैन।")
    else:
        pdf.paragraph("DOFE सन्दर्भ जोडिएको छैन।")
    if report["requires_recalculation"]:
        pdf.paragraph("तुलना फेरि चलाउनुहोस्।")
    elif report["mode"] != "compare":
        pdf.paragraph("तुलना बाँकी छ। कागजात र सन्दर्भ जाँच्नुहोस्।")
    for row in report["comparisons"]:
        if pdf.will_page_break(34):
            pdf.add_page()
        title(NE.get(row["compared_field"],row["compared_field"])+" · "+NE.get(row["outcome"],"जाँच्नुहोस्"))
        details=row["calculation_details"] or {}
        for source in report["sources"]:
            key=source.lower()
            value=row.get(("reference" if key=="dofe" else key)+"_value")
            evidence=details.get("evidence",{}).get(key+"_document") or {}
            label=NE.get(source,source)
            if evidence.get("source_page"):
                label+=f" पृष्ठ {evidence['source_page']}"
            pdf.paragraph(label+" · "+(value or "उपलब्ध छैन"))
            if evidence.get("reviewed_value") is not None and evidence.get("extracted_value")!=value:
                pdf.paragraph("मूल पाठ · "+(evidence.get("extracted_value") or "उपलब्ध छैन"))
        for pair,outcome in details.get("pairs",{}).items():
            pdf.paragraph(" / ".join(NE.get(x,x) for x in pair.split(" / "))+" · "+NE.get(outcome,outcome))
    title("निष्कर्ष र टिप्पणी")
    for finding in report["findings"]:
        pdf.paragraph(finding["summary_ne"]+" · "+NE.get(finding["review_status"],"बाँकी"))
        if finding["user_notes"]:pdf.paragraph(finding["user_notes"])
    title("भुक्तानी विवरण")
    summary=report["payment_summary"]
    for entry in summary["entries"]:
        pdf.paragraph(f"#{entry['id']} · {entry['payment_date']} · {NE.get(entry['category'],entry['category'])} · {entry['currency']} {entry['amount']} · "+("रसिद छ" if entry["has_receipt"] else "रसिद छैन"))
    for item in summary["risks"]:
        guidance={"unsupported":"लिखित शुल्क विवरण माग्नुहोस्।","review":"मुद्रा वा रकम फरक छ। मूल विवरण जाँच्नुहोस्।","within":"थप शुल्क छैन।","clarify":f"{item['currency']} {item['extra']} अतिरिक्त शुल्कको कारण सोध्नुहोस्।"}
        pdf.paragraph(NE.get(item['purpose'],item['purpose'])+" · "+item["currency"]+" "+item["paid"]+" · "+guidance[item["status"]])
    for code,total in summary["totals_by_currency"].items():pdf.paragraph(f"कुल · {code} {total:.2f}")
    pdf.paragraph(f"जाँचसूची · {report['checklist']['checked']} / {report['checklist']['total']}")
    pdf.paragraph("यो निर्णय लिन सहयोग गर्ने निजी सारांश हो। यो श्रम स्वीकृति, रोजगारीको ग्यारेन्टी वा कानुनी सल्लाह होइन। हस्ताक्षर वा भुक्तानी गर्नुअघि मूल कागजात र आधिकारिक अभिलेख जाँच्नुहोस्।")
    return bytes(pdf.output())
