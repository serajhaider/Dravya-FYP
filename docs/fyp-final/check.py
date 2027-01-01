"""Windows integration harness. Never import application startup before guards."""

from pathlib import Path
import sys, os, secrets, datetime, subprocess, json, contextlib
import re
import psycopg
from psycopg.types.json import Jsonb

root = Path(__file__).resolve().parents[2]
base = Path(os.environ["LOCALAPPDATA"]) / "DravyaFiveChecks"
if os.getenv("DRAVYA_RELEASE_CHECK") == "1":
    base = base / "release-check"
pg = Path("C:/Program Files/PostgreSQL/18/bin")
data = base / "pg"
pw = base / "local.secret"
port = 55496
dbname = "cards_only"


def tool(exe, *args, **kw):
    subprocess.run(
        [str(pg / (exe + ".exe")), *map(str, args)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        timeout=90,
        **kw,
    )


def connect(name=dbname):
    if name not in (dbname, "postgres") and not re.fullmatch("cards_restore_[a-f0-9]{10}", name):
        raise RuntimeError("Unapproved database")
    c = psycopg.connect(
        host="127.0.0.1",
        port=port,
        user="cards",
        password=pw.read_text(),
        dbname=name,
        connect_timeout=4,
        autocommit=True,
    )
    if (
        c.info.port != port
        or c.info.dbname != name
        or Path(c.execute("show data_directory").fetchone()[0]).resolve() != data.resolve()
    ):
        raise RuntimeError("Wrong cluster")
    return c


def configure():
    os.chdir(root / "backend")
    sys.path.insert(0, str(root / "backend"))
    from app.core.config import Settings

    Settings.model_config["env_file"] = None
    secret = pw.read_text()
    url = f"postgresql+psycopg://cards:{secret}@127.0.0.1:{port}/{dbname}"
    os.environ.update(
        DATABASE_URL=url,
        DOFE_READONLY_DATABASE_URL=url,
        APP_ENV="production" if sys.argv[1:2] == ["security"] else "test",
        APP_DEBUG="false",
        APP_DB_SCHEMA="dravya",
        STORAGE_DIR=str(base / "files"),
        SECRET_KEY=secrets.token_hex(48),
        SMTP_HOST="",
        SMTP_USER="",
        SMTP_PASSWORD="",
        GOOGLE_CLIENT_ID="",
        GEMINI_API_KEY="",
        OPENAI_API_KEY="",
        DOFE_INTERVIEW_DSN="",
        DOFE_RUNNER_KEY="",
        DOFE_INTERVIEW_TOKEN="",
        AI_RATE_LIMIT_PER_MINUTE="500",
        FRONTEND_URL="http://localhost:5187",
        CORS_ORIGINS="http://localhost:5187,http://127.0.0.1:5187",
    )
    from app.db.database import engine, dofe_engine, settings

    if Path(settings.STORAGE_DIR).resolve() != base.resolve() / "files":
        raise RuntimeError("Wrong storage")
    for e in [engine, dofe_engine]:
        if (e.url.host, e.url.port, e.url.database) != ("127.0.0.1", port, dbname):
            raise RuntimeError("Wrong engine")
        with e.connect() as con:
            if con.exec_driver_sql("SELECT current_database(), current_user").one() != (dbname,"cards"):
                raise RuntimeError("Unexpected database identity")
            if e is dofe_engine and con.exec_driver_sql("show transaction_read_only").scalar_one() != "on":
                raise RuntimeError("Expected a read-only DOFE transaction")
            if Path(con.exec_driver_sql("show data_directory").scalar_one()).resolve() != data.resolve():
                raise RuntimeError("Wrong server")


def seed(c):
    from alembic.config import Config
    from alembic import command

    command.upgrade(Config("alembic.ini"), "head")
    from app.db.database import SessionLocal
    from app.models.user import User
    from app.core.security import hash_password

    with SessionLocal() as db:
        for who in ("worker", "other"):
            db.add(
                User(
                    email=who + "@example.com",
                    full_name="Fictional " + who,
                    password_hash=hash_password(pw.read_text()[:16] + "A1!"),
                    email_verified_at=datetime.datetime.now(datetime.timezone.utc),
                )
            )
        db.commit()
    c.execute("""CREATE TABLE public.dofe_lots(lot_detail_id bigint,lot_no text,skill_name text,company_name text,country_name text,salary_text text,currency text,deadline_label text,deadline_date_text text,first_seen_at timestamptz,last_seen_at timestamptz,raw_json jsonb);
    CREATE TABLE public.dofe_reference_jobs(lot_no text,skill_name text,employer_name text,country text,recruitment_agency text,currency text,source_accessed_at timestamptz,salary_text text)""")
    for name in ["recovery/001_evidence.sql", "interviews/001_interviews.sql"]:
        c.execute((root / "docs/n8n" / name).read_text(encoding="utf-8-sig"))


@contextlib.contextmanager
def isolated():
    if (
        not __debug__
        or any(d.is_symlink() or d.is_junction() for d in (data, base, base.parent, base / "files"))
        or data.resolve() != base.resolve() / "pg"
    ):
        raise RuntimeError("Unsafe directory")
    fresh = not data.exists()
    if fresh:
        base.mkdir(exist_ok=True, parents=True)
        with pw.open("x") as file:
            file.write(secrets.token_hex(32))
        tool(
            "initdb",
            "-D",
            data,
            "-U",
            "cards",
            "-E",
            "UTF8",
            "--locale=C",
            "-A",
            "scram-sha-256",
            "--pwfile=" + str(pw),
        )
    if (data / "postmaster.pid").exists():
        raise RuntimeError("Tests already running")
    tool("pg_ctl", "-D", data, "-l", base / "postgres.log", "-o", f"-p {port} -h 127.0.0.1", "-w", "start")
    try:
        if fresh:
            with connect("postgres") as c:
                c.execute("CREATE DATABASE cards_only")
        with connect() as c:
            configure()
            if fresh:
                seed(c)
            yield c
    finally:
        tool("pg_ctl", "-D", data, "-m", "fast", "-w", "stop")


def client(who="worker"):
    from fastapi.testclient import TestClient
    from app.main import app

    session = TestClient(app)
    token = session.get("/api/v1/auth/csrf").json()["csrf_token"]
    session.headers["X-CSRF-Token"] = token
    assert (
        session.post(
            "/api/v1/auth/login",
            json={"email": who + "@example.com", "password": pw.read_text()[:16] + "A1!"},
        ).status_code
        == 200
    )
    session.headers["X-CSRF-Token"] = session.cookies["dravya_csrf"]

    def request(method, path, status=200, **kw):
        r = session.request(method, "/api/v1" + path, **kw)
        assert r.status_code == status, (method, path, status, r.status_code)
        return r.content if "pdf" in r.headers.get("content-type", "") else r.json()

    return request


def new(a, **kw):
    return "/cases/" + str(a("POST", "/cases", 201, json={"title": "Fictional verification", **kw})["id"])


def upload(a, path, kind, raw):
    return a(
        "POST",
        path + "/documents",
        201,
        data={"document_type": kind},
        files={"file": ("academic.pdf", raw, "application/pdf")},
    )


def sample(lot, pay=1200, role="Painter", company="Cedar Workshop", agency="Pine Services", housing=True):
    from fpdf import FPDF

    doc = FPDF()
    doc.add_page()
    doc.set_font("Helvetica", size=12)
    for line in [
        "Academic practice only - fictional employment terms",
        "DOFE Lot No: " + lot,
        "Job position: " + role,
        "Employer: " + company,
        "Destination country: UAE",
        "Recruitment agency: " + agency,
        f"Basic salary: AED {pay:,} per month",
        "Working hours: 8 hours daily",
        "Overtime: By agreement",
        "Recruitment fee: AED 0",
        "Food: Provided",
        "Insurance: Provided",
        "Contract duration: 2 years",
        "Accommodation: Provided" if housing else "",
        "The lot number and names are for practice only.",
    ]:
        doc.cell(0, 9, line, new_x="LMARGIN", new_y="NEXT")
    return bytes(doc.output())


def lotid():
    return str(100000 + secrets.randbelow(800000))


def observe(c, lot, role="Painter", company="Cedar Workshop", amount="1200", listing=None):
    raw = dict(
        lotNo=lot,
        lotDetailID=listing or secrets.randbelow(10**12) + 1,
        skillName=role,
        companyName=company,
        countryName="UAE",
        currency="AED",
        salaryStr=amount,
    )
    seen = c.execute(
        "INSERT INTO public.dofe_listing_observations(observed_at,execution_id,raw_json) VALUES(clock_timestamp(),%s,%s) RETURNING observed_at",
        (secrets.token_hex(10), Jsonb(raw)),
    ).fetchone()[0]
    return raw, seen


def enrich(c, obs, agency="Pine Services", ad=125, wrong=False):
    raw, seen = obs
    lot = raw["lotNo"]
    proof = dict(
        raw,
        masterLotID=int(lot) + 5,
        skillID=raw["lotDetailID"],
        raID=10,
        raName=agency,
        source=f"https://foreignjob.dofe.gov.np/Home/Detail/{ad}",
        permission=f"https://foreignjob.dofe.gov.np/Home/GetPrePermissionDetail?LotNo={lot}",
    )
    if wrong:
        proof["companyName"] = "Different employer"
    c.execute(
        """INSERT INTO public.dofe_interview_checks(checked_at,lot_no,listing_id,listing_seen_at,ad_id,outcome,agency,evidence,interviews)
        VALUES(clock_timestamp(),%s,%s,%s,%s,'missing',%s,%s,'[]')""",
        (lot, raw["lotDetailID"], seen, ad, agency, Jsonb(proof)),
    )


if __name__ == "__main__":
    with isolated() as c:
        from checks import run

        run(c, sys.argv[1] if len(sys.argv) > 1 else "all")
