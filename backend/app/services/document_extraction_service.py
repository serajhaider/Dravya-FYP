from datetime import datetime, timezone
import hashlib
from pathlib import Path
import re
from typing import Any, Optional
import uuid

from fastapi import HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.database import SessionLocal
from app.models.case import VerificationCase
from app.models.document import Document, ExtractedCondition
from app.models.user import User
from app.services.case_service import VerificationCaseService
from app.services.lot_detection import record_detection
from app.services.ocr_service import OcrService

ALLOWED_MIME_TYPES = {
    "application/pdf": [".pdf"],
    "image/png": [".png"],
    "image/jpeg": [".jpg", ".jpeg"],
    "image/webp": [".webp"],
}

EXTRACTION_FIELD_ORDER = [
    "job_position",
    "salary",
    "currency",
    "salary_frequency",
    "working_hours",
    "overtime",
    "contract_duration",
    "employer",
    "destination_country",
    "recruitment_agency",
    "accommodation",
    "food",
    "recruitment_charges",
    "other_conditions",
]

FIELD_PATTERNS: dict[str, list[re.Pattern[str]]] = {
    "job_position": [
        re.compile(r"(?:job\s*(?:title|position|role)|position|designation|trade|occupation|पद)\s*[:\-–]\s*([^\n\r;]{2,100})", re.I),
    ],
    "salary": [
        # A scanned Devanagari label may lose its colon. Require a same-line amount.
        re.compile(r"(?m)^[ \t]*(?:मासिक[ \t]+)?तलब[ \t]+((?:[A-Z]{3}[ \t]+)?\d[\d,.]*(?:[ \t]+[^\r\n;]{1,60})?)[ \t]*\r?$"),
        re.compile(r"(?:basic\s*salary|total\s*salary|gross\s*salary|monthly\s*salary|salary|basic\s*pay|remuneration|wage|मासिक\s*तलब|तलब)\s*[:\-–]\s*([^\n\r;]{2,80})", re.I),
    ],
    "working_hours": [
        re.compile(r"(?m)^[ \t]*काम[ \t]+गर्ने[ \t]+समय[ \t]+([^\r\n;]{1,60}घण्टा[^\r\n;]{0,24})"),
        re.compile(r"(?:working\s*hours|work\s*hours|duty\s*hours|hours\s*per\s*day|काम\s*गर्ने\s*समय)\s*[:\-–]\s*([^\n\r;]{2,80})", re.I),
        re.compile(r"(\d{1,2}\s*hours?\s*(?:per\s*day|daily|/day)(?:[^.\n]{0,40})?)", re.I),
    ],
    "overtime": [
        re.compile(r"(?:overtime(?:\s*terms|\s*pay)?|ot\s*terms|ओभरटाइम)\s*[:\-–]\s*([^\n\r;]{2,120})", re.I),
    ],
    "contract_duration": [
        re.compile(r"(?:contract\s*(?:period|duration|term)|duration\s*of\s*contract|period\s*of\s*employment|करार\s*अवधि)\s*[:\-–]\s*([^\n\r;]{2,80})", re.I),
        re.compile(r"(\d+\s*(?:years?|months?)\s*(?:contract|renewable)?)", re.I),
    ],
    "employer": [
        re.compile(r"(?:employer(?:\s*name)?|company(?:\s*name)?|रोजगारदाता|कम्पनी)\s*[:\-–]\s*([^\n\r;]{2,120})", re.I),
    ],
    "destination_country": [
        re.compile(r"(?:destination\s*country|country\s*of\s*employment|work\s*location|country|देश)\s*[:\-–]\s*([^\n\r;]{2,80})", re.I),
    ],
    "recruitment_agency": [
        re.compile(r"(?:recruitment\s*agency|manpower\s*agency|agency(?:\s*name)?|म्यानपावर)\s*[:\-–]\s*([^\n\r;]{2,120})", re.I),
    ],
    "accommodation": [
        re.compile(r"(?:accommodation|housing|lodging|आवास)\s*[:\-–]\s*([^\n\r;]{2,100})", re.I),
    ],
    "food": [
        re.compile(r"(?:food(?:\s*allowance)?|meals?|messing|खाना)\s*[:\-–]\s*([^\n\r;]{2,100})", re.I),
    ],
    "recruitment_charges": [
        re.compile(r"(?:recruitment\s*(?:charge|fee|cost)s?|service\s*(?:charge|fee)|agency\s*fee|लागत\s*शुल्क|सेवा\s*शुल्क)\s*[:\-–]\s*([^\n\r;]{2,100})", re.I),
    ],
    "other_conditions": [
        re.compile(r"(?:medical|insurance|air\s*ticket|annual\s*leave|probation|deductions?)\s*[:\-–]\s*([^\n\r;]{2,140})", re.I),
    ],
}

CURRENCY_REGEX = re.compile(r"\b(AED|SAR|QAR|KWD|OMR|BHD|MYR|JPY|KRW|USD|EUR|GBP|NPR|INR|SGD|RON)\b", re.I)
FREQ_REGEX = re.compile(r"\b(per\s*month|monthly|/month|p\.m\.|per\s*hour|hourly|weekly|annually|मासिक)\b", re.I)


def _detect_magic_mime(header: bytes, claimed_mime: str, filename: str) -> str:
    if header.startswith(b"%PDF"):
        return "application/pdf"
    if header.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if header.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if header[:4] == b"RIFF" and header[8:12] == b"WEBP":
        return "image/webp"
    ext = Path(filename).suffix.lower()
    if claimed_mime in ALLOWED_MIME_TYPES and ext in ALLOWED_MIME_TYPES[claimed_mime]:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="File content signature does not match an allowed PDF or image format.",
        )
    raise HTTPException(
        status_code=status.HTTP_400_BAD_REQUEST,
        detail="Only valid PDF, PNG, JPG, and WEBP files are accepted.",
    )


def extract_structured_conditions(pages: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Deterministically extract structured employment fields and source citations from page text."""
    results: dict[str, dict[str, Any]] = {}

    for page_obj in pages:
        page_num = page_obj.get("page") or 1
        text = page_obj.get("text") or ""
        if not text:
            continue

        for field_name, patterns in FIELD_PATTERNS.items():
            if field_name in results:
                continue
            for pat in patterns:
                match = pat.search(text)
                if match:
                    val = match.group(1).strip().rstrip(".")
                    snippet = match.group(0).strip()[:180]
                    results[field_name] = {
                        "field_name": field_name,
                        "extracted_value": val,
                        "normalized_value": val.lower().strip(),
                        "confidence": 0.85,
                        "source_page": page_num,
                        "source_location": f"Page {page_num}: \"{snippet}\"",
                    }
                    break

    # Other clauses (especially fees) cannot establish salary units.
    salary_entry = results.get("salary")
    salary_search_space = salary_entry["extracted_value"] if salary_entry else ""

    cur_match = CURRENCY_REGEX.search(salary_search_space)
    if cur_match:
        results["currency"] = {
            "field_name": "currency",
            "extracted_value": cur_match.group(1).upper(),
            "normalized_value": cur_match.group(1).upper(),
            "confidence": 0.88 if salary_entry else 0.72,
            "source_page": salary_entry["source_page"] if salary_entry else 1,
            "source_location": f"Detected currency token '{cur_match.group(1).upper()}'",
        }

    freq_match = FREQ_REGEX.search(salary_search_space)
    if not freq_match and salary_entry and "मासिक" in salary_entry["source_location"]:
        freq_match = FREQ_REGEX.search(salary_entry["source_location"])
    if freq_match:
        raw_freq = freq_match.group(1).lower()
        norm_freq = "monthly" if any(k in raw_freq for k in ["month", "p.m", "मासिक"]) else raw_freq
        results["salary_frequency"] = {
            "field_name": "salary_frequency",
            "extracted_value": norm_freq,
            "normalized_value": norm_freq,
            "confidence": 0.85,
            "source_page": salary_entry["source_page"] if salary_entry else 1,
            "source_location": f"Detected payment period '{freq_match.group(1)}'",
        }

    # Ensure every expected field exists in the review list (None when not found so worker can fill in)
    ordered_output = []
    for fname in EXTRACTION_FIELD_ORDER:
        if fname in results:
            ordered_output.append(results[fname])
        else:
            ordered_output.append(
                {
                    "field_name": fname,
                    "extracted_value": None,
                    "normalized_value": None,
                    "confidence": None,
                    "source_page": None,
                    "source_location": None,
                }
            )
    return ordered_output


class DocumentService:
    @staticmethod
    async def save_uploaded_document(
        db: Session,
        case: VerificationCase,
        user: User,
        document_type: str,
        upload_file: UploadFile,
    ) -> Document:
        if document_type not in ("offer_letter", "contract", "other"):
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="document_type must be offer_letter, contract, or other.",
            )

        settings = get_settings()
        content = await upload_file.read()
        if not content:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded file is empty.")
        if len(content) > settings.max_upload_bytes:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail=f"File exceeds maximum allowed size of {settings.MAX_UPLOAD_SIZE_MB} MB.",
            )

        safe_mime = _detect_magic_mime(
            content[:16],
            upload_file.content_type or "",
            upload_file.filename or "document.bin",
        )
        ext = ALLOWED_MIME_TYPES[safe_mime][0]
        safe_storage_name = f"case_{case.id}_{uuid.uuid4().hex}{ext}"
        dest_dir = settings.storage_path / f"user_{user.id}"
        dest_dir.mkdir(parents=True, exist_ok=True)
        dest_path = dest_dir / safe_storage_name
        dest_path.write_bytes(content)

        sha256_hash = hashlib.sha256(content).hexdigest()
        original_name = Path(upload_file.filename or f"document{ext}").name[:255]

        doc = Document(
            case_id=case.id,
            user_id=user.id,
            document_type=document_type,
            original_filename=original_name,
            storage_path=str(dest_path),
            mime_type=safe_mime,
            file_size=len(content),
            sha256_hash=sha256_hash,
            processing_status="queued",
            extraction_status="queued",
        )
        db.add(doc)
        db.flush()

        VerificationCaseService.log_activity(
            db,
            case_id=case.id,
            user_id=user.id,
            action="document.uploaded",
            description=f"Uploaded {document_type.replace('_', ' ')}: {original_name}",
        )
        if case.status == "draft":
            case.status = "in_review"
        from app.services.comparison_service import ComparisonService
        ComparisonService.recalculate_case_comparisons(db, case)
        db.refresh(doc)
        return doc

    @staticmethod
    def get_owned_document(db: Session, document_id: int, user: User) -> Document:
        doc = db.get(Document, document_id)
        if not doc or doc.user_id != user.id:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
        return doc

    @staticmethod
    def delete_document(db: Session, doc: Document, user: User) -> None:
        file_path = Path(doc.storage_path)
        case_id = doc.case_id
        orig_name = doc.original_filename
        db.delete(doc)
        VerificationCaseService.log_activity(
            db,
            case_id=case_id,
            user_id=user.id,
            action="document.deleted",
            description=f"Deleted document: {orig_name}",
        )
        from app.services.comparison_service import ComparisonService
        db.flush()
        ComparisonService.recalculate_case_comparisons(db, db.get(VerificationCase, case_id))
        if file_path.exists():
            try:
                file_path.unlink()
            except OSError:
                pass


def run_document_processing_job(document_id: int) -> None:
    """Background worker task that extracts text, runs OCR if needed, and populates ExtractedCondition rows."""
    db = SessionLocal()
    try:
        doc = db.query(Document).filter_by(id=document_id).with_for_update().first()
        if not doc or doc.processing_status not in ("queued", "uploaded"):
            return
        path, mime = Path(doc.storage_path), doc.mime_type
        doc.processing_status = "processing"
        doc.extraction_status = "processing"
        db.commit()

        result = OcrService.extract_text_from_file(path, mime)
        doc = db.get(Document, document_id)
        if not doc or doc.processing_status != "processing":
            return
        from app.services.comparison_service import ComparisonService
        if not result.get("success"):
            doc.processing_status = "failed"
            doc.extraction_status = "failed"
            doc.ocr_engine = result.get("ocr_engine")
            doc.extraction_error = "Extraction failed. Review the original and retry."
            ComparisonService.recalculate_case_comparisons(db, doc.case)
            return

        doc.extracted_text = result.get("full_text") or ""
        doc.page_count = result.get("page_count") or 1
        doc.ocr_engine = result.get("ocr_engine")
        doc.extraction_error = result.get("warning")

        extracted_items = extract_structured_conditions(result.get("pages") or [])

        # Replace prior unreviewed extractions cleanly while keeping history deterministic
        db.query(ExtractedCondition).filter(ExtractedCondition.document_id == doc.id).delete()
        for item in extracted_items:
            db.add(ExtractedCondition(document_id=doc.id, **item))

        record_detection(db, doc, result.get("pages") or [])
        doc.processing_status = "review_required"
        doc.extraction_status = "completed"
        VerificationCaseService.log_activity(
            db,
            case_id=doc.case_id,
            user_id=doc.user_id,
            action="document.extracted",
            description=f"Completed extraction for {doc.original_filename}; ready for worker review.",
        )
        db.flush()

        case = db.get(VerificationCase, doc.case_id)
        if case:
            ComparisonService.recalculate_case_comparisons(db, case)
    except Exception:
        db.rollback()
        doc = db.get(Document, document_id)
        if doc and doc.processing_status == "processing":
            doc.processing_status = "failed"
            doc.extraction_status = "failed"
            doc.extraction_error = "Document processing failed. Review the file and retry."
            db.commit()
            # A parser failure must also refresh any other usable source.
            from app.services.comparison_service import ComparisonService
            ComparisonService.recalculate_case_comparisons(db, doc.case)
    finally:
        db.close()
