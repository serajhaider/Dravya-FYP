import io
from pathlib import Path
import shutil
from typing import Any, Optional

from PIL import Image
from pypdf import PdfReader
import pytesseract

from app.core.config import get_settings


def _resolve_tesseract_cmd() -> Optional[str]:
    settings = get_settings()
    if settings.TESSERACT_CMD and Path(settings.TESSERACT_CMD).exists():
        return settings.TESSERACT_CMD
    found = shutil.which("tesseract")
    if found:
        return found
    default_win = Path(r"C:\Program Files\Tesseract-OCR\tesseract.exe")
    if default_win.exists():
        return str(default_win)
    return None


class OcrService:
    """Extracts text from digital PDFs and runs Tesseract OCR on images when available."""

    @staticmethod
    def extract_text_from_file(file_path: Path, mime_type: str) -> dict[str, Any]:
        if not file_path.exists():
            return {
                "success": False,
                "pages": [],
                "full_text": "",
                "page_count": 0,
                "ocr_engine": None,
                "error": "Stored document file was not found.",
            }

        tesseract_cmd = _resolve_tesseract_cmd()
        if tesseract_cmd:
            pytesseract.pytesseract.tesseract_cmd = tesseract_cmd

        if mime_type == "application/pdf":
            return OcrService._extract_pdf(file_path, tesseract_cmd)

        if mime_type.startswith("image/"):
            return OcrService._extract_image(file_path, tesseract_cmd)

        return {
            "success": False,
            "pages": [],
            "full_text": "",
            "page_count": 0,
            "ocr_engine": None,
            "error": f"Unsupported file type for extraction: {mime_type}",
        }

    @staticmethod
    def _extract_pdf(file_path: Path, tesseract_cmd: Optional[str]) -> dict[str, Any]:
        try:
            reader = PdfReader(str(file_path))
        except Exception as exc:
            return {
                "success": False,
                "pages": [],
                "full_text": "",
                "page_count": 0,
                "ocr_engine": "pypdf",
                "error": f"Could not read PDF file: {exc}",
            }

        pages_output: list[dict[str, Any]] = []
        used_ocr = False
        attempted = False

        for idx, page in enumerate(reader.pages, start=1):
            text = (page.extract_text() or "").strip()
            method = "pypdf"
            if not text and tesseract_cmd:
                attempted = True
                # Attempt OCR on embedded page images for scanned PDFs
                ocr_chunks = []
                try:
                    for image_file in page.images:
                        img = Image.open(io.BytesIO(image_file.data))
                        langs = "eng+nep" if "nep" in OcrService._available_langs(tesseract_cmd) else "eng"
                        chunk = pytesseract.image_to_string(img, lang=langs).strip()
                        if chunk:
                            ocr_chunks.append(chunk)
                except Exception:
                    pass
                if ocr_chunks:
                    text = "\n".join(ocr_chunks)
                    method = "tesseract"
                    used_ocr = True

            pages_output.append({"page": idx, "text": text, "method": method})

        full_text = "\n\n".join(p["text"] for p in pages_output if p["text"]).strip()
        # Broken font maps may produce control or replacement characters.
        # Retain the original text for review instead of guessing the missing glyph.
        damaged_text = any(
            ch == "\ufffd" or (ord(ch) < 32 and ch not in "\n\r\t")
            for ch in full_text
        )
        engine = "pypdf+tesseract" if used_ocr else "pypdf"

        if not full_text:
            hint = (
                "No selectable text was found in this PDF (it appears to be a scanned PDF)."
                if tesseract_cmd
                else "No selectable text was found in this scanned PDF, and Tesseract OCR is not installed on the server. You can preview the PDF and enter or confirm fields manually."
            )
            return {
                "success": True,
                "pages": pages_output,
                "full_text": "",
                "page_count": len(reader.pages),
                "ocr_engine": engine,
                "warning": hint,
            }

        return {
            "success": True,
            "pages": pages_output,
            "full_text": full_text,
            "page_count": len(reader.pages),
            "ocr_engine": engine,
            "warning": ("Some pages could not be read. Review the original." if any(not p["text"] for p in pages_output)
                        else "Some PDF characters could not be decoded. Check the original and correct any missing values." if damaged_text
                        else "Nepali OCR requires nep.traineddata." if attempted and "nep" not in OcrService._available_langs(tesseract_cmd) else None),
            "error": None,
        }

    @staticmethod
    def _extract_image(file_path: Path, tesseract_cmd: Optional[str]) -> dict[str, Any]:
        if not tesseract_cmd:
            return {
                "success": True,
                "pages": [{"page": 1, "text": ""}],
                "full_text": "",
                "page_count": 1,
                "ocr_engine": "tesseract_unavailable",
                "warning": "Image uploaded safely, but Tesseract OCR is not installed on this machine. Please preview the image and enter the employment conditions manually.",
            }
        try:
            img = Image.open(str(file_path))
            langs = "eng+nep" if "nep" in OcrService._available_langs(tesseract_cmd) else "eng"
            text = pytesseract.image_to_string(img, lang=langs).strip()
            return {
                "success": True,
                "pages": [{"page": 1, "text": text}],
                "full_text": text,
                "page_count": 1,
                "ocr_engine": f"tesseract ({langs})",
                "warning": ("No readable text. Review the original." if not text else
                            "Nepali OCR requires nep.traineddata." if langs == "eng" else None),
                "error": None,
            }
        except Exception as exc:
            return {
                "success": False,
                "pages": [],
                "full_text": "",
                "page_count": 1,
                "ocr_engine": "tesseract",
                "error": f"OCR processing failed: {exc}",
            }

    @staticmethod
    def _available_langs(tesseract_cmd: str) -> set[str]:
        try:
            pytesseract.pytesseract.tesseract_cmd = tesseract_cmd
            return set(pytesseract.get_languages(config=""))
        except Exception:
            return {"eng"}
