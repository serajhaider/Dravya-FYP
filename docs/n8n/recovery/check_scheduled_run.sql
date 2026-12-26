-- Compare the newest scheduled execution in n8n with these PostgreSQL totals.
-- An absent run is pending or failed, never a successful zero-row collection.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT now() AT TIME ZONE 'Asia/Kathmandu' AS checked_at_nepal,
       count(*) AS observations, count(DISTINCT lot_no) AS listing_lots,
       count(*) FILTER (WHERE raw_json ?| ARRAY['applicationDeadline',
         'applicationDeadlineAt','application_deadline_at','dravyaApplication']) AS evidence_candidates
FROM public.dofe_search_listings;

WITH writes AS (
    SELECT substring(o.execution_id FROM 6) AS run_id,
           max(o.observed_at) AT TIME ZONE 'Asia/Kathmandu' AS saved_at_nepal,
           count(*) AS saved_rows, count(DISTINCT o.lot_detail_id) AS unique_ids,
           count(DISTINCT o.lot_no) AS saved_lots,
           count(DISTINCT o.lot_no) FILTER (WHERE q.lot_no IS NULL) AS missing_queue_lots
    FROM public.dofe_listing_observations o
    LEFT JOIN public.dofe_lot_queue q USING (lot_no)
    WHERE o.execution_id LIKE 'live-%'
    GROUP BY o.execution_id
), logs AS (
    SELECT execution_id::text AS run_id, count(*) AS detail_attempts,
           count(*) FILTER (WHERE outcome = 'failed') AS detail_failures
    FROM public.dofe_collection_log
    GROUP BY execution_id
)
SELECT writes.*, coalesce(detail_attempts,0) AS detail_attempts,
       coalesce(detail_failures,0) AS detail_failures
FROM writes LEFT JOIN logs USING (run_id)
ORDER BY saved_at_nepal DESC LIMIT 7;
SELECT status, count(*) AS lots FROM public.dofe_lot_queue GROUP BY status;
ROLLBACK;
