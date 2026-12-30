-- n8n: GET document inventory → regular Postgres "Execute a SQL query".
-- Read-only. Use the existing accounting_ai connection.
-- No Query Parameters required.
WITH indexed AS (
  SELECT
    v.metadata ->> 'source' AS filename,
    COUNT(*)::integer AS chunks,
    COUNT(DISTINCT COALESCE(
      NULLIF(v.metadata #>> '{loc,pageNumber}', ''),
      NULLIF(v.metadata ->> 'page_candidate', '')
    ))::integer AS pages,
    MAX((
      regexp_match(
        v.text,
        '(?:VERSION|Ver)[[:space:]]*([0-9]+([.][0-9]+)*)',
        'i'
      )
    )[1]) AS version
  FROM public.n8n_vectors v
  WHERE v.text IS NOT NULL
    AND COALESCE(v.metadata ->> 'source', '') <> ''
  GROUP BY v.metadata ->> 'source'
)
SELECT
  d.filename,
  d.chunks,
  d.pages,
  COALESCE(d.version, '') AS version,
  CASE
    WHEN lower(d.filename) LIKE '%e-invoice%specific%' THEN 'irbm:e-invoice:specific'
    WHEN lower(d.filename) LIKE '%cukai%jualan%' THEN 'jkdm:sales-tax:general'
    WHEN lower(d.filename) LIKE '%e-invoice%' THEN 'irbm:e-invoice:general'
    ELSE d.filename
  END AS family,
  CASE
    WHEN lower(d.filename) LIKE '%e-invoice%' THEN 'IRBM / LHDN'
    WHEN lower(d.filename) LIKE '%cukai%jualan%' THEN 'JKDM / Customs'
    ELSE 'Unclassified'
  END AS authority,
  COALESCE(r.review_status, 'indexed') AS review_status,
  COALESCE(to_char(r.updated_at AT TIME ZONE 'Asia/Kuala_Lumpur', 'YYYY-MM-DD HH24:MI'), '') AS reviewed_at,
  COALESCE(r.review_note, '') AS review_note,
  COALESCE(r.superseded_by, '') AS superseded_by
FROM indexed d
LEFT JOIN public.account_guideline_doc_reviews r ON r.filename = d.filename
ORDER BY lower(d.filename);
