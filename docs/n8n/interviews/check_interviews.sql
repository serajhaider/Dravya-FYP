-- Use the same transaction snapshot for all five public interview filters.
WITH clock AS (
    SELECT now() AS instant, (now() AT TIME ZONE 'Asia/Kathmandu')::date AS today
), active AS (
    SELECT lot_no, skill_name, today, (discovered_at AT TIME ZONE 'Asia/Kathmandu')::date AS first_date,
           (e->>'date')::date AS interview_day
    FROM public.dofe_interview_sources s CROSS JOIN clock
    CROSS JOIN LATERAL jsonb_array_elements(s.interviews) e
    WHERE outcome='matched' AND checked_at <= instant AND discovered_at <= instant
      AND CASE WHEN e->>'starts_at' IS NULL THEN (e->>'date')::date > today
               ELSE (e->>'starts_at')::timestamptz > instant END
)
SELECT filter, count(DISTINCT lot_no) AS lots,
       count(DISTINCT (lot_no,skill_name)) FILTER (WHERE lot_no IS NOT NULL) AS roles,
       count(lot_no) AS schedules, array_agg(DISTINCT lot_no ORDER BY lot_no)
       FILTER (WHERE lot_no IS NOT NULL) AS lot_numbers
FROM (VALUES ('interviews'),('interviews_recent'),('interviews_added_today'),
             ('interviews_today'),('interviews_tomorrow')) f(filter)
LEFT JOIN active ON CASE filter
    WHEN 'interviews_recent' THEN first_date >= today - 6
    WHEN 'interviews_added_today' THEN first_date = today
    WHEN 'interviews_today' THEN interview_day = today
    WHEN 'interviews_tomorrow' THEN interview_day = today + 1
    ELSE true END
GROUP BY filter ORDER BY filter;
