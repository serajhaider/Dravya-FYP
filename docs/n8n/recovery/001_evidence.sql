-- Apply once to the collector database, independently of the application schema.
-- No changes to legacy tables, credentials, queues, or historical case snapshots.
BEGIN;
CREATE TABLE IF NOT EXISTS public.dofe_listing_observations (
  observed_at timestamptz NOT NULL,
  execution_id text NOT NULL,
  raw_json jsonb NOT NULL,
  lot_detail_id bigint GENERATED ALWAYS AS ((raw_json->>'lotDetailID')::bigint) STORED NOT NULL,
  lot_no text GENERATED ALWAYS AS (btrim(raw_json->>'lotNo')) STORED NOT NULL,
  PRIMARY KEY (observed_at, lot_detail_id),
  CHECK (lot_detail_id > 0 AND lot_no ~ '^[0-9]+$'
    AND coalesce(btrim(raw_json->>'skillName'), '') <> ''
    AND coalesce(btrim(raw_json->>'companyName'), '') <> ''
    AND coalesce(btrim(raw_json->>'countryName'), '') <> '')
);
CREATE INDEX IF NOT EXISTS dofe_obs_lot ON public.dofe_listing_observations (lot_no, observed_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS dofe_obs_run ON public.dofe_listing_observations (execution_id, lot_detail_id);

-- One immutable result per attempt. A crash leaves a lease that expires.
CREATE TABLE IF NOT EXISTS public.dofe_ad_checks (
  observed_at timestamptz NOT NULL,
  lot_detail_id bigint NOT NULL,
  run_id text NOT NULL,
  claimed_at timestamptz NOT NULL DEFAULT now(),
  lease_until timestamptz NOT NULL DEFAULT now() + interval '10 minutes',
  checked_at timestamptz,
  outcome text CHECK (outcome IN ('confirmed','closed','missing','conflict','mismatch','failed')),
  evidence jsonb,
  PRIMARY KEY (observed_at,lot_detail_id,run_id),
  FOREIGN KEY (observed_at,lot_detail_id) REFERENCES public.dofe_listing_observations,
  CHECK ((checked_at IS NULL) = (outcome IS NULL)),
  CHECK (outcome NOT IN ('confirmed','closed','conflict') OR evidence IS NOT NULL)
);

-- IDs are only meaningful in the listing in which they appeared.
-- Never reuse a check across snapshots or erase the original payload.
CREATE OR REPLACE VIEW public.dofe_search_listings AS
  SELECT lot_detail_id, lot_no, skill_name, company_name, country_name, salary_text, currency,
         deadline_label, deadline_date_text, first_seen_at, last_seen_at, raw_json
  FROM public.dofe_lots
  UNION ALL
  SELECT o.lot_detail_id, o.lot_no, o.raw_json->>'skillName', o.raw_json->>'companyName',
         o.raw_json->>'countryName', o.raw_json->>'salaryStr', o.raw_json->>'currency',
         o.raw_json->>'deadLine', o.raw_json->>'deadLineDate', o.observed_at, o.observed_at,
         CASE WHEN c.evidence IS NULL THEN o.raw_json
              ELSE o.raw_json || jsonb_build_object('dravyaApplication', c.evidence) END
  FROM public.dofe_listing_observations o
  LEFT JOIN (
    SELECT DISTINCT ON (observed_at,lot_detail_id) observed_at,lot_detail_id,
           CASE WHEN outcome='missing' THEN NULL ELSE evidence END AS evidence
    FROM public.dofe_ad_checks
    WHERE outcome IN ('confirmed','closed','conflict','missing')
    ORDER BY observed_at,lot_detail_id,checked_at DESC,run_id DESC
  ) c USING (observed_at,lot_detail_id);
COMMIT;
