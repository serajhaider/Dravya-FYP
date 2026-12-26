-- Independent of application availability and the listing writer.
BEGIN;
CREATE TABLE public.dofe_interview_checks (
  checked_at timestamptz NOT NULL,
  lot_no text NOT NULL CHECK (lot_no ~ '^[0-9]+$'),
  listing_id bigint NOT NULL,
  listing_seen_at timestamptz NOT NULL,
  ad_id bigint NOT NULL CHECK (ad_id > 0),
  outcome text NOT NULL CHECK (outcome IN ('matched','missing','closed','conflict','mismatch')),
  agency text,
  evidence jsonb NOT NULL,
  interviews jsonb NOT NULL CHECK (jsonb_typeof(interviews)='array'),
  CHECK (outcome <> 'matched' OR (agency IS NOT NULL AND jsonb_array_length(interviews)>0)),
  PRIMARY KEY (lot_no,listing_id,listing_seen_at,checked_at)
);
CREATE TABLE public.dofe_interview_cursor (
  stream text PRIMARY KEY,
  next_page integer NOT NULL CHECK (next_page > 0)
);

-- First discovery includes every observation, even ones without evidence.
-- A newer listing needs its own check. Exclude ties with ambiguous role identity.
CREATE VIEW public.dofe_interview_sources AS
WITH ranked AS (
  SELECT l.*, min(first_seen_at) OVER (PARTITION BY lot_no) AS discovered_at,
         dense_rank() OVER (PARTITION BY lot_no,lower(trim(skill_name))
                            ORDER BY last_seen_at DESC NULLS LAST) AS recency
  FROM public.dofe_search_listings l
), current_roles AS (
  SELECT r.*, count(*) OVER (PARTITION BY lot_no,lower(trim(skill_name))) AS copies
  FROM ranked r WHERE recency=1
)
SELECT r.lot_no,r.lot_detail_id,r.company_name,r.country_name,r.skill_name,r.currency,
       r.last_seen_at,r.discovered_at,r.raw_json,
       c.checked_at,c.ad_id,c.outcome,c.agency,c.interviews
FROM current_roles r
LEFT JOIN LATERAL (
  SELECT * FROM public.dofe_interview_checks x
  WHERE x.lot_no=r.lot_no AND x.listing_id=r.lot_detail_id
    AND x.listing_seen_at=r.last_seen_at
  ORDER BY checked_at DESC LIMIT 1
) c ON true
WHERE r.copies=1;
COMMIT;
