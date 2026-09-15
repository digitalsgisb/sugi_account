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

## Linux AI PC deployment

The following instructions assume the AI PC runs Ubuntu or Debian.

### First-time requirements

Install Git and the basic build tools:

```bash
sudo apt update
sudo apt install -y git curl build-essential
```

Install Node.js 24 LTS with NVM:

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.7/install.sh | bash
\. "$HOME/.nvm/nvm.sh"
nvm install 24
nvm use 24
```

Install the project package manager:

```bash
npm install -g pnpm@11.19.0
```

Verify the installed tools:

```bash
git --version
node --version
pnpm --version
```

### GitHub SSH access

Generate an SSH key using the email connected to the GitHub account that has access to the private repository:

```bash
ssh-keygen -t ed25519 -C "YOUR_GITHUB_EMAIL"
cat ~/.ssh/id_ed25519.pub
```

Copy the displayed public key into GitHub under **Settings → SSH and GPG keys → New SSH key**, then test the connection:

```bash
ssh -T git@github.com
```

### Clone and build Account Digital

```bash
sudo mkdir -p /opt/account-digital
sudo chown "$USER":"$USER" /opt/account-digital
git clone git@github.com:digitalsgisb/sugi_account.git /opt/account-digital
cd /opt/account-digital
pnpm install --frozen-lockfile
pnpm build
```

### Start the system

```bash
cd /opt/account-digital
pnpm start -- --port 3400
```

Account Digital will be available locally at `http://localhost:3400`. Keep the terminal session running while using the system.

For Cloudflare Tunnel, use this origin service:

```text
http://localhost:3400
```

### Pull and apply future updates

Stop the currently running process with `Ctrl+C`, then run:

```bash
cd /opt/account-digital
git pull --ff-only origin main
pnpm install --frozen-lockfile
pnpm build
pnpm start -- --port 3400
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
