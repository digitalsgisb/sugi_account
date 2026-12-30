-- n8n: POST authenticated document review → regular Postgres "Execute a SQL query".
-- Query Parameters: $1 filename, $2 reviewStatus, $3 note, $4 supersededBy.
-- Use a credential that can INSERT/UPDATE the separate review tables ONLY.
-- Never delete or mutate public.n8n_vectors here.
WITH applied AS (
  INSERT INTO public.account_guideline_doc_reviews (
    filename, review_status, review_note, superseded_by, updated_at, updated_by
  )
  SELECT
    $1::text,
    $2::text,
    COALESCE($3::text, ''),
    NULLIF($4::text, ''),
    NOW(),
    'n8n-review-service'
  WHERE $2::text IN ('review', 'reviewed', 'superseded')
    AND char_length($1::text) BETWEEN 1 AND 250
    AND char_length(COALESCE($3::text, '')) <= 500
    AND EXISTS (
      SELECT 1 FROM public.n8n_vectors
      WHERE metadata ->> 'source' = $1::text
    )
    AND (
      $2::text <> 'superseded'
      OR (
        NULLIF($4::text, '') IS NOT NULL
        AND $4::text <> $1::text
        AND EXISTS (
          SELECT 1 FROM public.n8n_vectors
          WHERE metadata ->> 'source' = $4::text
        )
      )
    )
  ON CONFLICT (filename)
  DO UPDATE SET
    review_status = EXCLUDED.review_status,
    review_note = EXCLUDED.review_note,
    superseded_by = EXCLUDED.superseded_by,
    updated_at = NOW(),
    updated_by = EXCLUDED.updated_by
  RETURNING filename, review_status, review_note, superseded_by
), audited AS (
  INSERT INTO public.account_guideline_doc_review_audit (
    filename, review_status, review_note, superseded_by
  )
  SELECT filename, review_status, review_note, superseded_by
  FROM applied
  RETURNING filename
)
SELECT EXISTS (SELECT 1 FROM audited) AS success;
