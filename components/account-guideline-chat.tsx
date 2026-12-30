"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowUp, BookOpenCheck, FileSearch2, MessageCircleMore,
  Plus, ShieldCheck, Sparkles, LoaderCircle, AlertCircle, Paperclip, FileText, X,
} from "lucide-react";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  failed?: boolean;
  attachmentName?: string;
};

const MAX_CHAT_PDF_SIZE = 8 * 1024 * 1024;

const STARTER_QUESTIONS = [
  "What does Section 3.3 say about monthly consolidated e-Invoices?",
  "When can self-billed e-Invoices be consolidated?",
  "Explain the RM10,000 restriction and the interim relaxation concession.",
];

function newId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : String(Date.now()) + "-" + Math.random().toString(36).slice(2);
}

// Avoid multipart at the website boundary: vinext 1.0 incorrectly routes
// multipart Route Handler requests through the 1 MiB Server Action limit.
// This compact binary frame contains [4-byte metadata length][JSON metadata][PDF bytes].
// The server still forwards standard multipart/form-data to the n8n Chat Trigger.
function encodeChatPdf(file: File, question: string, sessionId: string): Blob {
  const metadata = new TextEncoder().encode(JSON.stringify({
    action: "sendMessage",
    sessionId,
    chatInput: question,
    fileName: file.name,
  }));
  if (metadata.byteLength > 12000) throw new Error("Question or filename is too long.");
  const prefix = new Uint8Array(4);
  new DataView(prefix.buffer).setUint32(0, metadata.byteLength, false);
  return new Blob([prefix, metadata, file], {
    type: "application/vnd.sugi.chat-pdf",
  });
}

function formatInline(text: string) {
  return text.split(/(\*\*[^*]+\*\*)/g).map((part, index) =>
    part.startsWith("**") && part.endsWith("**")
      ? <strong key={index}>{part.slice(2, -2)}</strong>
      : <span key={index}>{part}</span>,
  );
}

function AnswerText({ content }: { content: string }) {
  return (
    <div className="guideline-answer-content">
      {content.split(/\r?\n/).map((line, index) => {
        const trimmed = line.trim();
        if (!trimmed) return <div className="guideline-answer-gap" key={index} />;
        if (/^[-*]\s+/.test(trimmed)) {
          return <div className="guideline-answer-bullet" key={index}><span aria-hidden="true">•</span><p>{formatInline(trimmed.slice(2))}</p></div>;
        }
        if (/^\d+[.)]\s+/.test(trimmed)) {
          return <p className="guideline-answer-line" key={index}>{formatInline(trimmed)}</p>;
        }
        if (/^#{1,4}\s/.test(trimmed)) {
          return <strong className="guideline-answer-heading" key={index}>{formatInline(trimmed.replace(/^#{1,4}\s+/, ""))}</strong>;
        }
        return <p className="guideline-answer-line" key={index}>{formatInline(line)}</p>;
      })}
    </div>
  );
}

export default function AccountGuidelineChat({ isActive = true }: { isActive?: boolean }) {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [serviceError, setServiceError] = useState("");
  const [attachedFile, setAttachedFile] = useState<File | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const sessionRef = useRef<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const panel = messagesRef.current;
    if (!panel || !isActive) return;
    if (messages.length === 0 && !isSending) {
      panel.scrollTop = 0;
      return;
    }
    panel.scrollTo({ top: panel.scrollHeight, behavior: "smooth" });
  }, [messages, isSending, isActive]);

  useEffect(() => () => requestRef.current?.abort(), []);

  function chooseFile(file: File | undefined) {
    if (!file) return;
    if (!/\.pdf$/i.test(file.name) || (file.type && file.type !== "application/pdf")) {
      setServiceError("Only PDF files are supported in chat.");
      return;
    }
    if (file.size === 0 || file.size > MAX_CHAT_PDF_SIZE) {
      setServiceError("Choose a PDF smaller than 8 MB.");
      return;
    }
    setServiceError("");
    setAttachedFile(file);
  }

  function removeFile() {
    setAttachedFile(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  }

  async function sendQuestion(value: string) {
    const question = value.trim() || (attachedFile ? "Please summarize the attached PDF and identify its key points. Cite page numbers only if they are available." : "");
    if (!question || isSending || question.length > 3000) return;
    const currentFile = attachedFile;
    if (!sessionRef.current) sessionRef.current = newId();

    const request = new AbortController();
    requestRef.current = request;
    setDraft("");
    setServiceError("");
    setIsSending(true);
    setMessages((current) => [...current, { id: newId(), role: "user", content: question, attachmentName: currentFile?.name }]);

    try {
      const payload = currentFile ? encodeChatPdf(currentFile, question, sessionRef.current) : null;

      const response = await fetch("/api/account-guideline-chat", {
        method: "POST",
        ...(payload ? {
          headers: { "Content-Type": "application/vnd.sugi.chat-pdf" },
          body: payload,
        } : {
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            action: "sendMessage",
            sessionId: sessionRef.current,
            chatInput: question,
          }),
        }),
        signal: request.signal,
      });

      // Reverse proxies/frameworks may return plain text for HTTP 413, not JSON.
      // Parse safely so staff see a useful explanation rather than "Unexpected token".
      const responseText = await response.text();
      let result: { answer?: string; error?: string };
      try {
        result = JSON.parse(responseText) as { answer?: string; error?: string };
      } catch {
        if (response.status === 413) {
          throw new Error("PDF upload rejected (HTTP 413: Payload Too Large). Check the upload limit on the website or n8n server.");
        }
        throw new Error("The chat server returned HTTP " + response.status + " instead of a valid JSON answer.");
      }
      if (!response.ok) {
        throw new Error(result.error || "Unable to reach the accounting assistant.");
      }
      if (!result.answer?.trim()) {
        throw new Error("The assistant returned an empty answer. Please retry.");
      }
      if (request.signal.aborted) return;
      if (currentFile) {
        setAttachedFile((file) => file === currentFile ? null : file);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
      setMessages((current) => [
        ...current,
        { id: newId(), role: "assistant", content: result.answer || "" },
      ]);
    } catch (error) {
      if (request.signal.aborted) return;
      const message = error instanceof Error ? error.message : "Something went wrong.";
      setServiceError(message);
      setMessages((current) => [
        ...current,
        { id: newId(), role: "assistant", content: message, failed: true },
      ]);
    } finally {
      if (!request.signal.aborted) setIsSending(false);
      if (requestRef.current === request) requestRef.current = null;
    }
  }

  function clearConversation() {
    requestRef.current?.abort();
    requestRef.current = null;
    sessionRef.current = null;
    setIsSending(false);
    setMessages([]);
    setDraft("");
    setServiceError("");
    removeFile();
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void sendQuestion(draft);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      void sendQuestion(draft);
    }
  }

  return (
    <div className={`guideline-page${messages.length > 0 ? " is-chatting" : ""}`}>
      <section className="guideline-hero" aria-label="Account Guideline AI overview" aria-hidden={messages.length > 0}>
        <div className="guideline-hero-copy">
          <span className="guideline-kicker"><Sparkles size={16} /> ACCOUNT KNOWLEDGE WORKSPACE</span>
          <h1>Ask the guideline.<br /><span>Find the answer.</span></h1>
          <p>Search your uploaded accounting references in plain language, with sections and page citations to help verify every answer.</p>
        </div>
        <div className="guideline-hero-art" aria-hidden="true">
          <div className="guideline-art-ring" />
          <div className="guideline-art-card"><BookOpenCheck size={36} /><span>Source-backed guidance</span><small>Accounting knowledge</small></div>
        </div>
      </section>

      <div className="guideline-layout">
        <aside className="guideline-help">
          <div className="guideline-help-heading">
            <span>GET STARTED</span>
            <h2>Popular questions</h2>
            <p>Choose a question or write your own.</p>
          </div>
          <div className="guideline-prompts">
            {STARTER_QUESTIONS.map((example, index) => (
              <button key={example} type="button" onClick={() => void sendQuestion(example)} disabled={isSending}>
                <span className="guideline-prompt-number">0{index + 1}</span>
                <span>{example}</span>
                <ArrowUp size={15} className="guideline-prompt-arrow" />
              </button>
            ))}
          </div>
          <div className="guideline-reference-note">
            <FileSearch2 size={21} />
            <strong>Check the citation</strong>
            <p>AI responses are guidance, not a substitute for verifying the cited regulation or the latest applicable version.</p>
          </div>
        </aside>

        <section className="guideline-chat" aria-label="Account Guideline chatbot">
          <header className="guideline-chat-header">
            <div className="guideline-assistant-avatar"><MessageCircleMore size={21} /></div>
            <div className="guideline-assistant-title"><strong>SUGI Account AI</strong><span>Accounting guideline assistant</span></div>
            <span className="guideline-preview-tag">Local beta</span>
            <button className="guideline-new-chat" type="button" onClick={clearConversation}><Plus size={16} /> New chat</button>
          </header>

          <div ref={messagesRef} className="guideline-chat-messages" role="log" aria-live="polite" aria-label="Chat messages">
            {messages.length === 0 && (
              <div className="guideline-chat-welcome">
                <div className="guideline-welcome-icon"><Sparkles size={30} /></div>
                <h2>How can I help today?</h2>
                <p>Ask about accounting guidelines, regulatory thresholds, exceptions or practical scenarios. Answers are generated from the connected n8n knowledge workflow when available.</p>
                <div className="guideline-welcome-hint"><ShieldCheck size={15} /> Verify each response against its cited sections, source versions and page numbers.</div>
              </div>
            )}
            {messages.map((message) => (
              <div className={"guideline-message guideline-message-" + message.role} key={message.id}>
                {message.role === "assistant" && <span className="guideline-message-avatar"><BookOpenCheck size={17} /></span>}
                <div className={"guideline-bubble" + (message.failed ? " is-error" : "")}>
                  {message.attachmentName && <span className="guideline-sent-attachment"><FileText size={15} />{message.attachmentName}</span>}
                  {message.role === "assistant"
                    ? <AnswerText content={message.content} />
                    : <p>{message.content}</p>}
                </div>
              </div>
            ))}
            {isSending && (
              <div className="guideline-message guideline-message-assistant">
                <span className="guideline-message-avatar"><BookOpenCheck size={17} /></span>
                <div className="guideline-thinking"><LoaderCircle size={16} className="animate-spin" /> Searching guidelines and preparing the answer…</div>
              </div>
            )}
          </div>

          <div className="guideline-composer-wrap">
            {serviceError && <p className="guideline-service-error" role="alert"><AlertCircle size={15} /> {serviceError}</p>}
            {attachedFile && (
              <div className="guideline-attachment-chip" role="status">
                <FileText size={18} />
                <span title={attachedFile.name}>{attachedFile.name} <small>({(attachedFile.size / 1024 / 1024).toFixed(2)} MB · not indexed)</small></span>
                <button type="button" onClick={removeFile} disabled={isSending} aria-label="Remove attached PDF"><X size={17} /></button>
              </div>
            )}
            <form className="guideline-composer" onSubmit={submit}>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/pdf,.pdf"
                className="sr-only"
                aria-label="Attach PDF to this question"
                onChange={(event) => chooseFile(event.currentTarget.files?.[0])}
                disabled={isSending}
              />
              <button type="button" className="guideline-attach-button" onClick={() => fileInputRef.current?.click()} aria-label="Attach PDF" title="Attach PDF (maximum 8 MB)" disabled={isSending}><Paperclip size={19} /></button>
              <label className="sr-only" htmlFor="guideline-question">Ask an accounting guideline question</label>
              <textarea
                id="guideline-question"
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                onKeyDown={handleKeyDown}
                placeholder="Ask about an accounting guideline..."
                rows={2}
                maxLength={3000}
                disabled={isSending}
              />
              <button type="submit" className="guideline-send" aria-label="Send question" disabled={(!draft.trim() && !attachedFile) || isSending}>
                {isSending ? <LoaderCircle size={19} className="animate-spin" /> : <ArrowUp size={20} />}
              </button>
            </form>
            <p className="guideline-composer-note">Attach one PDF (up to 8 MB) · Not added to the guideline database · n8n extraction required</p>
          </div>
        </section>
      </div>
    </div>
  );
}
