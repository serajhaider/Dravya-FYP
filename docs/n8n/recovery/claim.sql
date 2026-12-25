-- Parameters: unique run ID, maximum requests (1..25). Only the latest fresh
-- portal listing can resolve today's advertisement IDs. Never replay old IDs.
WITH guard AS MATERIALIZED (
  SELECT pg_try_advisory_xact_lock(41712961) AS acquired
), candidates AS (
  SELECT o.observed_at,o.lot_detail_id,o.raw_json
  FROM public.dofe_listing_observations o
  CROSS JOIN guard
  LEFT JOIN public.dofe_ad_checks c USING (observed_at,lot_detail_id)
  LEFT JOIN (
    SELECT x.lot_no,lower(btrim(x.raw_json->>'skillName')) AS role_name,max(h.claimed_at) AS last_check
    FROM public.dofe_listing_observations x JOIN public.dofe_ad_checks h USING(observed_at,lot_detail_id)
    GROUP BY 1,2
  ) prior ON prior.lot_no=o.lot_no AND prior.role_name=lower(btrim(o.raw_json->>'skillName'))
  WHERE guard.acquired AND $2::integer BETWEEN 1 AND 25
    AND o.observed_at = (SELECT max(observed_at) FROM public.dofe_listing_observations)
    AND o.observed_at BETWEEN now() - interval '6 hours' AND now()
    AND NOT EXISTS (SELECT 1 FROM public.dofe_ad_checks WHERE outcome IS NULL AND lease_until > now())
    AND NOT EXISTS (SELECT 1 FROM public.dofe_ad_checks WHERE run_id = $1)
  GROUP BY o.observed_at,o.lot_detail_id
  HAVING count(c.run_id) < 3
    AND count(*) FILTER (WHERE c.outcome IN ('confirmed','closed','conflict','missing','mismatch')) = 0
    AND coalesce(max(c.claimed_at) < now() - interval '2 minutes',true)
  ORDER BY max(prior.last_check) NULLS FIRST, count(c.run_id), o.lot_detail_id
  LIMIT greatest(1, least($2::integer,25))
), claimed AS (
  INSERT INTO public.dofe_ad_checks(observed_at, lot_detail_id, run_id)
  SELECT observed_at, lot_detail_id, $1 FROM candidates
  ON CONFLICT DO NOTHING RETURNING observed_at,lot_detail_id,run_id
)
SELECT claimed.*, candidates.raw_json AS listing FROM claimed JOIN candidates USING(observed_at,lot_detail_id);
