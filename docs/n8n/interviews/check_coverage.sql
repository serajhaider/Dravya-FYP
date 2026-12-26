-- Read-only coverage audit. Runs before or after the separate queue cutover.
-- A stored check is distinct from an attempt that found no matching ad.
WITH ranked AS (
  SELECT l.lot_no, l.lot_detail_id, l.last_seen_at,
         lower(trim(l.skill_name)) AS skill, lower(trim(l.company_name)) AS employer,
         lower(trim(l.country_name)) AS country,
         dense_rank() OVER (
           PARTITION BY lot_no,lower(trim(skill_name)),lower(trim(company_name)),lower(trim(country_name))
           ORDER BY last_seen_at DESC NULLS LAST
         ) AS recency
  FROM public.dofe_search_listings l
), latest AS (
  SELECT r.*, EXISTS (
    SELECT FROM public.dofe_interview_checks c
    WHERE (c.lot_no,c.listing_id,c.listing_seen_at)=(r.lot_no,r.lot_detail_id,r.last_seen_at)
  ) AS checked FROM ranked r WHERE recency=1
), by_role AS (
  SELECT lot_no,skill,employer,country,count(*) AS targets,
         count(*) FILTER (WHERE checked) AS done
  FROM latest GROUP BY lot_no,skill,employer,country
), by_lot AS (
  SELECT lot_no,count(*) AS roles, sum(targets) AS targets, sum(done) AS done,
         count(*) FILTER (WHERE done<targets) AS unchecked_roles,
         count(*) FILTER (WHERE targets>1) AS tied_roles
  FROM by_role GROUP BY lot_no
)
SELECT (SELECT count(*) FROM ranked) AS observations, count(*) AS lots,
       sum(roles) AS roles, sum(targets) AS targets, sum(tied_roles) AS tied_roles,
       sum(done) AS checked_targets, sum(targets-done) AS unchecked_targets,
       sum(unchecked_roles) AS unchecked_roles,
       count(*) FILTER (WHERE done=0) AS untouched_lots,
       count(*) FILTER (WHERE done>0 AND done<targets) AS partial_lots,
       count(*) FILTER (WHERE done<targets) AS lots_with_unchecked_targets,
       (SELECT count(DISTINCT lot_no) FROM public.dofe_interview_sources) AS public_source_lots
FROM by_lot;
