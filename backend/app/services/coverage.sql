-- Exact revisions only. Distinguish historical check rows from current coverage.
WITH ranked AS (
    SELECT lot_no,lot_detail_id,last_seen_at,lower(trim(skill_name)) AS role,
           lower(trim(country_name)) AS country,lower(trim(company_name)) AS employer,
           dense_rank() OVER (PARTITION BY lot_no,lower(trim(skill_name)),lower(trim(company_name)),
             lower(trim(country_name)) ORDER BY last_seen_at DESC NULLS LAST) AS recency
    FROM public.dofe_search_listings
), targets AS (
    SELECT DISTINCT lot_no,lot_detail_id,last_seen_at,role,country,employer FROM ranked WHERE recency=1
), current_checks AS (
    SELECT t.*,c.outcome,count(*) OVER(PARTITION BY t.lot_no,t.role,t.country,t.employer) AS copies
    FROM targets t LEFT JOIN LATERAL (
        SELECT outcome FROM public.dofe_interview_checks
        WHERE lot_no=t.lot_no AND listing_id=t.lot_detail_id AND listing_seen_at=t.last_seen_at
        ORDER BY checked_at DESC LIMIT 1
    ) c ON true
), lots AS (
    SELECT lot_no,count(*) AS n,count(outcome) AS checked FROM current_checks GROUP BY lot_no
)
SELECT (SELECT count(*) FROM ranked) AS observations,
       (SELECT max(last_seen_at) AT TIME ZONE 'Asia/Kathmandu' FROM ranked) AS latest_listing_npt,
       (SELECT count(*) FROM lots) AS lots,
       count(DISTINCT (lot_no,role,country,employer)) AS roles,
       count(*) AS targets,
       count(outcome) AS checked,
       count(*) FILTER(WHERE outcome IS NULL) AS unchecked,
       count(*) FILTER(WHERE outcome='matched') AS matched,
       count(*) FILTER(WHERE outcome IN ('conflict','mismatch')) AS conflicts,
       count(*) FILTER(WHERE copies>1) AS tied_targets,
       (SELECT count(*) FROM lots WHERE checked>0 AND checked<n) AS partial_lots,
       (SELECT count(*) FROM lots WHERE checked=n) AS fully_checked_lots,
       (SELECT count(*) FROM public.dofe_interview_checks) AS check_events,
       (SELECT max(checked_at) AT TIME ZONE 'Asia/Kathmandu' FROM public.dofe_interview_checks) AS latest_check_npt,
       round(100.0*count(outcome)/nullif(count(*),0),2) AS checked_percent,
       round(100.0*count(*) FILTER(WHERE outcome='matched')/nullif(count(*),0),2) AS matched_percent
FROM current_checks
