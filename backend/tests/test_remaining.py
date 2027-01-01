"""Regression cases using fictional text, with no network or production fixtures."""
from app.services.document_extraction_service import extract_structured_conditions


def test_scanned_nepali_labels_preserve_evidence_without_guessing_currency():
    text = "मासिक तलब १२०० दिराम\nकाम गर्ने समय दैनिक आठ घण्टा"
    fields = {r["field_name"]: r for r in extract_structured_conditions([dict(text=text, page=2)])}
    assert fields["salary"]["extracted_value"] == "१२०० दिराम"
    assert fields["salary"]["source_page"] == 2
    assert fields["working_hours"]["extracted_value"] == "दैनिक आठ घण्टा"
    assert fields["salary_frequency"]["normalized_value"] == "monthly"
    assert not fields["currency"]["extracted_value"]


def test_salary_label_cannot_use_unrelated_next_line():
    text = "तलब\nलट नम्बर ३४३७९३\nतलब उपलब्ध छैन"
    assert not next(r for r in extract_structured_conditions([dict(text=text)]) if r["field_name"]=="salary")["extracted_value"]


def test_production_validation_and_redaction():
    import secrets
    import pytest
    from app.core.config import Settings

    for env in ("production"," Prod "):
        for candidate in [" " * 45, "x" * 48, "CHANGE_THIS_"+secrets.token_hex(32),
                          "Dravya_dev_"+secrets.token_hex(32), "replace-me-"+secrets.token_hex(32)]:
            with pytest.raises(ValueError) as err:
                Settings(_env_file=None,APP_ENV=env, APP_DEBUG=False, SECRET_KEY=candidate)
            assert candidate not in str(err.value)
        with pytest.raises(ValueError):
            Settings(_env_file=None,APP_ENV=env, APP_DEBUG=True, SECRET_KEY=secrets.token_hex(48))


def test_provider_error_keeps_transport_details_private():
    from unittest.mock import patch
    from app.services.ai_provider import OpenAiCompatibleProvider
    provider = OpenAiCompatibleProvider("fictional","fixture","https://invalid.example")
    with patch("httpx.post",side_effect=OSError("private-test-marker")), \
         patch("httpx.Client.post",side_effect=OSError("private-test-marker")):
        answer = provider.generate("fictional", [])
    assert answer.error and "private-test-marker" not in answer.error
