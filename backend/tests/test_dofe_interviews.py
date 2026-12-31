from unittest.mock import MagicMock

import pytest

from app.services.dofe_interview_collector import classify, event, collect
from app.services.dofe_interview_service import search_interviews
from app.services.ai_conversation_service import _dofe_intent, _merge_dofe_filters

LISTING = dict(lotNo="123456", companyName="Test &amp; Co", countryName="UAE",
               skillName="Mason", lotDetailID=12, deadLine="Today", deadLineDate="1/1/2030")
SOURCE = dict(lot_no="123456", company_name="Test & Co", country_name="UAE",
              skill_name="Mason", raw_json=LISTING)
PERMISSION = dict(LISTING, country="UAE", raName="Agency")
DATE = dict(interviewDate="1/25/2027 12:00:00 AM", interviewTime="1/1/1900 10:00:00 AM",
            interviewEndDate="1/25/2027 12:00:00 AM", interviewVenue="Office")
AD = dict(LISTING, raName="Agency", masterLotID=11, skillID=42, raID=7, interviewList=[DATE])


def check(ad=AD, refs=None):
    return classify(SOURCE, LISTING, {"success": True, "result": [ad]},
                    [PERMISSION] if refs is None else refs)


def test_real_format_and_duplicate_events():
    result, agency, proof, events = check(dict(AD, interviewList=[DATE, DATE]))
    assert result == "matched" and agency == "Agency" and len(events) == 1
    assert events[0]["starts_at"] == "2027-01-25T10:00:00+05:45"
    assert proof["interviewList"][0]["interviewTime"] == DATE["interviewTime"]
    assert event(dict(DATE, interviewTime=None))["starts_at"] is None
    assert check(dict(AD, interviewList=[], approvedDate="12/20/2026", deadline=31))[0] == "missing"


@pytest.mark.parametrize("field", ["lotNo", "countryName", "skillName", "companyName", "raName", "lotDetailID"])
def test_wrong_advertisement(field):
    assert check({**AD, field: "other"})[0] == "mismatch"


def test_ambiguous_permission_or_agency():
    assert check(refs=[PERMISSION, PERMISSION])[0] == "mismatch"
    assert check(refs=[dict(PERMISSION, raName="Other")])[0] == "mismatch"
    assert check(dict(AD, isCancelled=True))[0] == "closed"
    assert check(dict(AD, applicationStatus="closed"))[0] == "matched"
    assert check(refs=[])[0] == "mismatch"
    assert check(dict(AD, interviewList=[dict(DATE, isCancelled=True)]))[0] == "closed"


@pytest.mark.parametrize("bad", [
    {"interviewDate": "2/31/2027 12:00:00 AM"}, {"interviewDate": None},
    {"interviewEndDate": "1/24/2027 12:00:00 AM"}, {"interviewTime": "tomorrow"},
    {"interviewTime": "1/27/2027 10:00:00 AM"},
])
def test_invalid_source(bad):
    assert check(dict(AD, interviewList=[{**DATE, **bad}]))[0] == "conflict"


def test_category_survives_followups():
    first = _dofe_intent("Show upcoming interviews", None)
    assert first["category"] == "interviews"
    state = {"filters": {"quick_filter": "interviews"}}
    for msg in ["only Qatar", "view all results"]:
        category, filters = _merge_dofe_filters(_dofe_intent(msg, state), state)
        assert category == "interviews" and filters["country"] == "Qatar"
        state = {"filters": filters}
    assert _dofe_intent("आगामी अन्तर्वार्ता देखाउनुहोस्", None)["category"] == "interviews"
    assert _dofe_intent("Show valid lots", state)["category"] == "valid"


def test_missing_migration_is_unavailable_and_not_empty():
    from sqlalchemy.exc import SQLAlchemyError
    db = MagicMock()
    db.execute.side_effect = SQLAlchemyError()
    assert not search_interviews(db)["db_available"]


def test_bounded_batches_only():
    with pytest.raises(ValueError):
        collect(MagicMock(), None, "recent", 26)


@pytest.mark.parametrize("prompt,category", [
    ("Upcoming Interviews", "interviews"),
    ("Recently Added", "interviews_recent"),
    ("Show interviews added today", "interviews_added_today"),
    ("Interviews Today", "interviews_today"),
    ("Interviews Tomorrow", "interviews_tomorrow"),
    ("भोलिका अन्तर्वार्ता", "interviews_tomorrow"),
])
def test_interview_filters_and_followups(prompt, category):
    first = _dofe_intent(prompt, None)
    assert first["category"] == category
    state = {"filters": {"quick_filter": category}}
    for next_prompt in ("only Kuwait", "view all results"):
        selected, filters = _merge_dofe_filters(_dofe_intent(next_prompt, state), state)
        assert selected == category and filters["country"] == "Kuwait"
        state = {"filters": filters}


def test_runner_fails_closed_when_scheduler_still_enabled(monkeypatch):
    from fastapi.testclient import TestClient
    from app import interview_runner as runner

    key = "test-only-key-for-an-isolated-worker"
    monkeypatch.setenv("DOFE_RUNNER_KEY", key)
    monkeypatch.setattr(runner, "previous_scheduler_disabled", lambda: False)
    client = TestClient(runner.app)
    path = "/internal/dofe/interviews/batch"
    assert client.post(path).status_code == 403
    assert client.post(path, headers={"X-Dravya-Worker": key}).status_code == 409


def test_tied_ids_require_distinct_pay_and_fresh_identity():
    from app.services.dofe_interview_queue import resolve

    portal = MagicMock()
    row = dict(LISTING, salaryStr="1200", currency="AED")
    source = dict(SOURCE, raw_json=row, copies=2, same_pay=2)
    assert resolve(portal, source, [row], {})[0] == "ambiguous"
    source["same_pay"] = 1
    assert resolve(portal, source, [dict(row, salaryStr="2000")], {})[0] == "ambiguous"
    portal.get.assert_not_called()


def test_page_enrichment_is_role_specific_and_keeps_one_lot():
    from datetime import datetime
    from app.services.dofe_interview_collector import NPT

    at = datetime(2026, 12, 27, 12, tzinfo=NPT)
    raw = dict(DATE, publishedDate='12/19/2026 12:00:00 AM', publisherName='Original daily')
    base = dict(lot_no='123456', company_name='Test &amp; Co', country_name='UAE',
                agency='Agency', discovered_at=at, checked_at=at, salary_text='1000', currency='AED')
    rows = [dict(base, lot_detail_id=i, ad_id=i+10, skill_name=title, event=event(raw))
            for i, title in enumerate(['Driver', 'Cook'], 1)]
    rows.append(dict(rows[0], lot_no='888888'))
    checks = [dict(row, evidence={'masterLotID': 9, 'skillID': row['lot_detail_id'],
                   'interviewList': [dict(raw, interviewVenue='Unrelated', publishedDate='12/01/2026 12:00:00 AM'), raw]})
              for row in rows[:2]]
    ref = dict(base, employer_name='Test & Co', recruitment_agency='Agency', country='UAE',
               contract_period_years='2', accommodation='Provided', food_facility='')
    details = [dict(ref, skill_name='Driver'), dict(ref, skill_name='Cook', employer_name='Another')]
    db = MagicMock()
    db.execute.return_value.mappings.side_effect = [MagicMock(all=lambda: rows), checks, details]
    result = search_interviews(db, as_of=at, page_size=1)
    assert result['total'] == 2 and result['total_roles'] == 3
    assert len(result['items']) == 1
    driver, cook = result['items'][0]['jobs']
    assert driver['contract_period_years'] == '2' and driver['accommodation'] == 'Provided'
    assert 'contract_period_years' not in cook
    assert driver['master_lot_id'] == cook['master_lot_id'] == 9
    assert driver['ad_id'] != cook['ad_id']
    assert driver['interviews'][0]['publication_dates'] == ['2026-12-19']
    assert db.execute.call_args_list[1].args[1]['lots'] == ['123456']
