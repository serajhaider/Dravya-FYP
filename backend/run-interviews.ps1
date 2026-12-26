# Run in the current Windows account. Only the separately provisioned worker can write.
param([switch]$Watch, [switch]$CheckOnly)
$ErrorActionPreference = 'Stop'
Set-Location -LiteralPath $PSScriptRoot
$state = Join-Path $env:LOCALAPPDATA 'Dravya\Interviews'
$secret = Get-Content -LiteralPath (Join-Path $state 'connection.dpapi') -Raw | ConvertTo-SecureString
$python = Join-Path $PSScriptRoot '.venv\Scripts\python.exe'
$env:DOFE_INTERVIEW_DSN = [Net.NetworkCredential]::new('', $secret).Password
$env:PYTHONIOENCODING = 'utf-8'
$env:PGCONNECT_TIMEOUT = '8'
try {
    if ($CheckOnly) {
        @'
import os
import psycopg
from app.services.dofe_interview_collector import Portal
with psycopg.connect(os.environ["DOFE_INTERVIEW_DSN"]) as db:
    db.execute("SET TRANSACTION READ ONLY")
    if db.info.dbname != "dravya_db" or db.info.user != "dravya_interview_writer":
        raise RuntimeError("Unexpected interview worker configuration")
    print("Interview worker ready. Matched roles", db.execute(
        "SELECT count(*) FROM public.dofe_interview_sources WHERE outcome='matched'"
    ).fetchone()[0])
'@ | & $python -
        exit $LASTEXITCODE
    }
    do {
        $started = [DateTimeOffset]::Now
        $result = 'failed'
        $code = 1
        try {
            $outcome = & $python -m app.services.dofe_interview_collector --mode auto --limit 5 --database dravya_db
            $code = $LASTEXITCODE
            if ($code -eq 0) { $result = ($outcome -join ' ') }
        } finally {
            [ordered]@{
                started = $started.ToString('o')
                finished = [DateTimeOffset]::Now.ToString('o')
                exitCode = $code
                result = $result
            } | ConvertTo-Json | Set-Content -Encoding UTF8 -LiteralPath (Join-Path $state 'last-run.json')
        }
        if ($code -ne 0) { exit $code }
        if ($Watch) { Start-Sleep -Seconds 900 }
    } while ($Watch)
} finally {
    $env:DOFE_INTERVIEW_DSN = $null
}
