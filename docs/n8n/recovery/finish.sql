-- Bind a JSON array of results. Late retries cannot replace finished checks.
WITH completed AS (
  UPDATE public.dofe_ad_checks c
  SET checked_at=now(), outcome=r.outcome, evidence=r.evidence
  FROM jsonb_to_recordset($1::jsonb) r(observed_at timestamptz, lot_detail_id bigint, run_id text, outcome text, evidence jsonb)
  WHERE (c.observed_at,c.lot_detail_id,c.run_id)=(r.observed_at,r.lot_detail_id,r.run_id)
    AND c.outcome IS NULL AND c.lease_until > now()
  RETURNING c.outcome
)
SELECT outcome,count(*) AS checks FROM completed GROUP BY outcome;
