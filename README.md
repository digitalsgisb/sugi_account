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
