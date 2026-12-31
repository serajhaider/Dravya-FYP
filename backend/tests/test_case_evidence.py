from datetime import datetime, timezone
from decimal import Decimal
from types import SimpleNamespace
from unittest.mock import MagicMock

import pytest
from sqlalchemy.exc import OperationalError

from app.services.amounts import amount_terms
from app.services.case_reference import historical_role, lookup_roles
from app.services.comparison_service import _evaluate_field
from app.services.payment_service import analyse_payments


def test_confirm_round_and_advertisement_together():
    raw = dict(lotNo="123", companyName="Sample", countryName="UAE",
               skillName="Driver", lotDetailID=2, currency="AED", salaryStr="0")
    proof = dict(raw, raName="Recruiter", masterLotID=42, skillID=9, raID=8,
                 source="https://foreignjob.dofe.gov.np/Home/Detail/55",
                 permission="https://foreignjob.dofe.gov.np/Home/GetPrePermissionDetail?LotNo=123")
    row = dict(raw_json=raw, evidence=proof, lot_no="123", lot_detail_id=2, company_name="Sample",
               country_name="UAE", skill_name="Driver", agency="Recruiter", ad_id=55, currency="AED",
               checked_at=datetime.now(timezone.utc), outcome="matched")
    role = historical_role(row)
    assert role["salary_text"] == "0" and role["historical"]
    for field in ("lotNo", "companyName", "countryName", "skillName", "raName", "source", "permission"):
        assert historical_role(dict(row, evidence=dict(proof, **{field: "wrong"}))) is None
    other = historical_role(dict(row, evidence=dict(proof, masterLotID=43)))
    assert other["job_key"] != role["job_key"]
    db = MagicMock()
    db.execute.return_value.mappings.return_value.all.return_value = [row, dict(row, raw_json=dict(raw, salaryStr="200"))]
    assert lookup_roles(db, "123") == {"jobs": [], "status": "conflict"}
    db.execute.side_effect = OperationalError("query", {}, None)
    assert lookup_roles(db, "123")["status"] == "unavailable"


@pytest.mark.parametrize("value", ["-100 AED", "AED 500-800", "AED 0 or USD 100", "1200", "AED 1,00", "AED 1.234"])
def test_no_guessing_amounts(value):
    assert amount_terms(value) is None


def test_pairwise_reference_differences_and_periods():
    result, details, finding = _evaluate_field("job_position", "Driver", "Driver", None, None, None, None, "Cleaner")
    assert result == "difference" and details["pairs"]["Offer / DOFE"] == "difference" and finding
    args = ("salary", "AED 1,200", "AED 1000", "AED", "AED", "monthly", "monthly")
    result, details, _ = _evaluate_field(*args, "1200", {"currency": "AED"})
    assert details["difference"] == 200 and details["pairs"]["Contract / DOFE"] == "needs_review"
    _, details, _ = _evaluate_field(*args, "1200", {"currency": "AED", "salary_frequency": "monthly"})
    assert details["pairs"]["Contract / DOFE"] == "difference"
    assert details["pairs"]["Offer / DOFE"] == "match"
    assert _evaluate_field("salary", "500", "400", None, None, None, None, None)[0] == "needs_review"


@pytest.mark.parametrize("category,paid,currency,status,extra", [
    ("recruitment_service_charge", "0", "AED", "within", "0.00"),
    ("recruitment_service_charge", "200", "AED", "clarify", "200.00"),
    ("insurance", "200", "AED", "unsupported", None),
    ("recruitment_service_charge", "200", "NPR", "review", None),
])
def test_payment_evidence(category, paid, currency, status, extra):
    term = SimpleNamespace(compared_field="recruitment_charges", is_outdated=False, offer_value="AED 0", contract_value="AED 0")
    case = SimpleNamespace(comparisons=[term], selected_reference_snapshot=None)
    payment = SimpleNamespace(category=category, amount=Decimal(paid), currency=currency, id=17, receipt_storage_path=None)
    risk, = analyse_payments(case, [payment])
    assert risk["status"] == status and risk["extra"] == extra
    assert "No receipt" in risk["evidence"] and risk["action"]
