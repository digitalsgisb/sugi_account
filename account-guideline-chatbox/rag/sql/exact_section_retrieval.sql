-- Account Guideline Chatbox
-- Exact Section Retrieval
-- Input: $1 = user's question

WITH question AS (
    SELECT
        substring(
            $1::text
            FROM '[0-9]+(\.[0-9]+)+'
        ) AS section_no
)
SELECT
    v.metadata->>'source' AS filename,
    v.text AS content,
    v.metadata->>'page_candidate' AS page_candidate,
    v.metadata->>'page_match_method' AS page_match_method
FROM public.n8n_vectors v
CROSS JOIN question q
WHERE
    q.section_no IS NOT NULL
    AND v.text ~ (
        '(^|[[:space:]])' ||
        replace(q.section_no, '.', '[.]') ||
        '[[:space:]]'
    )
ORDER BY
    CASE
        WHEN v.text ~ (
            '(^|[[:space:]])' ||
            replace(q.section_no, '.', '[.]') ||
            '[[:space:]]+[A-Za-z]'
        )
        THEN 0
        ELSE 1
    END,
    (v.metadata->>'page_candidate')::integer
LIMIT 5;
