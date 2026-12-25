"""Replay only public listing snapshots. Dry run by default. Never touch the live queue."""
import argparse
import csv
import json
from datetime import datetime, timezone
from pathlib import Path

import psycopg
from psycopg.types.json import Jsonb


def load_archive(path):
    unique = {}
    for line in path.read_text(encoding="utf8").splitlines():
        batch = json.loads(line)
        observed = datetime.fromisoformat(batch["observedAt"])
        if not observed.tzinfo or observed > datetime.now(timezone.utc):
            raise ValueError("Invalid listing observation time")
        if batch["extracted"] != len(batch["listings"]):
            raise ValueError("Incomplete archive")
        for raw in batch["listings"]:
            if not str(raw.get("lotNo", "")).isdigit() or not all(
                str(raw.get(k) or "").strip() for k in ("skillName", "companyName", "countryName")
            ):
                raise ValueError("Incomplete listing identity")
            key = observed, int(raw["lotDetailID"])
            if key in unique and unique[key][1] != raw:
                raise ValueError(f"Conflicting listing {key}")
            unique.setdefault(key, ("history-" + str(batch["execution"]), raw))
    return unique


def replay(conn, archive, report, apply=False):
    rows = load_archive(archive)
    if not apply:
        conn.execute("SET TRANSACTION READ ONLY")
    existing = {}
    if conn.execute("SELECT to_regclass('public.dofe_listing_observations')").fetchone()[0]:
        existing = {(ts, ident): payload for ts, ident, payload in conn.execute(
            "SELECT observed_at,lot_detail_id,raw_json FROM public.dofe_listing_observations"
        )}
    # The original collector stamped NOW() on insert a few seconds after extraction.
    # Suppress those same writes only when both the ID and the entire payload agree.
    legacy = {ident: (seen, raw) for ident, seen, raw in conn.execute(
        "SELECT lot_detail_id,last_seen_at,raw_json FROM public.dofe_lots"
    )}
    original = {str(raw["lotNo"]) for _, raw in legacy.values()}
    changes, lots = [], set()
    for key, (execution, raw) in sorted(rows.items()):
        if key in existing:
            if existing[key] != raw:
                raise ValueError(f"Stored observation differs for {key}")
            continue
        seen, old = legacy.get(key[1], (None, None))
        if seen and old == raw and abs((seen - key[0]).total_seconds()) < 60:
            continue
        changes.append((key[0], execution, Jsonb(raw)))
        lots.add(str(raw["lotNo"]))
    with report.open("w", newline="", encoding="utf8") as output:
        writer = csv.writer(output)
        writer.writerow(["observed_at", "execution_id", "lot_detail_id", "lot_no"])
        for ts, execution, payload in changes:
            writer.writerow([ts.isoformat(), execution, int(payload.obj["lotDetailID"]), payload.obj["lotNo"]])
    if apply and changes:
        conn.execute("SELECT pg_advisory_xact_lock(41712962)")
        with conn.cursor() as cursor:
            cursor.executemany(
                "INSERT INTO public.dofe_listing_observations(observed_at,execution_id,raw_json) "
                "VALUES (%s,%s,%s) ON CONFLICT DO NOTHING", changes,
            )
            if cursor.rowcount != len(changes):
                raise ValueError("Concurrent change or conflicting keys, rolling back")
    return {"apply": apply, "observations": len(changes), "lots": len(lots), "additional_lots": len(lots - original)}


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("archive", type=Path)
    parser.add_argument("--report", required=True, type=Path)
    parser.add_argument("--apply", action="store_true")
    parser.add_argument("--database", required=True, help="Uses local libpq connection settings")
    args = parser.parse_args()
    if args.archive.resolve() == args.report.resolve():
        parser.error("Choose a report separate from the archive")
    with psycopg.connect(dbname=args.database) as db:
        if db.info.dbname != args.database:
            raise ValueError("Unexpected target")
        print(replay(db, args.archive, args.report, args.apply))
