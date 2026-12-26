-- Staged only. Apply after disabling the original Windows task and checking it is idle.
-- No changes to the listing collector or historical tables.
BEGIN;
CREATE TABLE public.dofe_interview_runs (
    slot bigint PRIMARY KEY,
    started_at timestamptz NOT NULL DEFAULT now(),
    finished_at timestamptz,
    stats jsonb
);
CREATE TABLE public.dofe_interview_attempts (
    lot_no text NOT NULL,
    listing_id bigint NOT NULL,
    listing_seen_at timestamptz NOT NULL,
    slot bigint NOT NULL REFERENCES public.dofe_interview_runs,
    finished_at timestamptz NOT NULL DEFAULT now(),
    outcome text NOT NULL CHECK (outcome IN
        ('matched','missing','mismatch','conflict','closed','not_found','ambiguous','failed')),
    retry_at timestamptz NOT NULL,
    PRIMARY KEY (lot_no,listing_id,listing_seen_at,slot)
);

-- Virtual queue: every current role is represented immediately on commit.
-- Retain concurrent IDs. Different pay or overlapping identities may indicate separate ads.
CREATE VIEW public.dofe_interview_queue AS
WITH ranked AS (
    SELECT l.*, min(first_seen_at) OVER (PARTITION BY lot_no) AS discovered_at,
           dense_rank() OVER (
              PARTITION BY lot_no,lower(trim(skill_name)),lower(trim(company_name)),lower(trim(country_name))
              ORDER BY last_seen_at DESC NULLS LAST
           ) AS recency
    FROM public.dofe_search_listings l
), latest AS (
    SELECT r.*, count(*) OVER (
        PARTITION BY lot_no,lower(trim(skill_name)),lower(trim(company_name)),lower(trim(country_name))
    ) AS copies
    FROM ranked r WHERE recency=1
)
SELECT r.lot_no,r.lot_detail_id,r.company_name,r.country_name,r.skill_name,r.currency,
       r.last_seen_at,r.discovered_at,r.raw_json,c.checked_at,c.ad_id,c.outcome,c.agency,c.interviews,
       r.copies, a.finished_at, a.outcome AS attempt_outcome,
       coalesce(a.retry_at, c.checked_at + interval '24 hours', 'epoch'::timestamptz) AS due_at,
       c.evidence->>'verifiedListingPay' AS verified_pay
FROM latest r
LEFT JOIN LATERAL (
    SELECT * FROM public.dofe_interview_checks x
    WHERE x.lot_no=r.lot_no AND x.listing_id=r.lot_detail_id AND x.listing_seen_at=r.last_seen_at
    ORDER BY checked_at DESC LIMIT 1
) c ON true
LEFT JOIN LATERAL (
    SELECT * FROM public.dofe_interview_attempts x
    WHERE x.lot_no=r.lot_no AND x.listing_id=r.lot_detail_id AND x.listing_seen_at=r.last_seen_at
    ORDER BY slot DESC LIMIT 1
) a ON true;

-- Keep the existing search contract and only show tied observations if the
-- collector independently verified one matching advertisement and permission.
CREATE OR REPLACE VIEW public.dofe_interview_sources AS
SELECT lot_no,lot_detail_id,company_name,country_name,skill_name,currency,last_seen_at,
       discovered_at,raw_json,checked_at,ad_id,outcome,agency,interviews
FROM public.dofe_interview_queue
WHERE copies=1 OR (outcome='matched' AND verified_pay=raw_json->>'salaryStr');

GRANT SELECT ON public.dofe_interview_queue TO dravya_interview_writer;
GRANT SELECT,INSERT ON public.dofe_interview_attempts TO dravya_interview_writer;
GRANT SELECT,INSERT,UPDATE ON public.dofe_interview_runs TO dravya_interview_writer;
COMMIT;
