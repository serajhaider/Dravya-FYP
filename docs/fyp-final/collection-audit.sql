-- Dravya read-only collection audit, run as one script on the collector schema.
-- Snapshot checks use observation time, not the date of a historical import.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout='18s';
SET LOCAL lock_timeout='1s';
SET LOCAL TIME ZONE 'Asia/Kathmandu';
SELECT current_timestamp AS measured_at, current_setting('transaction_read_only') AS read_only,
       to_regclass('public.dofe_interview_attempts') AS optional_attempt_log,
       to_regclass('public.dofe_interview_queue') AS optional_queue;

-- Required column references below are validated by PostgreSQL before execution.
WITH times(label,cutoff) AS (
  VALUES ('before_232',timestamptz '2027-01-01 21:50:00+05:45'),
         ('after_listing',timestamptz '2027-01-01 21:54:59+05:45'),
         ('reported_baseline',timestamptz '2027-01-01 22:11:00+05:45'),
         ('now',current_timestamp)
), ranked AS (
  SELECT label,cutoff,lot_no,lot_detail_id,last_seen_at,
    lower(trim(company_name)) employer,lower(trim(country_name)) country,lower(trim(skill_name)) role,
    dense_rank() over (partition by label,lot_no,lower(trim(company_name)),lower(trim(country_name)),lower(trim(skill_name))
                       order by last_seen_at desc nulls last) revision
  FROM times CROSS JOIN public.dofe_search_listings WHERE last_seen_at<=cutoff
), targets AS (
  SELECT DISTINCT label,cutoff,lot_no,lot_detail_id,last_seen_at,role,employer,country FROM ranked WHERE revision=1
), latest AS (
  SELECT t.*,c.outcome,
    count(*) over (partition by label,t.lot_no,employer,country,role) AS tied
  FROM targets t LEFT JOIN LATERAL (
    SELECT outcome FROM public.dofe_interview_checks i
    WHERE (i.lot_no,i.listing_id,i.listing_seen_at)=(t.lot_no,t.lot_detail_id,t.last_seen_at)
      AND checked_at<=t.cutoff ORDER BY checked_at DESC LIMIT 1
  ) c ON true
), groups AS (
  SELECT label,lot_no,count(*) n,count(outcome) checked FROM latest GROUP BY label,lot_no
), totals AS (
  SELECT label,cutoff,count(distinct lot_no) lots,count(distinct(lot_no,role,country,employer)) roles,
    count(*) targets,count(*) filter(where tied>1) tied_targets,count(outcome) checked,
    count(*) filter(where outcome='matched') matched,count(*) filter(where outcome is null) unchecked,
    count(*) filter(where outcome in ('conflict','mismatch')) conflicts,
    round(100.0*count(*) filter(where outcome='matched')/nullif(count(*),0),3) matched_percent,
    max(last_seen_at) latest_listing
  FROM latest GROUP BY label,cutoff
)
SELECT label,lots,roles,targets,tied_targets,checked,matched,unchecked,conflicts,matched_percent,
  (SELECT count(*) FROM groups g WHERE g.label=t.label AND g.checked>0 AND g.checked<g.n) partial_lots,
  (SELECT count(*) FROM groups g WHERE g.label=t.label AND g.checked=g.n) full_lots,
  (SELECT count(*) FROM ranked r WHERE r.label=t.label) observations,
  (SELECT count(*) FROM public.dofe_interview_checks WHERE checked_at<=t.cutoff) events,
  latest_listing,(SELECT max(checked_at) FROM public.dofe_interview_checks WHERE checked_at<=t.cutoff) latest_check
FROM totals t ORDER BY cutoff LIMIT 4;

-- Old checks, multiple events per revision, and exact repeats are different things.
WITH revisions AS (
 SELECT lot_no,lot_detail_id,last_seen_at,raw_json - 'dravyaApplication' AS payload,
   lower(trim(company_name)) employer,lower(trim(country_name)) country,lower(trim(skill_name)) role
 FROM public.dofe_search_listings
), numbered AS (
 SELECT *,max(last_seen_at) OVER w AS newest,
  lag(payload) OVER (PARTITION BY lot_no,employer,country,role,lot_detail_id ORDER BY last_seen_at) AS prior
 FROM revisions WINDOW w AS (PARTITION BY lot_no,employer,country,role)
), checked AS (
 SELECT i.*,r.newest, r.payload,
     row_number() over(partition by i.lot_no,i.listing_id,i.listing_seen_at order by i.checked_at desc) seq
 FROM public.dofe_interview_checks i LEFT JOIN numbered r
 ON (i.lot_no,i.listing_id,i.listing_seen_at)=(r.lot_no,r.lot_detail_id,r.last_seen_at)
)
SELECT count(*) events,count(*) filter(where newest>listing_seen_at) stale_events,
 count(*) filter(where newest is null) no_source,count(*) filter(where seq>1) older_same_revision,
 count(*) filter(where newest>listing_seen_at and exists (
   SELECT 1 FROM numbered x WHERE x.lot_no=checked.lot_no AND x.last_seen_at=checked.newest
    AND x.lot_detail_id=checked.listing_id AND x.payload=checked.payload)) stale_identical_payload,
 (SELECT count(*) FROM numbered WHERE prior=payload) repeated_payloads,
 (SELECT count(*) FROM (SELECT lot_no,lot_detail_id,last_seen_at FROM numbered GROUP BY 1,2,3 HAVING count(*)>1) d) duplicate_keys,
 (SELECT count(*) FROM public.dofe_interview_sources WHERE checked_at IS NULL) unchecked_in_worker_view,
 (SELECT count(*) FROM public.dofe_interview_sources WHERE checked_at IS NULL AND last_seen_at BETWEEN now()-interval '6 hours' AND now()) fresh_unchecked
FROM checked;

WITH firsts AS (
 SELECT lot_no,min(last_seen_at) first_observation FROM public.dofe_search_listings GROUP BY lot_no
)
SELECT CASE WHEN execution_id='live-232' THEN 'live-232' WHEN execution_id LIKE 'history-%' THEN 'historical' ELSE 'other' END origin,
 count(*) observations,count(distinct o.lot_no) lots,
 count(distinct o.lot_no) filter(where first_observation>='2027-01-01 21:50+05:45') discovered_since_trigger,
 min(observed_at),max(observed_at) FROM public.dofe_listing_observations o JOIN firsts USING(lot_no)
GROUP BY 1 ORDER BY 1 LIMIT 3;

SELECT outcome,CASE WHEN outcome='completed' THEN 'completed'
 WHEN message ILIKE '%ECONNREFUSED%' AND message ILIKE '%invalid%' THEN 'connection refused, empty or invalid response'
 WHEN message ILIKE '%invalid%' AND message ILIKE '%response%' THEN 'invalid response'
 ELSE 'other or unknown' END cause,count(*) entries,count(distinct lot_no) lots,
 min(collected_at),max(collected_at)
FROM public.dofe_collection_log WHERE execution_id='232' GROUP BY 1,2 ORDER BY 1 LIMIT 10;
SELECT date_bin(interval '15 minutes',checked_at,timestamptz '2027-01-01 00:10+05:45') slot,
 count(*) checks,count(distinct lot_no) lots,count(*) filter(where outcome='matched') matches,
 min(checked_at),max(checked_at)
FROM public.dofe_interview_checks WHERE checked_at>=current_timestamp-interval '2 days'
GROUP BY 1 ORDER BY 1 DESC LIMIT 16;

-- Optional attempt ledger. psql only executes this SELECT if the outcome column exists.
-- On a system without it, attempts, failed and ambiguous remain unknown.
SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema='public'
 AND table_name='dofe_interview_attempts' AND column_name='outcome') AS has_attempts \gset
\if :has_attempts
SELECT count(*) attempts,count(*) filter(where outcome='failed') failed,
 count(*) filter(where outcome='ambiguous') ambiguous FROM public.dofe_interview_attempts;
\else
SELECT NULL::bigint attempts,NULL::bigint failed,NULL::bigint ambiguous;
\endif
ROLLBACK;
