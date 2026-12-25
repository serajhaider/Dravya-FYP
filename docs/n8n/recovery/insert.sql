-- The n8n node runs once with a bound array containing every extracted role.
WITH saved AS (
  INSERT INTO public.dofe_listing_observations(observed_at,execution_id,raw_json)
  SELECT now(),$2::text,entry FROM jsonb_array_elements($1::jsonb) AS entry
  ON CONFLICT DO NOTHING RETURNING lot_no
)
SELECT count(*) AS saved_rows,count(DISTINCT lot_no) AS saved_lots FROM saved;
