-- Run ONCE in accounting_ai using a PostgreSQL admin/DDL credential.
-- Review classifications are separate from n8n_vectors: no indexed chunks are deleted.
-- IMPORTANT: This does NOT change which documents SQL/PGVector retrieves.
BEGIN;
CREATE TABLE IF NOT EXISTS public.account_guideline_doc_reviews (
  filename TEXT PRIMARY KEY,
  review_status TEXT NOT NULL DEFAULT 'indexed'
    CHECK (review_status IN ('indexed','review','reviewed','superseded')),
  review_note TEXT NOT NULL DEFAULT '',
  superseded_by TEXT,
  updated_by TEXT NOT NULL DEFAULT 'n8n-review-service',
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (superseded_by IS NULL OR superseded_by <> filename)
);
CREATE TABLE IF NOT EXISTS public.account_guideline_doc_review_audit (
  audit_id BIGSERIAL PRIMARY KEY,
  filename TEXT NOT NULL,
  review_status TEXT NOT NULL,
  review_note TEXT NOT NULL DEFAULT '',
  superseded_by TEXT,
  changed_by TEXT NOT NULL DEFAULT 'n8n-review-service',
  changed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_account_guideline_doc_review_status
  ON public.account_guideline_doc_reviews(review_status);
CREATE INDEX IF NOT EXISTS idx_account_guideline_doc_audit_filename
  ON public.account_guideline_doc_review_audit(filename, changed_at DESC);
COMMIT;
