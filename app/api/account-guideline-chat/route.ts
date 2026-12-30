import { env } from "cloudflare:workers";

type ChatRequest = {
  action?: unknown;
  sessionId?: unknown;
  chatInput?: unknown;
};

type N8nResponse = Record<string, unknown> | unknown[] | string;

function json(data: Record<string, unknown>, status = 200) {
  return Response.json(data, {
    status,
    headers: {
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

function getSetting(name: string): string {
  const value = (env as unknown as Record<string, unknown>)[name];
  return typeof value === "string" ? value.trim() : "";
}

function extractAnswer(value: N8nResponse): string | null {
  const candidate = Array.isArray(value) ? value[0] : value;
  if (typeof candidate === "string") return candidate.trim() || null;
  if (!candidate || typeof candidate !== "object") return null;
  const item = candidate as Record<string, unknown>;
  for (const key of ["output", "text", "answer", "response"]) {
    const text = item[key];
    if (typeof text === "string" && text.trim()) return text.trim();
  }
  return null;
}

export async function POST(request: Request) {
  // The site's current password is only a demo. It is NOT real authentication.
  // Fail closed outside explicitly enabled local development.
  const requestUrl = new URL(request.url);
  const localHost = ["localhost", "127.0.0.1"].includes(requestUrl.hostname);
  const sameOrigin = request.headers.get("origin") === requestUrl.origin;
  const localDevEnabled = getSetting("ACCOUNT_GUIDELINE_LOCAL_DEV_ENABLED") === "true";
  if (process.env.NODE_ENV !== "development" || !localDevEnabled || !localHost || !sameOrigin) {
    return json({ error: "Chat is not enabled for this environment. Employee authentication must be configured before production access." }, 403);
  }

  const chatUrl = getSetting("ACCOUNT_GUIDELINE_N8N_CHAT_URL");
  let webhook: URL;
  try {
    webhook = new URL(chatUrl);
    if (webhook.protocol !== "https:" || webhook.username || webhook.password || webhook.hash) {
      throw new Error("Unsupported webhook URL");
    }
    if (!webhook.pathname.includes("/webhook/") || !webhook.pathname.endsWith("/chat")) {
      throw new Error("Expected n8n Chat Trigger production URL");
    }
  } catch {
    return json({ error: "n8n Chat URL is not configured. Set ACCOUNT_GUIDELINE_N8N_CHAT_URL in .dev.vars." }, 503);
  }

  const contentType = (request.headers.get("content-type") || "").split(";")[0].trim().toLowerCase();
  const isMultipart = contentType === "multipart/form-data";
  const isChatPdf = contentType === "application/vnd.sugi.chat-pdf";
  if (!isMultipart && !isChatPdf && contentType !== "application/json") {
    return json({ error: "Unsupported chat request format." }, 415);
  }
  const size = Number(request.headers.get("content-length") || "0");
  const maxPdfSize = 8 * 1024 * 1024;
  const maxRequestSize = (isMultipart || isChatPdf) ? maxPdfSize + 16384 : 12000;
  if (size > maxRequestSize) {
    return json({ error: "PDF or request exceeds the allowed size." }, 413);
  }

  let body: ChatRequest;
  let attachedPdf: File | null = null;
  try {
    if (isChatPdf) {
      // One-hop binary frame avoids a vinext v1.0 multipart Route Handler bug.
      // Four-byte big-endian JSON length, JSON metadata, then the original PDF.
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (bytes.byteLength > maxRequestSize) {
        return json({ error: "PDF or request exceeds the allowed size." }, 413);
      }
      if (bytes.byteLength < 9) return json({ error: "Incomplete PDF upload." }, 400);
      const metaLength = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength).getUint32(0, false);
      if (metaLength < 2 || metaLength > 12000 || bytes.byteLength < 4 + metaLength + 5) {
        return json({ error: "Invalid PDF upload metadata." }, 400);
      }
      const meta = JSON.parse(new TextDecoder("utf-8", { fatal: true })
        .decode(bytes.subarray(4, 4 + metaLength))) as Record<string, unknown>;
      const filename = typeof meta.fileName === "string" ? meta.fileName : "";
      attachedPdf = new File([bytes.slice(4 + metaLength)], filename, { type: "application/pdf" });
      body = {
        action: meta.action,
        sessionId: meta.sessionId,
        chatInput: meta.chatInput,
      };
    } else if (isMultipart) {
      const form = await request.formData();
      const attachments = form.getAll("files");
      if (attachments.length !== 1 || !(attachments[0] instanceof File)) {
        return json({ error: "Attach exactly one PDF at a time." }, 400);
      }
      attachedPdf = attachments[0] as File;
      body = {
        action: form.get("action"),
        sessionId: form.get("sessionId"),
        chatInput: form.get("chatInput"),
      };
    } else {
      body = (await request.json()) as ChatRequest;
    }
  } catch {
    return json({ error: "Could not read the question or PDF attachment." }, 400);
  }

  if (attachedPdf) {
    if (
      attachedPdf.size === 0 ||
      attachedPdf.size > maxPdfSize ||
      !/\.pdf$/i.test(attachedPdf.name) ||
      (attachedPdf.type && attachedPdf.type !== "application/pdf")
    ) {
      return json({ error: "Only PDF documents up to 8 MB are accepted." }, 400);
    }
    const signature = new Uint8Array(await attachedPdf.slice(0, 5).arrayBuffer());
    if (String.fromCharCode(...signature) !== "%PDF-") {
      return json({ error: "The attachment is not a valid PDF header." }, 400);
    }
    if (getSetting("ACCOUNT_GUIDELINE_N8N_PDF_ENABLED") !== "true") {
      return json({ error: "PDF analysis is not enabled yet. First validate the n8n file extraction branch." }, 503);
    }
  }

  if (
    !body ||
    body.action !== "sendMessage" ||
    typeof body.chatInput !== "string" ||
    !body.chatInput.trim() ||
    body.chatInput.length > 3000 ||
    typeof body.sessionId !== "string" ||
    !/^[a-zA-Z0-9_-]{10,128}$/.test(body.sessionId)
  ) {
    return json({ error: "Invalid chat question or session ID." }, 400);
  }

  const headers: Record<string, string> = {
    Accept: "application/json",
  };
  // Do not set Content-Type manually for multipart; fetch adds its boundary.
  if (!attachedPdf) headers["Content-Type"] = "application/json";
  const username = getSetting("ACCOUNT_GUIDELINE_N8N_BASIC_AUTH_USER");
  const password = getSetting("ACCOUNT_GUIDELINE_N8N_BASIC_AUTH_PASSWORD");
  if (username && password) {
    headers.Authorization = "Basic " + btoa(username + ":" + password);
  }

  try {
    let upstreamBody: string | FormData;
    if (attachedPdf) {
      const multipart = new FormData();
      multipart.set("action", "sendMessage");
      multipart.set("chatInput", (body.chatInput as string).trim());
      multipart.set("sessionId", body.sessionId as string);
      // n8n Chat Trigger reads multipart uploads as json.files[] + binary.data0.
      multipart.append("files", attachedPdf, attachedPdf.name.slice(0, 160));
      upstreamBody = multipart;
    } else {
      upstreamBody = JSON.stringify({
        action: "sendMessage",
        chatInput: (body.chatInput as string).trim(),
        sessionId: body.sessionId,
      });
    }

    const upstream = await fetch(webhook.toString(), {
      method: "POST",
      headers,
      body: upstreamBody,
      signal: AbortSignal.timeout(180_000),
      redirect: "manual",
      cache: "no-store",
    });

    // A 3xx response may indicate a Cloudflare Access or n8n sign-in redirect.
    // Do not follow it or expose its Location header to the browser.
    if (upstream.status >= 300 && upstream.status < 400) {
      return json({ error: "n8n returned HTTP " + upstream.status + " redirect. Check Cloudflare Access, login requirements, or the production Chat URL." }, 502);
    }

    if (!upstream.ok) {
      if (upstream.status === 401 || upstream.status === 403) {
        return json({ error: "n8n rejected the request. Check Chat Trigger authentication." }, 502);
      }
      if (upstream.status === 404) {
        return json({ error: "n8n Chat Trigger was not found. Check the published workflow and production Chat URL." }, 502);
      }
      return json({ error: "n8n returned HTTP " + upstream.status + ". Check the workflow execution log." }, 502);
    }

    const raw = await upstream.text();
    if (/^\s*(?:<!doctype\s+html|<html\b)/i.test(raw)) {
      return json({ error: "n8n returned an HTML page instead of a chat answer. Check login protection and Chat Trigger URL." }, 502);
    }
    let result: N8nResponse;
    try {
      result = JSON.parse(raw) as N8nResponse;
    } catch {
      result = raw;
    }
    const answer = extractAnswer(result);
    if (!answer) {
      return json({ error: "n8n returned no readable answer. Check the final AI Agent output (output or text)." }, 502);
    }
    return json({ answer });
  } catch (error) {
    if (error instanceof Error && error.name === "TimeoutError") {
      return json({ error: "The AI response timed out. Try a shorter question." }, 504);
    }
    // Only report a limited set of safe diagnostic codes; never expose webhook URLs or credentials.
    const cause = error && typeof error === "object" && "cause" in error
      ? (error as { cause?: { code?: unknown } }).cause : undefined;
    const safeCodes = new Set([
      "ENOTFOUND", "EAI_AGAIN", "ECONNREFUSED", "ECONNRESET", "ETIMEDOUT",
      "UND_ERR_CONNECT_TIMEOUT", "UND_ERR_SOCKET", "CERT_HAS_EXPIRED",
      "ERR_TLS_CERT_ALTNAME_INVALID", "SELF_SIGNED_CERT_IN_CHAIN",
    ]);
    const code = typeof cause?.code === "string" && safeCodes.has(cause.code) ? cause.code : null;
    console.error("[Account Guideline AI] n8n proxy connection failed", {
      errorName: error instanceof Error ? error.name : "Unknown",
      errorCode: code ?? "unspecified",
    });
    return json({
      error: "Could not establish a connection to n8n" + (code ? " (" + code + ")" : "") + ". Check network/TLS access to the n8n hostname and the development terminal.",
    }, 502);
  }
}
