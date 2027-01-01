"""Isolated integration fixtures. Refuse any non-test PostgreSQL connection."""

from pathlib import Path
import json
from psycopg.types.json import Jsonb


def install(conn):
    expected = Path(__import__("os").environ["LOCALAPPDATA"]) / "DravyaReview/20270101-single/pg"
    if (
        conn.info.host != "127.0.0.1"
        or conn.info.port != 55493
        or conn.info.dbname != "single_review"
        or Path(conn.execute("show data_directory").fetchone()[0]).resolve() != expected.resolve()
    ):
        raise RuntimeError("Refusing to write outside the disposable review cluster")
    with conn.transaction():
        conn.execute("""CREATE TABLE public.dofe_interview_sources (
            lot_no text,lot_detail_id bigint,company_name text,country_name text,skill_name text,currency text,
            last_seen_at timestamptz,discovered_at timestamptz,raw_json jsonb,checked_at timestamptz,
            ad_id bigint,outcome text,agency text,interviews jsonb,evidence jsonb)""")
        conn.execute("""CREATE VIEW public.dofe_interview_checks AS SELECT lot_no,lot_detail_id listing_id,
            last_seen_at listing_seen_at,checked_at,ad_id,evidence FROM public.dofe_interview_sources WHERE outcome='matched'""")
        conn.execute(
            "CREATE TABLE public.dofe_listing_observations (lot_no text, observed_at timestamptz,raw_json jsonb)"
        )
        conn.execute("""CREATE TABLE public.dofe_reference_jobs (lot_no text,skill_name text,employer_name text,
            country text,recruitment_agency text,currency text,source_accessed_at timestamptz,salary_text text)""")
        for i, row in enumerate(json.loads(Path(__file__).with_name("roles.json").read_text()), 1):
            company, country, agency = (
                "Cedar Bay Logistics LLC",
                "United Arab Emirates",
                "Pine Bridge Staffing",
            )
            lot, role, cur = row["lot"], row["role"], row["currency"]
            raw = dict(
                lotNo=lot,
                skillName=role,
                countryName=country,
                companyName=company,
                lotDetailID=i,
                salaryStr=row["salary"],
                salaryFrequency=row["period"],
                currency=cur,
            )
            proof = dict(
                raw,
                raName=agency,
                masterLotID=int(lot) + 12,
                skillID=120 + i,
                raID=444,
                source=f"https://foreignjob.dofe.gov.np/Home/Detail/{90000 + i}",
                permission=f"https://foreignjob.dofe.gov.np/Home/GetPrePermissionDetail?LotNo={lot}",
            )
            conn.execute(
                """INSERT INTO public.dofe_interview_sources VALUES
                (%s,%s,%s,%s,%s,%s,'2023-01-01','2022-01-01',%s,'2023-02-01',%s,%s,%s,'[]',%s)""",
                (
                    lot,
                    i,
                    company,
                    country,
                    role,
                    cur,
                    Jsonb(raw),
                    90000 + i,
                    None if row.get("unchecked") else "matched",
                    agency,
                    Jsonb(proof),
                ),
            )
