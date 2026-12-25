-- Read-only inventory. Lot/role normalization and deadline states are computed by
-- DofeOpenLotService.get_record_counts in the same transaction.
BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY;
SELECT current_database(), now() AT TIME ZONE 'Asia/Kathmandu', current_setting('transaction_read_only');
WITH listing AS (SELECT DISTINCT lot_no FROM public.dofe_lots),
     raw AS (SELECT DISTINCT lot_no FROM public.dofe_raw_record)
SELECT count(*) AS distinct_lots, count(listing.lot_no) AS listing_lots,
       count(raw.lot_no) AS raw_lots, count(*) FILTER (WHERE raw.lot_no IS NULL) AS listing_only,
       count(*) FILTER (WHERE listing.lot_no IS NULL) AS raw_only,
       count(*) FILTER (WHERE listing.lot_no IS NOT NULL AND raw.lot_no IS NOT NULL) AS matched
FROM listing FULL JOIN raw USING (lot_no);
SELECT status,count(*) AS queue_lots FROM public.dofe_lot_queue GROUP BY status;
SELECT execution_id,outcome,count(*),min(collected_at),max(collected_at)
FROM public.dofe_collection_log GROUP BY 1,2 ORDER BY max(collected_at) DESC LIMIT 12;
SELECT count(*),max(last_seen_at),
       count(*) FILTER (WHERE raw_json ?| ARRAY['applicationDeadline','applicationDeadlineAt',
                                                 'application_deadline_at','dravyaApplication']) AS evidence_candidates,
       count(*) FILTER (WHERE deadline_label IS DISTINCT FROM raw_json->>'deadLine'
         OR deadline_date_text IS DISTINCT FROM raw_json->>'deadLineDate') AS mapping_differences
FROM public.dofe_lots;
SELECT jsonb_typeof(response_json::jsonb),count(*) FROM public.dofe_raw_record GROUP BY 1;
SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name LIKE 'dofe%';
SELECT count(*) AS roles,count(DISTINCT lot_no) AS lots FROM public.dofe_reference_jobs;
SELECT count(*) AS snapshots FROM public.dofe_reference_snapshot;
SELECT count(*) AS queue_only FROM public.dofe_lot_queue
WHERE lot_no NOT IN (SELECT lot_no FROM public.dofe_lots UNION SELECT lot_no FROM public.dofe_raw_record);
ROLLBACK;
