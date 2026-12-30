# Account Digital

Account Digital is an internal Sugihara Grand Industries Accounts department workspace. Its first tool, Invoice Studio, combines a customer invoice with the existing approved header and QR from the matching ERP invoice.

## What it does

- Accepts a customer invoice PDF with blank header space.
- Accepts the matching ERP invoice PDF.
- Transfers the existing ERP header and QR onto the customer invoice.
- Preserves the customer invoice page size and remaining content.
- Processes both files locally in the browser.
- Downloads the result as a combined PDF ready to print.

## Demo access

- Staff ID: `accounts`
- Password: `digital2026`

The current login is a user-interface prototype only. It must be connected to a real authentication service before production use.

After a successful demo login, that browser remembers the session for 60 days. Signing out removes the saved session immediately. The password itself is not stored in browser storage.

## Local development

Requirements:

- Node.js 22.13 or newer
- pnpm 11

Install and run:

```bash
pnpm install
pnpm dev -- --port 3400
```

Open `http://localhost:3400`.

Create a production build:

```bash
pnpm build
```

## Linux AI PC Docker deployment

The production checkout lives directly in `/srv/apps/Account`. Docker performs the Node.js installation, dependency installation, build, and runtime startup inside the container.

### Requirements

The AI PC needs:

- Git
- Docker Engine
- Docker Compose v2 (`docker compose`)
- SSH access to the private GitHub repository

Verify them with:

```bash
git --version
docker --version
docker compose version
ssh -T git@github.com
```

### First deployment

Create the application directory, give the current Linux user ownership, and clone the repository files directly into it:

```bash
sudo mkdir -p /srv/apps/Account
sudo chown -R "$USER":"$USER" /srv/apps/Account
cd /srv/apps/Account
git clone git@github.com:digitalsgisb/sugi_account.git .
```

Build and start Account Digital:

```bash
docker compose up -d --build
```

Check its status and logs:

```bash
docker compose ps
docker compose logs -f account-digital
```

Press `Ctrl+C` to leave the log view. The container continues running in the background.

Account Digital is available on the host at `http://localhost:3400`. The port is bound to the host loopback interface for use by Cloudflare Tunnel.

Use this Cloudflare Tunnel origin service:

```text
http://localhost:3400
```

### Pull and deploy future updates

After changes have been committed and pushed from the development PC, run this on the AI PC:

```bash
cd /srv/apps/Account
git pull --ff-only origin main
docker compose up -d --build
docker compose ps
```

View the updated container logs if needed:

```bash
docker compose logs --tail=100 account-digital
```

### Container controls

Restart Account Digital:

```bash
cd /srv/apps/Account
docker compose restart
```

Stop and remove the container without deleting the source code:

```bash
cd /srv/apps/Account
docker compose down
```

Start it again:

```bash
cd /srv/apps/Account
docker compose up -d
```

Keep the AI PC checkout clean and make source changes on the development PC. Commit and push those changes to GitHub before pulling them onto the AI PC.

## Technology

- React and Vinext
- TypeScript
- Tailwind CSS
- pdf-lib
- Shadcn UI components

## Privacy

Uploaded PDFs are processed inside the user's browser and are not intentionally uploaded to an application server. Files are cleared when the browser session is closed or the workspace is reset.

## Ownership

Sugihara Grand Industries Sdn Bhd  
Digital Transformation Unit

## Account Guideline AI — local n8n integration

The Account Guideline AI page now calls a server-side API route at POST /api/account-guideline-chat.
The route forwards action=sendMessage, sessionId, and chatInput to the current n8n Chat Trigger,
then returns its output/text as an answer. The SQL, PGVector, and Qwen workflow is unchanged.

### Windows localhost setup

1. In n8n open the CURRENT Acc Chatbox copy workflow → When chat message received.
2. Set Chat Trigger Mode to Embedded Chat and Response Mode to When Last Node Finishes.
   Keep the AI Agent as the last node returning output/text, without streaming.
   Enable Chat Publicly Available and protect the trigger with Basic Auth when possible.
   Copy the Production Chat URL from that node. Publish/activate the workflow.
   Use a URL shaped like https://n8n-host/webhook/your-trigger-id/chat.
   Do not use the Accounting Document Upload form URL.
3. In the project root run: Copy-Item .dev.vars.example .dev.vars
4. Edit .dev.vars and set ACCOUNT_GUIDELINE_N8N_CHAT_URL to that exact Chat URL.
   Keep ACCOUNT_GUIDELINE_LOCAL_DEV_ENABLED=true.
   Set optional Basic Auth user/password if the Chat Trigger requires Basic Auth.
5. Restart pnpm.cmd dev and open http://localhost:5173.
6. Send a previously validated question and compare the response with your n8n chat.

The .dev.vars file is gitignored. Do NOT commit webhook credentials.

### Production security boundary

This is LOCAL DEVELOPMENT ONLY. The demo login is not server-side authentication.
The API intentionally rejects requests outside localhost development and therefore
does not expose internal accounting knowledge through the production Docker/Tunnel site.
Before production access, implement verified employee authentication, role controls,
rate limits, and protection on both the website API and n8n Chat Trigger.

### Troubleshooting

- HTTP 403: local-development restriction; expected in production.
- HTTP 503: configure the current Production Chat URL in .dev.vars.
- HTTP 502 and n8n 401/403: check Chat Trigger Basic Auth.
- HTTP 502 and n8n 404: publish the workflow and recheck its Production Chat URL.
- HTTP 502 no readable answer: inspect the final AI Agent output field.
- HTTP 504: the upstream AI response timed out.

### Permanent knowledge-base upload (Option A)

The paperclip in Account Guideline AI now links to the EXISTING n8n
**Accounting Document Upload** Form Trigger, in a new browser tab. Staff upload
the PDF through n8n, receive the workflow's result (including duplicate
checking), then return to the chat and ask about the newly indexed document.

This is **not** a direct chat attachment. It does not inject PDF text into the
current message, and the chat may only retrieve its contents after the upload
workflow finishes inserting embeddings into PostgreSQL/PGVector.

Set this key in the project's local .dev.vars file:

ACCOUNT_GUIDELINE_DOCUMENT_UPLOAD_FORM_URL="https://n8n.sugidigital.org/form/your-actual-production-form-path"

Get the exact URL from n8n → Accounting Document Upload → On form submission →
Production URL. Publish the workflow before opening the link. Do NOT use
form-test or the Chat Trigger webhook URL. Restart pnpm.cmd dev after editing.

The link is served by GET /api/account-guideline-upload-link in localhost
development only. The deployed site remains blocked pending verified employee
authentication and role checks. The configured URL must be on
n8n.sugidigital.org and its path must begin /form/.

SECURITY: This workflow indexes every accepted document into the SHARED
Accounting AI knowledge base. Upload only documents approved for cross-staff
reference. Never upload confidential invoices, bank details or transaction
records unless access controls, retention and authorization have been reviewed.
The browser asks for explicit confirmation before opening the form, but the
n8n Form Trigger itself must also be secured (the website demo login does not
protect the separate n8n URL).

The legacy binary PDF request parsing in POST /api/account-guideline-chat
remains gated off by ACCOUNT_GUIDELINE_N8N_PDF_ENABLED=false. The paperclip
does not call it. Text chat still calls the working Acc Chatbox copy workflow.
 

### Document Management (Phase 1)

**Document Management** is now a third Account Digital sidebar workspace.
It displays real uploaded PDFs, chunks and page counts, and compares detected
versions within the indexed library. A selected document can be marked
`Needs review`, `Reviewed` or `Superseded` using a separate protected n8n
service and audited PostgreSQL metadata.

**No sample records or pretend API data are shown.** When the n8n inventory
webhook isn't configured, the UI explains that a connection is required.
Changing review status **does not** delete or exclude a PDF from the chatbot.
Exclusion from SQL and PGVector retrieval must be addressed separately.

Configuration files:
- `n8n/DOCUMENT_MANAGEMENT_SETUP.md` — full step-by-step n8n instructions.
- `n8n/document_management_schema.sql` — catalog and audit schema.
- `n8n/document_management_inventory.sql` — read-only document listing.
- `n8n/document_management_review.sql` — metadata-only review update.

For LOCAL development only, configure the published list/review n8n webhook
URLs and their Basic Auth credentials in `.dev.vars` (use
`.dev.vars.example` for the exact variable names). Do not publish this feature
with demo authentication; real employee/administrator roles are required.
