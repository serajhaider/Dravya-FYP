"""Private, on-demand n8n target. Never mounted on the public FastAPI app."""
import os
import secrets
import subprocess

import psycopg
from fastapi import FastAPI, Header, HTTPException

from app.services.dofe_interview_queue import QueuePortal, run_batch

app = FastAPI(openapi_url=None, docs_url=None, redoc_url=None)


def previous_scheduler_disabled():
    # Fail closed also when the task is missing or its state cannot be read.
    if os.name != "nt":
        return False
    try:
        result = subprocess.run([
            "powershell.exe", "-NoProfile", "-NonInteractive", "-Command",
            "$t=Get-ScheduledTask -TaskName 'Dravya DOFE Interview Enrichment' -ErrorAction Stop; "
            "if ($t.State -eq 'Disabled' -and !$t.Settings.Enabled) {exit 0} else {exit 1}"
        ], capture_output=True, timeout=10, creationflags=subprocess.CREATE_NO_WINDOW)
        return result.returncode == 0
    except (OSError, subprocess.TimeoutExpired):
        return False


@app.post("/internal/dofe/interviews/batch")
def batch(x_dravya_worker: str = Header(default="")):
    secret = os.environ.get("DOFE_RUNNER_KEY", "")
    if len(secret) < 32 or not secrets.compare_digest(secret.encode(), x_dravya_worker.encode()):
        raise HTTPException(403, "Access denied")
    if not previous_scheduler_disabled():
        raise HTTPException(409, "Windows interview task must be disabled before cutover")
    with psycopg.connect(os.environ["DOFE_INTERVIEW_DSN"], autocommit=True) as conn:
        if conn.info.dbname != "dravya_db" or conn.info.user != "dravya_interview_writer":
            raise HTTPException(503, "Wrong worker database configuration")
        return run_batch(conn, QueuePortal(os.environ.get("DOFE_INTERVIEW_TOKEN")))
