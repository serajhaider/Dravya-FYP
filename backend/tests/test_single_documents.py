import pytest

from app.services.comparison_service import _evaluate_field, equivalent
from app.services.lot_detection import detect


@pytest.mark.parametrize(
    "label",
    [
        "DOFE Lot No:",
        "DOFE Lot Number:",
        "Lot No.",
        "LOT NO:",
        "Lot Number",
        "Lot #",
        "Lot ID:",
        "DoFE LOT:",
        "लट नम्बर:",
        "लट नं:",
        "लट नं.",
    ],
)
def test_explicit_labels(label):
    result = detect([{"page": 4, "text": label + "\n३५१७९२"}], "pypdf")
    assert len(result) == 1
    assert result[0]["normalized"] == "351792"
    assert result[0]["original"] == "३५१७९२"
    assert result[0]["page"] == 4
    assert label in result[0]["excerpt"]


def test_identifiers_without_a_lot_label_are_ignored():
    names = [
        "Passport",
        "Citizenship",
        "Tel",
        "Salary",
        "Employee ID",
        "Advertisement ID",
        "Invoice",
        "Recruitment licence",
        "Document reference",
        "lot_detail_id",
        "Plot No",
        "Date",
    ]
    assert not detect([{"text": "\n".join(name + ": 123456" for name in names)}], "tesseract")


@pytest.mark.parametrize("number", ["987O01", "12345", "1234567", "123456 1234", "202701-01", "123456/11"])
def test_unreliable_tokens(number):
    hit = detect([{"text": "Lot No. " + number}], "tesseract")[0]
    assert hit["normalized"] is None and hit["reliability"] == "uncertain"


def test_equivalent_terms():
    assert equivalent("working_hours", "8 hours daily", "8 hours per day")
    assert equivalent("contract_duration", "2 years", "24 months")
    assert equivalent("destination_country", "UAE", "United Arab Emirates")
    assert not equivalent("working_hours", "8 hours weekly", "8 hours per day")


def salary(a, b, **kwargs):
    return _evaluate_field(
        "salary", a, b, "AED", "AED", None, None, None, sources=["Offer", "Contract"], **kwargs
    )


def test_money_and_units():
    assert salary("1,200 per month", "1200 monthly")[0] == "match"
    assert salary("0 per month", "0.01 per month")[1]["amounts"]["Offer / Contract"]["difference"] == "0.01"
    for other in ["1200", "1200 hourly", "USD 1200 monthly"]:
        outcome, details, _ = salary("1200 monthly", other)
        assert outcome == "needs_review" and "amounts" not in details
    assert (
        salary("1200 monthly", "1200 monthly", kinds={"Offer": "total", "Contract": "basic"})[0]
        == "needs_review"
    )


def test_unreliable_ocr_is_not_a_missing_clause():
    outcome, details, _ = salary("1200 monthly", None, uncertain={"Contract"})
    assert outcome == "needs_review" and "not found" not in details["reason"]


def test_agreeing_documents_do_not_mask_reference_disagreement():
    outcome, details, _ = _evaluate_field(
        "salary",
        "1200",
        "1200",
        "AED",
        "AED",
        "monthly",
        "monthly",
        "1000",
        {"currency": "AED", "salary_frequency": "monthly"},
        sources=["Offer", "Contract"],
    )
    assert outcome == "difference"
    assert details["pairs"] == {
        "Offer / Contract": "match",
        "Offer / DOFE": "difference",
        "Contract / DOFE": "difference",
    }


def test_unavailable_reference_does_not_cancel_document_comparison():
    outcome, details, finding = _evaluate_field(
        "food",
        "Provided",
        "Provided",
        None,
        None,
        None,
        None,
        None,
        {"lot_no": "123456"},
        sources=["Offer", "Contract"],
    )
    assert outcome == "match" and finding is None
    assert details["pairs"]["Contract / DOFE"] == "unavailable"
