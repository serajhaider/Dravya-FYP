"""Local-only application integration checks. Requires the dedicated demo cluster."""

import io
import mimetypes
import json
from pathlib import Path
from unittest.mock import patch

from PIL import Image
from pypdf import PdfReader

demo = Path(__file__).resolve().parent


def run(base, secret):
    from fastapi.testclient import TestClient
    from app.main import app
    from app.db.database import engine, dofe_engine, SessionLocal
    from app.services.document_extraction_service import run_document_processing_job
    from app.services.lot_detection import detect
    from app.models.case import CaseActivity
    from app.models.comparison import Comparison
    from sqlalchemy import text

    for db in (engine, dofe_engine):
        if db.url.host != "127.0.0.1" or db.url.port != 55493 or db.url.database != "single_review":
            raise RuntimeError("This demo only runs on the disposable review database")
        with db.connect() as con:
            if Path(con.scalar(text("show data_directory"))).resolve() != (base / "pg").resolve():
                raise RuntimeError("Wrong cluster")

    def client(who):
        s = TestClient(app, raise_server_exceptions=True)
        token = s.get("/api/v1/auth/csrf").json()["csrf_token"]
        s.headers["X-CSRF-Token"] = token
        if who:
            r = s.post(
                "/api/v1/auth/login", json=dict(email=who + "@example.com", password=secret[:16] + "A1!")
            )
            assert r.status_code == 200
            s.headers["X-CSRF-Token"] = s.cookies["dravya_csrf"]

        def req(method, path, **kw):
            return s.request(method, "/api/v1" + path, **kw)

        return req

    a = client("owner")

    def new(title):
        r = a("POST", "/cases", json={"title": title})
        assert r.status_code == 201, r.status_code
        return "/cases/" + str(r.json()["id"])

    def upload(case, kind, fn):

        r = a(
            "POST",
            case + "/documents",
            data={"document_type": kind},
            files={"file": (fn.name, fn.read_bytes(), mimetypes.guess_type(fn.name)[0])},
        )
        assert r.status_code == 201, r.status_code
        return r.json()["id"]

    def get(case, part):
        res = a("GET", case + "/" + part)
        assert res.status_code == 200, (part, res.status_code)
        return res.json()

    results = {}
    cases = {}

    def passed(key, result):
        results[key] = result
        print(key, result, flush=True)

    def create(name, n, kind):
        path = new("Demo " + name)
        cases[name] = path
        if n:
            upload(path, kind, next(demo.glob(f"{n:02d}_*")))
        return path

    def lot(case):
        return get(case, "lot-review")

    def comparison(case):
        return get(case, "comparison")

    def item(case, name):
        return next(x for x in comparison(case)["items"] if x["compared_field"] == name)

    def link(case, number):
        job = get(case, "reference/" + number)["jobs"][0]
        info = lot(case)
        if info["lot_no"] != number:
            # Two salary scenarios use a different fictional lot from the practice offer.
            assert info["lot_no"] == "987001" and number in ("987003", "987004")
            rejected = a("POST", case + "/reference", json={"lot_no": number, "job_key": job["job_key"]})
            assert rejected.status_code == 409 and not lot(case)["linked"]
            patch_field(info["sources"][0]["condition_id"], number)
            assert lot(case)["lot_no"] == number
        r = a("POST", case + "/reference", json={"lot_no": number, "job_key": job["job_key"]})
        assert r.status_code == 200, r.status_code

    def patch_field(cid, value):
        r = a(
            "PATCH",
            f"/extraction-conditions/{cid}",
            json={"user_reviewed_value": value, "review_status": "edited"},
        )
        assert r.status_code == 200, r.status_code

    def report(case, name):
        r = a("GET", case + "/report/pdf")
        assert r.status_code == 200 and r.content.startswith(b"%PDF")
        pdf = PdfReader(io.BytesIO(r.content))
        (demo / (name + ".pdf")).write_bytes(r.content)
        return " ".join(" ".join(p.extract_text() for p in pdf.pages).split())

    offer, contract = "offer_letter", "contract"
    for n, kind in [(1, offer), (2, contract), (3, offer), (4, contract), (9, offer)]:
        case = create(str(n), n, kind)
        ext = get(case, "extraction")[0]
        info = lot(case)
        assert info["lot_no"] == "987001" and info["status"] == "ok" and len(info["preview"]) == 14, (
            n,
            info["status"],
        )
        assert info["linked"] is None
        if n in (3, 4):
            assert "tesseract" in ext["ocr_engine"]
        if n == 9:
            assert info["sources"][0]["hits"][0]["original"] == "९८७००१"
        passed("T%02d" % min(n, 5), ext["ocr_engine"] + " · labelled 987001")
    off, con = cases["1"], cases["2"]
    no = create("No label", 5, offer)
    assert lot(no)["status"] == "none"
    passed("T06", "employee ID and phone excluded")
    assert detect([{"text": "Lot No: 987O01"}], "test")[0]["normalized"] is None
    passed("T07", "uncertain OCR not corrected")
    unknown = create("Unknown", 6, contract)
    assert lot(unknown)["status"] == "unknown"
    passed("T08", "unknown stored number")
    for key, second, expected in [("T09", "987002", "multiple"), ("T10", "987001", "ok")]:
        from fpdf import FPDF

        doc = FPDF()
        for number in ("987001", second):
            doc.add_page()
            doc.set_font("Helvetica", size=13)
            doc.cell(0, 10, "Lot No: " + number)
        fn = base / (key + ".pdf")
        doc.output(fn)
        case = create(key, None, offer)
        upload(case, offer, fn)
        info = lot(case)
        assert info["status"] == expected and [x["page"] for x in info["sources"][0]["hits"]] == [1, 2]
        passed(key, expected)
    multi = create("Multiple roles", 7, offer)
    assert len(lot(multi)["jobs"]) == 3 and lot(multi)["jobs"][0]["skill_name"] == "Workshop Helper"
    passed("T11", "ranked 3 roles without linking")
    both = create("Conflicting lots", 1, offer)
    link(both, "987001")
    upload(both, contract, demo / "06_Contract_Unknown_Lot.pdf")
    assert lot(both)["status"] == "conflict"
    passed("T12", "offer and contract conflict")
    assert lot(both)["linked"]["lot_no"] == "987001"
    replacement_role = get(both, "reference/987002")["jobs"][0]
    assert (
        a(
            "POST",
            both + "/reference",
            json={"lot_no": "987002", "job_key": replacement_role["job_key"], "previous_job_key": None},
        ).status_code
        == 409
    )
    assert lot(both)["linked"]["lot_no"] == "987001"
    passed("T13", "saved snapshot retained, stale confirmation rejected")
    for case, key, name in [(off, "T14", "offer-only"), (con, "T15", "contract-only")]:
        assert not get(case, "findings") and comparison(case)["counts"]["total"] == 0
        content = report(case, name)
        assert (
            "Comparison pending" in content and ("Contract p." if case == off else "Offer p.") not in content
        )
        passed(key, "pending, no findings")
    for key, case, name in [("T16", cases["3"], "offer-linked"), ("T17", cases["4"], "contract-linked")]:
        link(case, "987001")
        assert (
            item(case, "salary")["outcome"] == "match"
            and item(case, "working_hours")["outcome"] == "reference_unavailable"
        )
        assert get(case, "findings") == []
        assert "DOFE  |  1200".replace("  ", " ") in report(case, name)
        passed(key, "salary matches, no missing-document findings")
    for key, kind, n, num in [("T18", offer, 1, "987004"), ("T19", contract, 8, "987001")]:
        case = create(key, n, kind)
        link(case, num)
        term = item(case, "salary")
        assert term["outcome"] == "difference" and term["calculation_details"]["difference"] == 200
        assert len(get(case, "findings")) == 1
        passed(key, term["calculation_details"]["reason"])
    pair = create("Two documents", 1, offer)
    upload(pair, contract, demo / "08_Contract_Salary_Difference.pdf")
    counts = comparison(pair)["counts"]
    assert [counts[k] for k in ("total", "matches", "differences", "missing")] == [14, 12, 1, 1], counts
    assert item(pair, "salary")["calculation_details"]["difference"] == 200
    passed("T20", "14 terms including agency, 12 matches, one difference, one omission")
    passed("T40", "AED 200 monthly reduction")
    assert "200 monthly lower" in report(pair, "two-documents")
    link(pair, "987001")
    assert len(item(pair, "salary")["calculation_details"]["pairs"]) == 3
    assert "DOFE lot 987001" in report(pair, "three-sources")
    passed("T21", "three independent pairs")
    empty = create("Empty", None, offer)
    assert comparison(empty)["items"] == [] and not get(empty, "findings")
    passed("T22", "no rows")
    other = create("Supporting", 1, "other")
    assert not comparison(other)["items"] and not get(other, "findings") and not lot(other)["sources"]
    passed("T23", "other stored, no rows")
    review = create("Unknown period", 1, offer)
    link(review, "987003")
    assert (
        item(review, "salary")["outcome"] == "needs_review"
        and "difference" not in item(review, "salary")["calculation_details"]
    )
    passed("T24", "BD 150 unknown period needs review")
    cid = next(x["id"] for x in get(pair, "extraction")[0]["conditions"] if x["field_name"] == "salary")
    patch_field(cid, "USD 1000 per month")
    assert item(pair, "salary")["outcome"] == "needs_review"
    passed("T25", "USD and AED not subtracted")
    assert lot(off)["jobs"][0]["historical"]
    passed("T26", "2023 snapshot")
    assert get(off, "reference/987005")["status"] == "incomplete" and not get(off, "reference/987005")["jobs"]
    passed("T27", "listing only, no selectable role")
    from sqlalchemy.exc import OperationalError

    with patch("app.services.lot_detection.lookup_roles", side_effect=OperationalError("offline", {}, None)):
        outage = create("Service unavailable", 1, offer)
        assert (
            lot(outage)["status"] == "unavailable"
            and get(outage, "extraction")[0]["processing_status"] == "review_required"
        )
    assert a("POST", outage + "/lot-review").json()["status"] == "ok"
    passed("T28", "simulated reference outage and successful retry")
    salary_finding = next(x for x in get(pair, "findings") if x["evidence_json"]["field_name"] == "salary")
    assert (
        a(
            "PATCH",
            pair + "/findings/" + str(salary_finding["id"]),
            json={"review_status": "reviewed", "user_notes": "Check with agency"},
        ).status_code
        == 200
    )
    patch_field(cid, "AED 1100 per month")
    updated = next(x for x in get(pair, "findings") if x["finding_type"] == "salary_difference")
    assert updated["review_status"] == "pending" and updated["user_notes"] == "Check with agency"
    passed("review notes", "edited discrepancy retained note and reopened review")
    assert item(pair, "salary")["calculation_details"]["difference"] == 100
    patch_field(cid, "")
    assert item(pair, "salary")["contract_value"] is None
    patch_field(cid, "AED 1000 per month")
    passed("T29", "edited, cleared and restored salary")
    lid = lot(unknown)["sources"][0]["condition_id"]
    patch_field(lid, "987001")
    assert lot(unknown)["status"] == "ok" and lot(unknown)["sources"][0]["hits"][0]["original"] == "987099"
    passed("T30", "corrected unknown lot, original retained")
    change = create("Replacement", 1, offer)
    before = get(change, "documents")[0]["id"]
    replacement = upload(change, offer, demo / "07_Offer_Multiple_Roles.pdf")
    run_document_processing_job(before)
    assert lot(change)["lot_no"] == "987002"
    passed("T31", "older completion could not replace newest offer")
    added = upload(change, contract, demo / "02_Contract_With_Lot.pdf")
    assert a("DELETE", f"/documents/{added}").status_code == 200
    assert not get(change, "findings") and comparison(change)["mode"] == "offer_only"
    passed("T32", "one remaining document")
    link(change, "987002")
    assert a("DELETE", change + "/reference").status_code == 200
    assert not get(change, "findings") and not comparison(change)["dofe_reference"]
    passed("T33", "unlinked, no stale findings")
    for actor, status in [(client("second"), 404), (client(None), 401)]:
        for part in [
            "",
            "/documents",
            "/extraction",
            "/lot-review",
            "/reference/987001",
            "/comparison",
            "/findings",
            "/report",
            "/report/pdf",
        ]:
            assert actor("GET", off + part).status_code == status
        for method, path, kw in [
            ("POST", off + "/lot-review", {}),
            ("POST", off + "/reference", dict(json={"lot_no": "987001", "job_key": "invalid"})),
            ("PATCH", f"/extraction-conditions/{lid}", dict(json={"user_reviewed_value": "987002"})),
            ("GET", f"/documents/{before}/download", {}),
        ]:
            assert actor(method, path, **kw).status_code == status
    passed("T34", "13 protected requests each, 404 and 401")
    assert "200 monthly higher" in report(cases["T19"], "salary-difference")
    passed("T35", "six report modes and salary discrepancy")
    responses = {}
    for path, question, expected in [
        (cases["3"], "Does my offer letter match DOFE?", "Offer / DOFE"),
        (cases["T19"], "Is my contract salary different from DOFE?", "200 monthly higher"),
        (off, "I only uploaded an offer letter. What can I verify?", "other document"),
        (pair, "Which DOFE job role was selected?", "Warehouse Helper"),
        (review, "Why is my salary marked as needs review?", "period"),
        (pair, "What information is missing from the government record?", "Unavailable in DOFE"),
    ]:
        conversation = a(
            "POST", "/ai/conversations", json=dict(mode="case", case_id=int(path.split("/")[-1]))
        ).json()
        msg = a(
            "POST",
            f"/ai/conversations/{conversation['id']}/messages",
            json=dict(content=question, language="en"),
        ).json()["assistant_message"]
        assert expected in msg["content"], (question, msg["content"][:150])
        responses[question] = msg["content"]
    passed("T36", "six authorised questions, provider disabled")
    run_document_processing_job(replacement)
    for _ in range(2):
        a("POST", pair + "/comparison/recalculate")
    assert len(get(pair, "findings")) == 2
    with SessionLocal() as db:
        assert (
            db.query(CaseActivity)
            .filter_by(case_id=int(off.split("/")[-1]), action="case.lot_search")
            .count()
            == 1
        )
    passed("T39", "no duplicate findings or GET-triggered searches")
    for ext in ("jpg", "webp", "pdf"):
        fn = base / ("scan." + ext)
        Image.open(demo / "03_Offer_With_Lot.png").convert("RGB").save(fn)
        scan = create("Scan " + ext, None, offer)
        upload(scan, offer, fn)
        assert lot(scan)["lot_no"] == "987001"
        passed("scan " + ext, get(scan, "extraction")[0]["ocr_engine"])
    with patch(
        "app.services.document_extraction_service.OcrService.extract_text_from_file",
        return_value={"success": False},
    ):
        broken = create("Failed OCR", 1, offer)
    assert comparison(broken)["mode"] == "review" and not get(broken, "findings")
    passed("failed OCR", "simulated unreadable file, no false omissions")
    with patch(
        "app.services.document_extraction_service.extract_structured_conditions", side_effect=ValueError
    ):
        broken = create("Failed extraction", 1, offer)
    assert comparison(broken)["mode"] == "review" and not get(broken, "findings")
    passed("failed extraction", "simulated parser error")
    with SessionLocal() as db:
        row = db.query(Comparison).filter_by(case_id=int(off.split("/")[-1])).first()
        row.calculation_details = {}
        db.commit()
    assert comparison(off)["requires_recalculation"]
    assert a("POST", off + "/comparison/recalculate").status_code == 200
    assert not comparison(off)["requires_recalculation"] and not get(off, "findings")
    passed("legacy", "case-specific recalculation")
    (base / "cases.json").write_text(json.dumps(cases))
    (demo / "integration.json").write_text(
        json.dumps(dict(results=results, questions=responses), indent=2), encoding="utf8"
    )
