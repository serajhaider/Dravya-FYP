"""Windows-only review harness. No production environment or external services."""

from pathlib import Path
import datetime
import getpass
import os
import sys
import subprocess
import secrets
import psycopg

demo = Path(__file__).resolve().parent
backend = demo.parents[2] / "backend"
base = Path(os.environ["LOCALAPPDATA"]) / "DravyaReview/20270101-single"
data = base / "pg"
pw = base / "review.secret"
pg = Path("C:/Program Files/PostgreSQL/18/bin")
port = 55493


def postgres(exe, *args):
    subprocess.run(
        [str(pg / (exe + ".exe")), *map(str, args)],
        check=True,
        stdout=subprocess.DEVNULL,
        stderr=subprocess.DEVNULL,
        timeout=65,
    )


def connect(name="single_review"):
    conn = psycopg.connect(
        host="127.0.0.1",
        port=port,
        user="review",
        password=pw.read_text(),
        dbname=name,
        autocommit=True,
        connect_timeout=4,
    )
    if (
        conn.info.dbname != name
        or conn.info.port != port
        or Path(conn.execute("show data_directory").fetchone()[0]).resolve() != data.resolve()
    ):
        conn.close()
        raise RuntimeError("Wrong cluster")
    return conn


def configure():
    os.chdir(backend)
    sys.path.insert(0, str(backend))
    from app.core.config import Settings

    Settings.model_config["env_file"] = None
    secret = pw.read_text()
    url = f"postgresql+psycopg://review:{secret}@127.0.0.1:{port}/single_review"
    os.environ.update(
        DATABASE_URL=url,
        DOFE_READONLY_DATABASE_URL=url,
        APP_ENV="test",
        APP_DEBUG="false",
        SECRET_KEY=secret,
        STORAGE_DIR=str(base / "uploads"),
        SMTP_HOST="",
        SMTP_USER="",
        SMTP_PASSWORD="",
        GEMINI_API_KEY="",
        OPENAI_API_KEY="",
        GOOGLE_CLIENT_ID="",
        DOFE_INTERVIEW_DSN="",
        DOFE_INTERVIEW_TOKEN="",
        DOFE_RUNNER_KEY="",
        AI_RATE_LIMIT_PER_MINUTE="400",
        FRONTEND_URL="http://127.0.0.1:5194",
        CORS_ORIGINS="http://127.0.0.1:5194",
    )
    return secret


def seed(secret):
    with connect("postgres") as c:
        c.execute("create database single_review")
    with connect() as c:
        from alembic.config import Config
        from alembic import command
        from fixtures import install

        command.upgrade(Config("alembic.ini"), "head")
        install(c)
    from app.db.database import SessionLocal
    from app.models.user import User
    from app.core.security import hash_password

    with SessionLocal() as db:
        for who in ("owner", "second"):
            db.add(
                User(
                    email=who + "@example.com",
                    full_name="Test " + who,
                    password_hash=hash_password(secret[:16] + "A1!"),
                    email_verified_at=datetime.datetime.now(datetime.timezone.utc),
                )
            )
        db.commit()


def serve():
    from app.db.database import SessionLocal
    from app.models.user import User
    from app.core.security import hash_password
    import uvicorn

    with SessionLocal() as db:
        if not db.query(User).filter_by(email="demo@example.com").first():
            password = getpass.getpass("Choose a new disposable demo password (12+ characters): ")
            if len(password) < 12:
                raise ValueError("Use at least 12 characters")
            db.add(
                User(
                    email="demo@example.com",
                    full_name="Academic Demo",
                    password_hash=hash_password(password),
                    email_verified_at=datetime.datetime.now(datetime.timezone.utc),
                )
            )
            db.commit()
    print("Demo login on port 5194: demo@example.com. Start the demo frontend in another terminal.")
    uvicorn.run("app.main:app", host="127.0.0.1", port=8194, access_log=False)


def browser_checks():
    import threading
    import time
    import uvicorn

    server = uvicorn.Server(uvicorn.Config("app.main:app", host="127.0.0.1", port=8194, access_log=False))
    thread = threading.Thread(target=server.run, daemon=True)
    thread.start()
    try:
        for _ in range(200):
            if server.started:
                break
            time.sleep(0.1)
        if not server.started or not (base / "cases.json").exists():
            raise RuntimeError("Check the demo API port and run review.py test first")
        env = {
            k: v
            for k, v in os.environ.items()
            if k not in ("SECRET_KEY", "DATABASE_URL", "DOFE_READONLY_DATABASE_URL")
        }
        subprocess.run(
            ["node", str(demo / "browser.cjs")],
            cwd=backend.parent / "frontend",
            env=env,
            check=True,
            timeout=160,
        )
    finally:
        server.should_exit = True
        thread.join(8)


def main():
    if len(sys.argv) != 2 or sys.argv[1] not in ("test", "serve", "check", "browser") or not __debug__:
        raise SystemExit("Use review.py test, browser, serve or check without Python optimization")
    fresh = not data.exists()
    if fresh:
        base.mkdir(exist_ok=False, parents=True)
        pw.write_text(secrets.token_hex(32))
        postgres(
            "initdb",
            "-D",
            data,
            "-U",
            "review",
            "-E",
            "UTF8",
            "--locale=C",
            "-A",
            "scram-sha-256",
            "--pwfile=" + str(pw),
        )
    if not pw.exists() or data.resolve() != base.resolve() / "pg" or (data / "postmaster.pid").exists():
        raise RuntimeError("Unexpected directory or review cluster already running. Stop the demo first.")
    postgres("pg_ctl", "-D", data, "-l", base / "postgres.log", "-o", "-p 55493 -h 127.0.0.1", "-w", "start")
    try:
        secret = configure()
        if fresh:
            seed(secret)
        with connect() as c:
            print(
                "Review fixture roles",
                c.execute("select count(*) from public.dofe_interview_sources").fetchone()[0],
            )
        if sys.argv[1] == "test":
            from integration import run

            run(base, secret)
        if sys.argv[1] == "browser":
            browser_checks()
        if sys.argv[1] == "serve":
            serve()
    finally:
        postgres("pg_ctl", "-D", data, "-m", "fast", "-w", "stop")


if __name__ == "__main__":
    main()
