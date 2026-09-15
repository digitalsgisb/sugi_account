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
