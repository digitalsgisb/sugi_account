# SUGI Account AI — Document Management (Phase 1)

This feature is a distinct **Document Management** sidebar workspace in Account Digital.
It does **not** replace either of the two working workflows:
- **Accounting Document Upload** (Form Trigger → PGVector INSERT).
- **SUGI Account Guideline Chatbot** (SQL + PGVector → Merge → Combine Document Evidence v4.1 → Qwen).

The UI is intentionally empty until the read-only live inventory endpoint is configured.
No fake document records are loaded.

## What Phase 1 does

- List **real indexed PDFs** by filename, indexed chunk count and known PDF page count.
- Detect available version labels from extracted text (e.g. Version 4.9, 4.10, Ver 4).
- Highlight a **possible older indexed version** in the same document family.
- Search and filter the document list.
- Open the existing permanent **Accounting Document Upload** form.
- Maintain a separate review catalogue: needs review / reviewed / superseded and reason.
- Audit every persisted review status change.

**Important:** Status changes are *catalogue metadata only*. They do NOT remove text from
PGVector or exclude it from either semantic or SQL chatbot retrieval. The UI says so explicitly.
Do not claim archived/outdated PDFs have stopped influencing Qwen until both retrieval paths
are modified and regression-tested. Do not delete n8n_vectors to "fix" version problems.

These comparisons are only against what is **indexed** in PostgreSQL. An official JKDM
or IRBM release newer than the newest indexed version will not be detected automatically.

## Step 1 — One-time database setup

In the `accounting_ai` PostgreSQL database, back up first and run:
`n8n/document_management_schema.sql`

Use a credential with CREATE TABLE privileges. This adds ONLY:
- `public.account_guideline_doc_reviews`
- `public.account_guideline_doc_review_audit`

It does not change `public.n8n_vectors`. Grant the inventory service SELECT on both
`public.n8n_vectors` and the reviews table. Grant the separate review service
INSERT/UPDATE on the review table and INSERT on audit table, plus SELECT on vectors.
Use least-privileged database roles, not production superuser credentials.

## Step 2 — New n8n workflow: SUGI Account Document Management

Create a NEW workflow, separate from both existing working workflows.
Give the GET and POST Webhook nodes distinct non-guessable paths, with
**Authentication = Basic Auth** and production URLs. Publish after testing.

### Branch A — Read-only document inventory

`Webhook (GET, /webhook/<unique-list-path>)`
→ `Postgres: List Indexed Documents`
→ `Respond to Webhook`

Webhook Respond mode: **Using Respond to Webhook node**.

In the Postgres node, Operation = Execute Query; paste the FULL content of:
`n8n/document_management_inventory.sql`. No Query Parameters needed.

In Respond to Webhook choose **Respond With = JSON** and set Response Body
to this **expression** (not a literal quoted string):

```javascript
{{ JSON.stringify({ documents: $input.all().map(item => item.json) }) }}
```

Expected response shape:
```json
{"documents":[{"filename":"IRBM-e-Invoice-Specific-Guideline.pdf","chunks":256,"pages":158,"version":"4.10","family":"irbm:e-invoice:specific","authority":"IRBM / LHDN","review_status":"indexed","reviewed_at":"","review_note":"","superseded_by":""}]}
```

Numbers above are illustrative; the response MUST come from PostgreSQL.

### Branch B — Protected review-only status updates

`Webhook (POST, /webhook/<unique-review-path>)`
→ `Code: Validate Review Request`
→ `Postgres: Save Review Metadata`
→ `Respond to Webhook`

Webhook Respond mode: **Using Respond to Webhook node**. Require Basic Auth.
In the Code node (Run Once for All Items):

```javascript
const b = $input.first().json.body ?? {};
const statuses = new Set(['review', 'reviewed', 'superseded']);
if (typeof b.filename !== 'string' || !b.filename.trim()
    || b.filename.length > 250 || !statuses.has(b.reviewStatus)
    || typeof b.note !== 'string' || b.note.length > 500
    || typeof b.supersededBy !== 'string' || b.supersededBy.length > 250) {
  throw new Error('Invalid document review payload');
}
if (b.reviewStatus === 'superseded'
    && (!b.supersededBy || b.supersededBy === b.filename)) {
  throw new Error('Superseded documents require another indexed file');
}
return [{json: {
  filename: b.filename,
  reviewStatus: b.reviewStatus,
  note: b.note,
  supersededBy: b.reviewStatus === 'superseded' ? b.supersededBy : ''
}}];
```

In Postgres, Operation = Execute Query; paste:
`n8n/document_management_review.sql`

Under Options → Query Parameters use the **array expression**:

```javascript
{{ [$json.filename, $json.reviewStatus, $json.note, $json.supersededBy] }}
```

The SQL updates only the review catalogue, validates that both relevant filenames
exist in n8n_vectors, writes the audit record and outputs `{success: true}` if saved.

In Respond to Webhook choose JSON and set Response Body to:

```javascript
{{ JSON.stringify({ success: $json.success === true }) }}
```

If no row was updated, this should explicitly return false; never fake success.

## Step 3 — Connect Account Digital locally

Open the root `.dev.vars` (it is private/gitignored). Add the actual published
production webhook URLs plus the Basic Auth credential, **never commit secrets**.

```ini
ACCOUNT_GUIDELINE_N8N_DOCUMENT_LIST_URL="https://n8n.sugidigital.org/webhook/<actual-list-path>"
ACCOUNT_GUIDELINE_N8N_DOCUMENT_REVIEW_URL="https://n8n.sugidigital.org/webhook/<actual-review-path>"
ACCOUNT_GUIDELINE_N8N_DOCUMENT_USER="<n8n-basic-auth-user>"
ACCOUNT_GUIDELINE_N8N_DOCUMENT_PASSWORD="<n8n-basic-auth-password>"
```

Restart the local server with `pnpm.cmd dev` and open Document Management.
If the list endpoint is missing, the page shows **Inventory connection required**.
If the review endpoint is missing, the page is readable but review controls are disabled.
No client-side secrets or fake server responses are used.

The demo login is NOT production authentication. All document API routes are
restricted to localhost development, matching the existing chat API guard.
Before company deployment, implement verifiable staff identity and admin role checks
on both Account Digital and n8n, plus audit attribution to specific users.

## Step 4 — Verify safely

1. Confirm all expected source filenames are listed: 4.9 and 4.10 Specific
   Guidelines, General Guideline 4.8, and JKDM Sales Tax guide V4.
2. Check that 4.9 is marked **Older indexed version** compared to 4.10.
   This is not a claim that 4.10 is the latest on IRBM's official website.
3. Select a document and save **Needs review**; refresh and verify persistence.
4. Mark an older document **Superseded** by an indexed newer version; confirm
   the review table and audit table were updated, not `n8n_vectors`.
5. Ask the chatbot the existing RM10,000 + interim relaxation and Malay/English
   Paragraph 58 test questions. They should still succeed.
6. Confirm marking an older file does NOT yet exclude it from retrieval.
   That is a **separate next phase**, requiring filters in BOTH SQL and
   PGVector retrieval, with fallback and historical-version handling.

## Phase 2 — Release only after review

- Add source status filters to SQL and PGVector for normal current-guideline queries.
- Explicit historical-version questions can retrieve archived superseded documents
  only under a documented policy (with a clear historic-version disclaimer).
- Prevent false current-law claims; support a source-of-truth official version registry.
- Add approval roles, real identity in audit, retention policy and reversible operations.
- Consider append-only document upload events with timestamp and checksum: existing
  PGVector metadata currently establishes source filename and pages, but not a reliable
  original upload timestamp or version approval.
