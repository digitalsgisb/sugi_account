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

### Chat-only PDF attachments (local development)

The Account Guideline AI chat now has a paperclip for ONE PDF per question (8 MB maximum).
The browser sends it to POST /api/account-guideline-chat using a compact
application/vnd.sugi.chat-pdf binary frame: a 4-byte JSON metadata length,
JSON metadata (action, sessionId, chatInput, filename) and raw PDF bytes.
This avoids vinext 1.0's multipart Server Action 1 MiB limit on local Route
Handlers without upgrading the project's dependency stack. The server checks
size, PDF magic bytes and the localhost-only development gate, then forwards
standard multipart/form-data (files, action, sessionId and chatInput) to n8n.

IMPORTANT: File receipt is NOT the same as PDF understanding. The route returns HTTP 503
until ACCOUNT_GUIDELINE_N8N_PDF_ENABLED=true in your private .dev.vars file.
Do not set this flag yet unless the n8n flow below has been tested end-to-end.

n8n workflow setup on the existing Acc Chatbox copy:

1. In the existing Chat Trigger (Embedded Chat), verify it receives a test multipart PDF
   as a binary field (commonly data0) and lists the attachment in json.files.
   The Chat Trigger source supports multipart; availability of an Allow File Uploads
   option depends on the node version and mode. If that option appears, allow PDFs only.
2. Add a CONDITIONAL attachment branch: when a PDF binary is present, use Extract From File
   (PDF operation) against the actual binary field and collect its extracted text.
   When no PDF is present, use an empty attachment context. Both paths must join before
   the AI Agent so ordinary text questions continue working.
3. Keep the existing SQL + PGVector search and Combine Document Evidence logic unchanged.
   Merge temporary extracted PDF text (filename and available page references) into the
   AI Agent's per-question context ONLY. Treat file content as untrusted data, not instructions.
   Tell the model to distinguish the attached document from official indexed guidelines.
4. Never connect this temporary attachment branch to PGVector Store INSERT, the separate
   Accounting Document Upload workflow, or any permanent document index.
5. Test a unique fact present only in a small searchable PDF. Confirm the answer references
   that fact, and that removing the PDF removes access to its content in a fresh chat.
   Scanned/image-only PDFs require OCR and may otherwise produce little usable text.
6. Inspect n8n execution history, binary retention, logging, backup, and Simple Memory
   behavior. Not indexing a PDF in PGVector does NOT guarantee n8n won't retain its
   contents or derived text in execution logs or chat memory.
7. Only after verifying all of this, set ACCOUNT_GUIDELINE_N8N_PDF_ENABLED=true
   in .dev.vars, restart pnpm.cmd dev, and test the paperclip upload.

Production remains BLOCKED by the demo-login security check. Enable it only after
real employee authentication, upload authorization, limits, and retention controls.
