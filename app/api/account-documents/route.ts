import { env } from "cloudflare:workers";

type ReviewStatus = "indexed" | "review" | "reviewed" | "superseded";
const validStatuses = new Set<ReviewStatus>(["review", "reviewed", "superseded"]);
const conf = env as unknown as Record<string, unknown>;
const json = (body: unknown, status = 200) => Response.json(body, {
  status,
  headers: { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" },
});

function allowed(request: Request) {
  const host = new URL(request.url).hostname;
  return process.env.NODE_ENV === "development"
    && (host === "localhost" || host === "127.0.0.1")
    && conf.ACCOUNT_GUIDELINE_LOCAL_DEV_ENABLED === "true";
}

function webhook(key: string): URL | null {
  const raw = conf[key];
  if (typeof raw !== "string" || !raw.trim()) return null;
  try {
    const url = new URL(raw.trim());
    if (
      url.protocol !== "https:" || url.hostname !== "n8n.sugidigital.org"
      || !url.pathname.startsWith("/webhook/") || url.pathname === "/webhook/"
      || url.username || url.password || url.search || url.hash
    ) return null;
    return url;
  } catch {
    return null;
  }
}

function credentials() {
  const user = conf.ACCOUNT_GUIDELINE_N8N_DOCUMENT_USER;
  const pass = conf.ACCOUNT_GUIDELINE_N8N_DOCUMENT_PASSWORD;
  if (typeof user !== "string" || !user || typeof pass !== "string" || !pass) return null;
  return "Basic " + btoa(user + ":" + pass);
}

function clean(value: unknown, max = 250) {
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function GET(request: Request) {
  if (!allowed(request)) return json({ error: "Document management is unavailable without verified access." }, 403);
  const url = webhook("ACCOUNT_GUIDELINE_N8N_DOCUMENT_LIST_URL");
  const auth = credentials();
  if (!url || !auth) return json({
    error: "Document inventory is not connected. Configure the n8n list webhook and credentials in .dev.vars.",
    code: "NOT_CONFIGURED",
  }, 503);

  try {
    const upstream = await fetch(url.toString(), {
      method: "GET", headers: { Authorization: auth, Accept: "application/json" },
      redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15000),
    });
    if (!upstream.ok) return json({
      error: "Document inventory service returned HTTP " + upstream.status + ". Check the n8n execution.",
    }, 502);
    const data: unknown = await upstream.json();
    // n8n Respond-to-Webhook may return an array directly or an object with documents.
    const list = Array.isArray(data) ? data
      : data && typeof data === "object" && "documents" in data
        ? (data as { documents?: unknown }).documents : null;
    if (!Array.isArray(list)) return json({ error: "Unexpected document inventory response from n8n." }, 502);

    const documents = list.slice(0, 1000).filter((item): item is Record<string, unknown> =>
      Boolean(item && typeof item === "object" && !Array.isArray(item))
    ).map((item) => {
      const status = clean(item.review_status, 30);
      return {
        filename: clean(item.filename),
        chunks: Math.max(0, Number(item.chunks) || 0),
        pages: Math.max(0, Number(item.pages) || 0),
        version: clean(item.version, 50),
        family: clean(item.family, 90),
        authority: clean(item.authority, 70),
        reviewStatus: (["indexed", "review", "reviewed", "superseded"].includes(status)
          ? status : "indexed") as ReviewStatus,
        reviewedAt: clean(item.reviewed_at, 60),
        reviewNote: clean(item.review_note, 500),
        supersededBy: clean(item.superseded_by),
      };
    }).filter((item) => item.filename.length > 0);
    return json({ documents, reviewEnabled: Boolean(webhook("ACCOUNT_GUIDELINE_N8N_DOCUMENT_REVIEW_URL")) });
  } catch {
    return json({ error: "Could not retrieve the document inventory from n8n." }, 502);
  }
}

export async function POST(request: Request) {
  if (!allowed(request)) return json({ error: "Document management requires verified access." }, 403);
  const url = webhook("ACCOUNT_GUIDELINE_N8N_DOCUMENT_REVIEW_URL");
  const auth = credentials();
  if (!url || !auth) return json({ error: "Document review actions are not configured." }, 503);

  const length = Number(request.headers.get("content-length") || 0);
  if (length > 5000) return json({ error: "Review request is too large." }, 413);
  let body: Record<string, unknown>;
  try {
    body = await request.json() as Record<string, unknown>;
  } catch {
    return json({ error: "Invalid review request." }, 400);
  }
  const filename = clean(body.filename, 250);
  const status = clean(body.reviewStatus, 30) as ReviewStatus;
  const note = clean(body.note, 500);
  const supersededBy = clean(body.supersededBy, 250);
  if (
    !filename || filename !== body.filename || !validStatuses.has(status)
    || (typeof body.note === "string" && body.note.length > 500)
    || (status === "superseded" && (!supersededBy || supersededBy === filename))
    || (status !== "superseded" && supersededBy)
  ) return json({ error: "Invalid document review fields." }, 400);

  try {
    const upstream = await fetch(url.toString(), {
      method: "POST",
      headers: { Authorization: auth, Accept: "application/json", "Content-Type": "application/json" },
      body: JSON.stringify({ filename, reviewStatus: status, note, supersededBy }),
      redirect: "manual", cache: "no-store", signal: AbortSignal.timeout(15000),
    });
    if (!upstream.ok) return json({
      error: "n8n did not save the document review (HTTP " + upstream.status + ").",
    }, 502);
    const result: unknown = await upstream.json();
    // Require an explicit success acknowledgement; never claim a save merely from HTTP 200.
    const ok = result && typeof result === "object" && !Array.isArray(result)
      && (result as { success?: unknown }).success === true;
    if (!ok) return json({ error: "n8n did not confirm the review was saved." }, 502);
    return json({ success: true });
  } catch {
    return json({ error: "Could not save the review to n8n." }, 502);
  }
}
