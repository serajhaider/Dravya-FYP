from __main__ import *
from unittest.mock import patch as simulate


def scheduled(c, obs):
    """Separate, fictional advertisement and permission. Use the real classifier."""
    from app.services.dofe_interview_collector import NPT, save
    raw, seen = obs
    now = datetime.datetime.now(NPT)
    instant = (now + datetime.timedelta(days=1)).replace(hour=10,minute=0,second=0,microsecond=0)
    item = dict(interviewDate=instant.strftime("%m/%d/%Y 12:00:00 AM"),
                interviewTime="01/01/1900 10:00:00 AM", interviewVenue="Fictional Hall")
    proof = dict(raw, masterLotID=int(raw["lotNo"])+5, skillID=raw["lotDetailID"],
                 raID=10, raName="Pine Services", interviewList=[item])
    source = dict(lot_no=raw["lotNo"],company_name=raw["companyName"],country_name=raw["countryName"],
                  skill_name=raw["skillName"],raw_json=raw,lot_detail_id=raw["lotDetailID"],last_seen_at=seen)
    permission = dict(proof,country=raw["countryName"])
    result = save(c,source,raw,dict(success=True,result=[proof]),[permission],now)
    assert result == "matched", result
    return instant


def expiry_check(a, case, lot, start):
    from app.services.dofe_interview_service import search_interviews
    from app.services.case_reference import lookup_roles
    from app.db.database import get_dofe_db
    for key, expected in [("interviews",1),("interviews_recent",1),("interviews_added_today",1),
                          ("interviews_today",0),("interviews_tomorrow",1),
                          ("valid",0),("closing_today",0),("closing_tomorrow",0)]:
        result=a("GET",f"/references?quick_filter={key}&lot_no={lot}")
        assert result["total"]==expected,(key,result["total"])
    with contextlib.closing(get_dofe_db()) as sessions:
        db=next(sessions)
        before = start - datetime.timedelta(seconds=1)
        assert search_interviews(db,as_of=before,lot_no=lot,quick_filter="interviews_today")["total"]==1
        expired=search_interviews(db,as_of=start,lot_no=lot)
        assert expired["db_available"] and expired["total"]==0
        assert lookup_roles(db,lot)["jobs"][0]["skill_name"]=="Painter"
    thread = a("POST","/ai/conversations",201,json={"mode":"case","case_id":int(case.split('/')[-1])})
    def ask(question):
        msg=a("POST",f"/ai/conversations/{thread['id']}/messages",json={"content":question})["assistant_message"]
        assert msg["origin"]=="local"
        return msg["content"]
    assert "200 monthly lower" in ask("How much is the salary difference?")
    assert lot in ask("What does my DOFE reference show?")
    assert "unconfirmed" in ask("lot "+lot)
    assert a("GET",case+"/report/pdf").startswith(b"%PDF")
    print("25 PASS generated lot, real classifier, five filters, three deadline views, controlled expiry, historical lookup, local AI and PDF")


def security_checks():
    from fastapi.testclient import TestClient
    from app.main import app
    from app.db.database import settings
    assert settings.APP_ENV=="production" and not settings.APP_DEBUG
    with TestClient(app,base_url="https://testserver") as session:
        url="/api/v1/auth/"
        assert session.get(url+"me").status_code==401
        csrf=session.get(url+"csrf").json()["csrf_token"]
        result=session.post(url+"login",headers={"X-CSRF-Token":csrf},
            json={"email":"worker@example.com","password":pw.read_text()[:16]+"A1!"})
        assert result.status_code==200
        assert session.get(url+"me").status_code==200
        assert session.post(url+"logout",headers={"X-CSRF-Token":session.cookies['dravya_csrf']}).status_code==200
        assert session.get(url+"me").status_code==401
    print("Production settings on guarded test DB, startup, login and logout PASS")


def run(c, mode):
    if mode=="security":return security_checks()
    if mode == "trial":
        from worker_trial import trial
        return trial(c, sys.modules["__main__"])
    if mode == "nepali":
        return nepali_scan()
    if mode == "browser":
        return browser(c)
    if mode == "recovery":
        return recover(c)
    a = client()
    from app.db.database import get_dofe_db
    from sqlalchemy import text

    with contextlib.closing(get_dofe_db()) as sessions:
        d = next(sessions)
        for _ in range(2):
            assert d.scalar(text("show transaction_read_only")) == "on"
            d.rollback()
    lot = lotid()
    manual = new(a, dofe_lot_no=lot)
    get = lambda path, p: a("GET", path + "/" + p)
    info = lambda path: get(path, "lot-review")
    assert info(manual)["status"] == "unknown" and not info(manual)["linked"]
    obs = observe(c, lot)
    path = new(a)
    upload(a, path, "offer_letter", sample(lot))
    pending = info(path)
    assert pending["lot_no"] == lot and pending["unchecked"] and not pending["jobs"], pending["status"]
    assert len(pending["sources"][0]["hits"]) == 1
    second = new(a)
    upload(a, second, "contract", sample(lot, 1000, housing=False))
    assert info(second)["unchecked"]
    start = scheduled(c, obs)
    for p in (path, second):
        result = info(p)
        assert result["suggested"] and not result["linked"] and result["preview"]

    def link(case):
        job = info(case)["jobs"][0]
        return a("POST", case + "/reference", json={"lot_no": job["lot_no"], "job_key": job["job_key"]})

    link(path)
    upload(a, path, "contract", sample(lot, 1000, housing=False))
    cmp = lambda p: get(p, "comparison")
    fields = lambda p: {x["compared_field"]: x for x in cmp(p)["items"]}
    assert fields(path)["salary"]["calculation_details"]["difference"] == 200
    assert fields(path)["accommodation"]["outcome"] == "missing_from_contract"
    assert len(get(path, "findings")) == 2
    expiry_check(a, path, lot, start)
    old = info(path)["linked"]
    dup = observe(c, lot, listing=obs[0]["lotDetailID"])
    assert info(path)["linked"] == old and not info(path)["jobs"]
    a("POST",second+"/reference",409,json=dict(lot_no=lot,job_key=old["job_key"]))
    enrich(c, dup, wrong=True)
    assert info(second)["status"] == "conflict" and not info(second)["jobs"]
    with simulate("app.services.lot_detection.lookup_roles", side_effect=OSError):
        assert info(second)["status"] == "unavailable"
    print(
        "20 PASS draft, unverified listing, both uploads, new commit, confirmation, stale listing, reused ID mismatch, outage, read-only retry"
    )
    if mode == "20":
        return

    def patch(case, key, value, kind="contract"):
        doc = next(x for x in get(case, "extraction") if x["document_type"] == kind)
        field = next(x for x in doc["conditions"] if x["field_name"] == key)
        a(
            "PATCH",
            "/extraction-conditions/" + str(field["id"]),
            json={"user_reviewed_value": value, "review_status": "edited"},
        )

    assert fields(path)["recruitment_agency"]["outcome"] == "match"
    for agency, status in [
        ("PINE Services.", "match"),
        ("Pine Service", "needs_review"),
        ("Different Staffing", "difference"),
    ]:
        patch(path, "recruitment_agency", agency)
        assert fields(path)["recruitment_agency"]["outcome"] == status
    patch(path, "recruitment_agency", "Pine Services")
    from pypdf import PdfReader
    import io

    def pdf(case):
        return " ".join(
            " ".join(
                page.extract_text() for page in PdfReader(io.BytesIO(get(case, "report/pdf"))).pages
            ).split()
        )

    for val in ("", "unknown", "unreadable"):
        patch(path, "salary", val)
        a("POST", path + "/comparison/recalculate")
        row = fields(path)["salary"]
        assert row["contract_value"] == (val or None) and row["outcome"] == "needs_review"
        ev = row["calculation_details"]["evidence"]["contract_document"]
        assert ev["source_page"] == 1 and "1,000" in ev["extracted_value"]
        content = pdf(path)
        assert "Contract p.1 / edited | " + (val or "Unavailable") in content
        assert "Original extraction | AED 1,000" in content and "200 monthly lower" not in content
    patch(path, "salary", "AED 1000 monthly")
    assert "200 monthly lower" in pdf(path)
    print("21 PASS corrections, agency, page and export")
    if mode == "21":
        return
    other = client("other")
    for url in (path,path+"/report/pdf",path+"/documents"):
        other("GET",url,404)
    document = get(path,"documents")[0]
    other("GET",f"/documents/{document['id']}/download",404)
    a("POST",path+"/documents",400,data={"document_type":"contract"},
      files={"file":("invalid.pdf",b"This is not a PDF","application/pdf")})
    print("Ownership and bad document signature PASS")

    def pay(amount, category="recruitment_service_charge", currency="AED", token=None):
        return a(
            "POST",
            path + "/payments",
            201,
            json=dict(
                amount=amount,
                category=category,
                currency=currency,
                payment_date="2027-01-01",
                request_id=token or secrets.token_hex(10),
            ),
        )["id"]

    token = secrets.token_hex(12)
    mid = pay("35", "medical_examination", token=token)
    assert pay("35", "medical_examination", token=token) == mid
    uri = f"/payments/{mid}"
    for file in ("one", "two"):
        a("POST", uri + "/receipt", files={"file": (file + ".pdf", sample(lot), "application/pdf")})
    medical = get(path, "payments")["risks"][0]
    assert medical["status"] == "unsupported" and "receipt" not in medical["action"].lower()
    for method, kw in [
        ("PATCH", dict(json={"amount": "10"})),
        ("GET", {}),
        ("POST", dict(files={"file": ("x.pdf", sample(lot), "application/pdf")})),
    ]:
        other(method, uri if method == "PATCH" else uri + "/receipt", 404, **kw)
    other("GET", path + "/payments", 404)
    a("PATCH", uri, json=dict(amount="35.10"))
    pay("200")
    pay("10", currency="NPR")
    summary = get(path, "payments")
    assert float(summary["totals_by_currency"]["AED"]) == 235.1
    assert len(summary["history"]) == 3
    assert any(r["extra"] == "200.00" for r in summary["risks"])
    assert any(r["currency"] == "NPR" and r["extra"] == None for r in summary["risks"])
    assert get(path, "report")["payment_summary"]["risks"] == summary["risks"]
    assert "AED 235.10" in pdf(path)
    assert pay("35", "medical_examination") != mid
    print(
        "22 PASS receipt replacement, owner edits, history, totals, no double submission, currency separation"
    )
    if mode == "22":
        return

    def conversation(case):
        return "/ai/conversations/" + str(
            a("POST", "/ai/conversations", 201, json=dict(mode="case", case_id=int(case.split("/")[-1])))[
                "id"
            ]
        )

    conv = conversation(path)

    def ask(q, where=conv, lang="en"):
        msg = a("POST", where + "/messages", json=dict(content=q, language=lang))["assistant_message"]
        assert msg["origin"] == "local", q
        cites = msg["citations"]
        assert len({(x.get("type"), x.get("id"), x.get("page")) for x in cites}) == len(cites)
        return msg["content"]

    for key, value in [
        ("job_position", "Painter"),
        ("destination_country", "UAE"),
        ("working_hours", "8 hours daily"),
    ]:
        patch(path, key, value)
    for question, expected in [
        ("Which country?", "UAE"),
        ("Which job title?", "Painter"),
        ("What are my working hours?", "8 hours daily"),
        ("How much is the difference?", "200 monthly lower"),
        ("My payments?", "270.10"),
    ]:
        assert expected in ask(question), question
    multi = ask("Which country, job title and working hours?")
    assert all(x in multi for x in ("UAE", "Painter", "8 hours daily"))
    assert "UAE" in ask("कुन देश?", lang="ne")
    assert "accommodation" not in ask("Explain the salary difference").lower()
    other("GET", conv, 404)
    patch(second, "job_position", "Packaging assistant")
    assert "Packaging assistant" in ask("Which job title?", conversation(second))
    patch(path, "salary", "")
    assert "1,000" not in ask("My contract salary?") and "1000" not in ask("My contract salary?")
    patch(path, "salary", "AED 1000 monthly")
    from unittest.mock import MagicMock

    for exc in [TimeoutError(), ValueError()]:
        provider = MagicMock(name="test")
        provider.name = "fixture"
        provider.generate.side_effect = exc
        with simulate("app.services.ai_conversation_service.get_ai_provider", return_value=provider):
            assert (
                a("POST", conv + "/messages", json={"content": "Describe an unrelated custom topic"})[
                    "assistant_message"
                ]["status"]
                == "error"
            )
            assert "UAE" in ask("Which country?")
    one = conversation(second)
    assert "Packaging assistant" in ask("What is my job title?", one)
    assert "No offer" in ask("What about the offer?", one)
    assert "Packaging assistant" in ask("मेरो पद के हो?", one, "ne")
    assert "थपिएको छैन" in ask("अफरमा चाहिँ?", one, "ne")
    assert "1000" in ask("What is my salary?")
    assert "200" in ask("How much is the salary difference?")
    assert "काम" in ask("मेरो पद के हो?", lang="ne")
    assert "8 hours" in ask("कामको समय कति हो?", lang="ne")
    assert "200" in ask("मेरो तलब कति हो?", lang="ne")
    assert "200" in ask("फरक कति छ?", lang="ne")
    assert "does not establish" in ask("Is accommodation mentioned?")
    assert "लिखित पुष्टि" in ask("आवास छ?", lang="ne")
    charge = ask("What recruitment charges did I pay?")
    assert "AED 200.00" in charge and "NPR 10.00" in charge
    assert "भर्ना सेवा शुल्क" in ask("कति शुल्क तिरेँ?", lang="ne")
    # A previous payment question must not override an explicit salary question.
    assert "270.10" not in ask("How much is the salary difference?")
    reference = ask("What does my DOFE reference show?")
    assert all(x in reference for x in (lot, "Cedar Workshop", "Painter", "Pine Services"))
    assert "पुष्टि छैन" in ask("मेरो DOFE लट के हो?", lang="ne")
    patch(path, "recruitment_agency", "Other Staffing")
    assert "Other Staffing" in ask("Which agency?")
    patch(path, "recruitment_agency", "Pine Services")
    from app.services.ai_provider import AiCompletionResult
    from app.services.ai_conversation_service import _generate_checked
    provider = MagicMock()
    provider.name = "fixture"
    for invalid in [None, {}, AiCompletionResult(True, " ", "fixture"), AiCompletionResult(True, 17, "fixture")]:
        provider.generate.return_value = invalid
        assert _generate_checked(provider, "fictional", []).error
    provider.generate.return_value = AiCompletionResult(True, "Wrong country", "fixture")
    with simulate("app.services.ai_conversation_service.get_ai_provider", return_value=provider):
        provider.reset_mock()
        assert "UAE" in ask("Which country?")
        provider.generate.assert_not_called()
    print("24 extra PASS English and Nepali, single letter follow-ups, payments, linked role, malformed and wrong provider responses")
    print("24 PASS local fields, follow-up, multi-part, Nepali, case/user separation, provider failures")
    if mode == "24":
        return

    company = "OBAID AL QUBAISI TRANSPORTING & GENERAL CONTRACTING EST."
    agency = "DESTINY H.R. GROUP PVT. LTD."
    roles = [
        "Painter",
        "Brick Layer",
        "Building Demolish Labor",
        "DEMOLITION OF BUILDING LABOUR",
        "House Builder",
    ]
    salaries = dict(zip(roles, ["1200"] * 3 + ["1000"] * 2))
    for role, pay in salaries.items():
        enrich(c, observe(c, "343793", role, company, pay), agency)
    offer = sample("343793", 1200, "Painter", company, agency)
    contract = sample("343793", 1000, "Painter", company, agency, False)
    for kind, raw in [("contract", contract), ("offer_letter", offer)]:
        single = new(a)
        upload(a, single, kind, raw)
        match = info(single)
        assert {j["skill_name"]: j["salary_text"] for j in match["jobs"]} == salaries
        assert match["suggested"] == next(j["job_key"] for j in match["jobs"] if j["skill_name"] == "Painter")
        assert not match["linked"] and len(match["sources"][0]["hits"]) == 1
        assert not any(x["outcome"].startswith("missing_from") for x in cmp(single)["items"])
    a("POST", single + "/reference", json={"lot_no": "343793", "job_key": match["suggested"]})
    upload(a, single, "contract", contract)
    assert fields(single)["salary"]["calculation_details"]["difference"] == 200
    assert fields(single)["accommodation"]["outcome"] == "missing_from_contract"
    assert "200 monthly lower" in pdf(single)
    assert "200 monthly lower" in ask("How much is the difference?", conversation(single))
    observe(c, "351792")
    assert info(new(a, dofe_lot_no="351792"))["status"] == "incomplete"
    bad = new(a)
    enrich(c, observe(c, "319380"), wrong=True)
    upload(a, bad, "offer_letter", sample("319380"))
    assert info(bad)["status"] == "conflict" and not info(bad)["jobs"]
    upload(a, bad, "contract", contract)
    assert info(bad)["status"] == "conflict" and not info(bad)["lot_no"]
    stale = {"lot_no": "343793", "job_key": match["suggested"]}
    a("POST", bad + "/reference", 409, json=stale)
    assert not info(bad)["linked"]
    a("POST", single + "/reference", 409, json=stale)
    from fpdf import FPDF
    weak = new(a)
    weak_lot = lotid()
    enrich(c, observe(c, weak_lot))
    minimal = FPDF()
    minimal.add_page()
    minimal.set_font("Helvetica", size=14)
    minimal.multi_cell(0, 10, f"Fictional example only\nDOFE Lot No: {weak_lot}\nSalary: AED 1200 per month")
    upload(a, weak, "offer_letter", bytes(minimal.output()))
    assert len(info(weak)["jobs"]) == 1 and not info(weak).get("suggested")
    empty = new(a)
    upload(a, empty, "offer_letter", sample(""))
    assert info(empty)["status"] == "none"
    from PIL import Image, ImageDraw, ImageFont, ImageFilter

    sheet = Image.new("RGB", (1500, 600), "white")
    ImageDraw.Draw(sheet).multiline_text(
        (48, 40),
        "Academic practice only\nDOFE Lot No: 343793\nJob position: Painter\nSalary: AED 1200 per month",
        font=ImageFont.truetype("C:/Windows/Fonts/arial.ttf", 58),
        fill="black",
        spacing=23,
    )
    for blur in (1.25, 24):
        buf = io.BytesIO()
        sheet.filter(ImageFilter.GaussianBlur(blur)).save(buf, format="PNG")
        scanned = new(a)
        a(
            "POST",
            scanned + "/documents",
            201,
            data={"document_type": "offer_letter"},
            files={"file": ("practice.png", buf.getvalue(), "image/png")},
        )
        record = info(scanned)
        assert not record["linked"]
        if blur < 2:
            assert record["lot_no"] == "343793" and record["sources"][0]["hits"][0]["page"] == 1
        else:
            assert not record["lot_no"]
    # Fresh fictional employer and an OCR-like error, corrected without replacing page 1.
    fresh = new(a)
    number = lotid()
    employer = "Larch Valley Furnishings"
    original = "O" + number[1:]
    upload(a, fresh, "offer_letter", sample(original, 1675, "Upholsterer", employer))
    unclear = info(fresh)
    assert unclear["status"]=="uncertain" and not unclear["linked"]
    a("PATCH", "/extraction-conditions/"+str(unclear["sources"][0]["condition_id"]),
      json=dict(user_reviewed_value=number,review_status="edited"))
    assert info(fresh)["status"]=="unknown" and info(fresh)["sources"][0]["hits"][0]["original"] == original
    same = sample(number, 1675, "Upholsterer", employer)
    upload(a, fresh, "contract", same)
    assert fields(fresh)["salary"]["outcome"]=="match"
    assert fields(fresh)["accommodation"]["outcome"]=="match"
    assert not get(fresh,"findings")
    for title in ("Upholsterer", "Workshop assistant"):
        enrich(c,observe(c,number,title,employer,"1675"))
    jobs=info(fresh)
    assert len(jobs["jobs"])==2 and not jobs["linked"]
    assert jobs["suggested"]==next(j["job_key"] for j in jobs["jobs"] if j["skill_name"]=="Upholsterer")
    print("26 PASS unknown and corrected lot, two equivalent letters, same salary across roles")
    print(
        "25/26 PASS five independent roles, Painter both ways, conflict, incomplete, missing label, scanned and blurred PNG"
    )


def browser(c):
    import uvicorn, threading, time

    token = secrets.token_hex(12)
    lot = lotid()
    obs = None
    (base / "offer.pdf").write_bytes(sample(lot))
    (base / "contract.pdf").write_bytes(sample(lot, 1000, housing=False))
    (base / "run.json").write_text(json.dumps(dict(token=token, lot=lot)))
    server = uvicorn.Server(
        uvicorn.Config("app.main:app", host="127.0.0.1", port=8187, access_log=False, log_level="warning")
    )
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    try:
        for _ in range(150):
            if server.started:
                break
            time.sleep(0.1)
        if not server.started:
            raise RuntimeError("Normal port in use")
        env = {
            k: v
            for k, v in os.environ.items()
            if k not in ("SECRET_KEY", "DATABASE_URL", "DOFE_READONLY_DATABASE_URL", "VITE_API_BASE")
        }
        env["CARDS_TEST"] = token
        with subprocess.Popen(
            ["node", str(root / "docs/fyp-final/browser.mjs")], cwd=root / "frontend", env=env
        ) as child:
            ready = base / "ready"
            for _ in range(500):
                if child.poll() != None:
                    break
                insert = base / "insert"
                if obs is None and insert.exists() and insert.read_text() == token:
                    obs = observe(c,lot)
                if obs and ready.exists() and ready.read_text() == token:
                    scheduled(c, obs)
                    break
                time.sleep(0.2)
            assert child.wait(timeout=180) == 0
    finally:
        server.should_exit = True
        thread.join(6)


def recover(c):
    import hashlib, shutil, tempfile
    from psycopg import sql

    def counts(db):
        tables = db.execute(
            "SELECT schemaname,tablename FROM pg_tables WHERE schemaname IN ('public','dravya')"
        ).fetchall()
        return {
            (schema, name): db.execute(
                sql.SQL("SELECT count(*) FROM {}").format(sql.Identifier(schema, name))
            ).fetchone()[0]
            for schema, name in tables
        }

    def digest(d):
        return {
            p.relative_to(d): hashlib.sha256(p.read_bytes()).hexdigest() for p in d.rglob("*") if p.is_file()
        }

    before = counts(c)
    files = digest(base / "files")
    assert files and before[("public", "dofe_listing_observations")] > 0
    with c.transaction(force_rollback=True):
        observe(c, lotid())
        assert counts(c) != before
    assert counts(c) == before
    with tempfile.TemporaryDirectory(dir=base) as folder:
        stage = Path(folder)
        shutil.copytree(base / "files", stage / "copy")
        shutil.copytree(stage / "copy", stage / "restored")
        assert files == digest(stage / "restored")
        flags = ["-h", "127.0.0.1", "-p", port, "-U", "cards", "--no-owner"]
        env = dict(os.environ, PGPASSWORD=pw.read_text())
        tool("pg_dump", *flags, "-Fc", "-f", stage / "test.dump", dbname, env=env)
        # Create only a new restore database on this guarded disposable cluster.
        name = "cards_restore_" + secrets.token_hex(5)
        c.execute(sql.SQL("CREATE DATABASE {}").format(sql.Identifier(name)))
        try:
            tool("pg_restore", *flags, "--exit-on-error", "-d", name, stage / "test.dump", env=env)
            with connect(name) as restored:
                assert counts(restored) == before
        finally:
            c.execute(sql.SQL("DROP DATABASE {}").format(sql.Identifier(name)))
    assert counts(c) == before
    print("Disposable restore + transaction rollback PASS", len(before), "tables", len(files), "files")

def nepali_scan():
    """Upload image-only Devanagari and a separate selectable PDF to the test app."""
    a = client()
    from fpdf import FPDF
    label = "वैदेशिक रोजगारको अभ्यास पत्र\nलट नम्बर ३४३७९३\nमासिक तलब १२०० दिराम\nकाम गर्ने समय दैनिक आठ घण्टा"
    doc = FPDF()
    doc.add_font("ne", fname="C:/Windows/Fonts/Nirmala.ttc")
    doc.set_text_shaping(True)
    doc.add_page()
    doc.set_font("ne", size=22)
    doc.multi_cell(0,18,label)
    pdf, image = base / "text.pdf", base / "scan.png"
    doc.output(pdf)
    script = """const {chromium}=require('playwright');
    (async()=>{
      const b=await chromium.launch({channel:'chrome'});
      const p=await b.newPage({viewport:{width:1250,height:460}});
      await p.setContent('<meta charset=utf-8><pre style="font:60px/1.6 Nirmala UI;margin:15px">'+process.env.LABEL+'</pre>');
      await p.screenshot({path:process.env.DEST});
      await b.close();
    })()"""
    subprocess.run(["node","-e",script],env={**os.environ,"LABEL":label,"DEST":str(image)},
                   cwd=root/"frontend",check=True,timeout=40)
    scan = base / "scan.pdf"
    scanned = FPDF()
    scanned.add_page()
    scanned.image(str(image), x=5, y=10, w=200)
    scanned.output(scan)
    from pypdf import PdfReader
    assert not PdfReader(scan).pages[0].extract_text().strip()
    for file, mime in [(pdf,"application/pdf"),(image,"image/png"),(scan,"application/pdf")]:
        case = new(a)
        a("POST",case+"/documents",201,data={"document_type":"offer_letter"},
          files={"file":(file.name,file.read_bytes(),mime)})
        doc = a("GET",case+"/extraction")[0]
        assert a("GET",case+"/lot-review")["lot_no"]=="343793"
        if file == pdf:
            assert doc["ocr_engine"] == "pypdf"
            if any(ord(ch) < 32 and ch not in "\n\r\t" for ch in PdfReader(pdf).pages[0].extract_text()):
                assert "could not be decoded" in doc["extraction_error"]
        else:
            assert ("nep" in doc["ocr_engine"] if file == image else doc["ocr_engine"] == "pypdf+tesseract")
            fields = {x["field_name"]: x["extracted_value"] for x in doc["conditions"]}
            assert fields["salary"] == "१२०० दिराम" and fields["working_hours"] == "दैनिक आठ घण्टा"
        print("PASS", file.name,doc["ocr_engine"])
