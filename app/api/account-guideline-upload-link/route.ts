import { env } from "cloudflare:workers";

// The existing n8n Form Trigger is a browser form, not the Chat Trigger API.
// Return its configured *production* form URL; never infer it from a test URL.
export async function GET(request: Request) {
  const url = new URL(request.url);
  const localDev = process.env.NODE_ENV === "development";
  const localHost = url.hostname === "localhost" || url.hostname === "127.0.0.1";
  const allowed = (env as unknown as Record<string, unknown>).ACCOUNT_GUIDELINE_LOCAL_DEV_ENABLED === "true";

  const headers = {
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  };

  // Current site authentication is demo-only; do not expose a production upload link
  // on the publicly deployed app until verified employee identity checks are added.
  if (!localDev || !localHost || !allowed) {
    return Response.json({ error: "Document uploads require authorized access." }, { status: 403, headers });
  }

  const raw = (env as unknown as Record<string, unknown>).ACCOUNT_GUIDELINE_DOCUMENT_UPLOAD_FORM_URL;
  if (typeof raw !== "string" || !raw.trim()) {
    return Response.json({ error: "Production n8n upload form URL not configured." }, { status: 503, headers });
  }

  let formUrl: URL;
  try {
    formUrl = new URL(raw.trim());
    if (
      formUrl.protocol !== "https:" ||
      formUrl.hostname !== "n8n.sugidigital.org" ||
      !formUrl.pathname.startsWith("/form/") ||
      formUrl.pathname === "/form/" ||
      formUrl.username || formUrl.password ||
      formUrl.hash || formUrl.search
    ) {
      throw new Error("Only the production n8n Form Trigger URL is permitted.");
    }
  } catch {
    return Response.json({ error: "Invalid production n8n upload form URL." }, { status: 503, headers });
  }

  return Response.json({ url: formUrl.toString() }, { headers });
}
