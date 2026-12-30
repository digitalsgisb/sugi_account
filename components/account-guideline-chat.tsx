"use client";

import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import {
  ArrowUp, BookOpenCheck, FileSearch2, MessageCircleMore,
  Plus, ShieldCheck, Sparkles, LoaderCircle, AlertCircle,
} from "lucide-react";

type ChatMessage = {
  id: string;
  role: "user" | "assistant";
  content: string;
  failed?: boolean;
};

// Frontend-only phase. The API remains disconnected until server-side auth is ready.
const FRONTEND_PREVIEW_ONLY = true;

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

export default function AccountGuidelineChat() {
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [serviceError, setServiceError] = useState("");
  const sessionRef = useRef<string | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const messagesRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const panel = messagesRef.current;
    if (!panel) return;
    if (messages.length === 0 && !isSending) {
      panel.scrollTop = 0;
      return;
    }
    panel.scrollTo({ top: panel.scrollHeight, behavior: "smooth" });
  }, [messages, isSending]);

  useEffect(() => () => requestRef.current?.abort(), []);

  async function sendQuestion(value: string) {
    const question = value.trim();
    if (!question || isSending || question.length > 3000) return;
    if (!sessionRef.current) sessionRef.current = newId();

    const request = new AbortController();
    requestRef.current = request;
    setDraft("");
    setServiceError("");
    setIsSending(true);
    setMessages((current) => [...current, { id: newId(), role: "user", content: question }]);

    if (FRONTEND_PREVIEW_ONLY) {
      setMessages((current) => [
        ...current,
        {
          id: newId(),
          role: "assistant",
          content: "Frontend preview only. This is where the Accounting Guideline AI answer, source filename, section and page citations will appear after a secure n8n connection is enabled. Your question was not sent to n8n or saved in the knowledge database.",
        },
      ]);
      requestRef.current = null;
      setIsSending(false);
      return;
    }

    try {
      const response = await fetch("/api/account-guideline-chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sendMessage",
          sessionId: sessionRef.current,
          chatInput: question,
        }),
        signal: request.signal,
      });

      const result: { answer?: string; error?: string } = await response.json();
      if (!response.ok) {
        throw new Error(result.error || "Unable to reach the accounting assistant.");
      }
      if (!result.answer?.trim()) {
        throw new Error("The assistant returned an empty answer. Please retry.");
      }
      if (request.signal.aborted) return;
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
            {FRONTEND_PREVIEW_ONLY && <span className="guideline-preview-tag">UI preview</span>}
            <button className="guideline-new-chat" type="button" onClick={clearConversation}><Plus size={16} /> New chat</button>
          </header>

          <div ref={messagesRef} className="guideline-chat-messages" role="log" aria-live="polite" aria-label="Chat messages">
            {messages.length === 0 && (
              <div className="guideline-chat-welcome">
                <div className="guideline-welcome-icon"><Sparkles size={30} /></div>
                <h2>How can I help today?</h2>
                <p>Explore the interface for accounting guidelines, regulatory thresholds and exemptions. Live document-grounded answers will be connected in the next phase.</p>
                <div className="guideline-welcome-hint"><ShieldCheck size={15} /> The real assistant will show document references and page citations.</div>
              </div>
            )}
            {messages.map((message) => (
              <div className={"guideline-message guideline-message-" + message.role} key={message.id}>
                {message.role === "assistant" && <span className="guideline-message-avatar"><BookOpenCheck size={17} /></span>}
                <div className={"guideline-bubble" + (message.failed ? " is-error" : "")}>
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
            <form className="guideline-composer" onSubmit={submit}>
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
              <button type="submit" className="guideline-send" aria-label="Send question" disabled={!draft.trim() || isSending}>
                {isSending ? <LoaderCircle size={19} className="animate-spin" /> : <ArrowUp size={20} />}
              </button>
            </form>
            <p className="guideline-composer-note">Frontend preview · Nothing is sent to n8n · Enter to send</p>
          </div>
        </section>
      </div>
    </div>
  );
}
