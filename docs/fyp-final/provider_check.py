"""Optional single fictional Gemini check. No app, DB, dotenv, uploads or real user context."""
import os
import sys
from pathlib import Path

if __name__ == "__main__":
    sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "backend"))
    from app.services.ai_provider import GeminiAiProvider
    key = os.getenv("DRAVYA_TEST_GEMINI_KEY", "")
    model = os.getenv("DRAVYA_TEST_GEMINI_MODEL", "")
    if not key or not model or os.getenv("DRAVYA_AUTHORIZED_NO_COST") != "yes":
        sys.exit("BLOCKED. Separate approved no-cost test key and model required.")
    provider = GeminiAiProvider(key, model)
    result = provider.generate("Return the numerical monthly decrease only.", [
        {"role":"user","content":"Fictional case. Offer AED 1200 monthly. Contract AED 1000 monthly."}
    ])
    if result.error or result.content.strip() != "200":
        sys.exit("Provider unavailable or failed fictional answer check.")
    print("Gemini responded with the expected fictional result.")
