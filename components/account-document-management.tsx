"use client";

import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import {
  AlertCircle, ArrowUpRight, BookOpenCheck, CheckCircle2, Clock3,
  FileText, Filter, FolderOpen, LoaderCircle, RefreshCcw,
  Search, ShieldAlert, ShieldCheck, UploadCloud, X,
} from "lucide-react";

type ReviewStatus = "indexed" | "review" | "reviewed" | "superseded";
type DocumentRecord = {
  filename: string;
  chunks: number;
  pages: number;
  version: string;
  family: string;
  authority: string;
  reviewStatus: ReviewStatus;
  reviewedAt: string;
  reviewNote: string;
  supersededBy: string;
};
type DocumentResponse = { documents?: DocumentRecord[]; reviewEnabled?: boolean; error?: string };
type ViewFilter = "all" | "older" | "review" | "reviewed";

const statusName: Record<ReviewStatus, string> = {
  indexed: "Indexed · not reviewed",
  review: "Review required",
  reviewed: "Reviewed",
  superseded: "Superseded",
};

function compareVersions(a: string, b: string) {
  const aa = a.match(/\d+/g)?.map(Number) || [];
  const bb = b.match(/\d+/g)?.map(Number) || [];
  for (let i = 0; i < Math.max(aa.length, bb.length); i += 1) {
    const delta = (aa[i] || 0) - (bb[i] || 0);
    if (delta) return delta;
  }
  return 0;
}
function normalizedGroup(doc: DocumentRecord) {
  return doc.family.trim().toLowerCase() || ("file:" + doc.filename.toLowerCase());
}

export default function AccountDocumentManagement() {
  const [docs, setDocs] = useState<DocumentRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [success, setSuccess] = useState("");
  const [reviewEnabled, setReviewEnabled] = useState(false);
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ViewFilter>("all");
  const [selectedFile, setSelectedFile] = useState("");
  const [reviewStatus, setReviewStatus] = useState<"review" | "reviewed" | "superseded">("review");
  const [reviewNote, setReviewNote] = useState("");
  const [supersededBy, setSupersededBy] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadUrl, setUploadUrl] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/account-documents", { cache: "no-store" });
      const result = await response.json() as DocumentResponse;
      if (!response.ok || !Array.isArray(result.documents)) {
        throw new Error(result.error || "Document inventory is unavailable.");
      }
      setDocs(result.documents);
      setReviewEnabled(Boolean(result.reviewEnabled));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to load documents.");
      setReviewEnabled(false);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    fetch("/api/account-guideline-upload-link", { cache: "no-store" })
      .then(async (res) => res.ok ? res.json() as Promise<{ url?: string }> : null)
      .then((obj) => { if (typeof obj?.url === "string") setUploadUrl(obj.url); })
      .catch(() => { /* Upload form is not configured. */ });
  }, [refresh]);

  const latestByGroup = useMemo(() => {
    const map = new Map<string, string>();
    for (const doc of docs) {
      if (!doc.version) continue;
      const key = normalizedGroup(doc);
      const existing = map.get(key);
      if (!existing || compareVersions(doc.version, existing) > 0) map.set(key, doc.version);
    }
    return map;
  }, [docs]);

  const isOlderIndexed = useCallback((doc: DocumentRecord) => {
    const latest = latestByGroup.get(normalizedGroup(doc));
    return Boolean(latest && doc.version && compareVersions(doc.version, latest) < 0);
  }, [latestByGroup]);

  const filtered = useMemo(() => {
    const term = query.trim().toLowerCase();
    return docs.filter((doc) => {
      const searchable = [doc.filename, doc.family, doc.authority, doc.version].join(" ").toLowerCase();
      if (term && !searchable.includes(term)) return false;
      if (filter === "older") return isOlderIndexed(doc);
      if (filter === "review") return doc.reviewStatus === "review" || doc.reviewStatus === "superseded";
      if (filter === "reviewed") return doc.reviewStatus === "reviewed";
      return true;
    }).sort((a,b) => a.filename.localeCompare(b.filename));
  }, [docs, query, filter, isOlderIndexed]);

  const selected = docs.find((doc) => doc.filename === selectedFile) ?? null;
  const newerDocuments = selected ? docs.filter((doc) =>
    doc.filename !== selected.filename &&
    normalizedGroup(doc) === normalizedGroup(selected) &&
    (!selected.version || !doc.version || compareVersions(doc.version, selected.version) > 0)
  ) : [];

  function selectDocument(doc: DocumentRecord) {
    setSelectedFile(doc.filename);
    setReviewStatus(doc.reviewStatus === "indexed" ? "review" : doc.reviewStatus);
    setReviewNote(doc.reviewNote);
    setSupersededBy(doc.supersededBy);
    setActionError("");
    setSuccess("");
  }

  async function saveReview(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected || !reviewEnabled || saving) return;
    if (reviewStatus === "superseded" && !supersededBy) {
      setActionError("Choose the indexed replacement document first.");
      return;
    }
    const confirmation = reviewStatus === "superseded"
      ? "Mark this document as superseded? This changes review metadata ONLY; it does NOT remove the PDF from AI searches."
      : "Save this document review status? The chatbot retrieval rules will not change.";
    if (!window.confirm(confirmation)) return;
    setSaving(true);
    setActionError("");
    setSuccess("");
    try {
      const response = await fetch("/api/account-documents", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          filename: selected.filename, reviewStatus,
          note: reviewNote, supersededBy: reviewStatus === "superseded" ? supersededBy : "",
        }),
      });
      const result = await response.json() as { success?: boolean; error?: string };
      if (!response.ok || result.success !== true) throw new Error(result.error || "n8n did not confirm the update.");
      setSuccess("Review status saved. It does not exclude this document from the AI index.");
      await refresh();
    } catch (cause) {
      setActionError(cause instanceof Error ? cause.message : "Could not save review.");
    } finally {
      setSaving(false);
    }
  }

  function confirmUpload(event: React.MouseEvent<HTMLAnchorElement>) {
    if (!uploadUrl) {
      event.preventDefault();
      setError("Upload form is not configured. Add its production URL to .dev.vars.");
      return;
    }
    if (!window.confirm("The PDF will be indexed permanently and searchable by other Accounts staff. Upload approved documents only. Open the n8n form?")) {
      event.preventDefault();
    }
  }

  const potentiallyOlder = docs.filter(isOlderIndexed).length;
  const reviewCount = docs.filter((doc) => doc.reviewStatus === "review" || doc.reviewStatus === "superseded").length;
  const totalPages = docs.reduce((sum, doc) => sum + doc.pages, 0);
  return (
    <main className="document-manager">
      <section className="document-manager-hero">
        <div>
          <span className="document-manager-eyebrow"><BookOpenCheck size={17}/> KNOWLEDGE LIBRARY</span>
          <h1>Document management</h1>
          <p>Review the accounting references indexed for SUGI Account AI, track versions and flag documents needing attention.</p>
        </div>
        <a className="document-manager-upload" href={uploadUrl || "#"} onClick={confirmUpload} target="_blank" rel="noopener noreferrer">
          <UploadCloud size={18}/> Upload guideline <ArrowUpRight size={15}/>
        </a>
      </section>

      <section className="document-manager-stats" aria-label="Library statistics">
        <div><span>Indexed documents</span><strong>{error ? "—" : docs.length}</strong><small>Unique filenames in PGVector</small></div>
        <div><span>Pages indexed</span><strong>{error ? "—" : totalPages.toLocaleString()}</strong><small>Distinct PDF page references</small></div>
        <div><span>Possible older versions</span><strong>{error ? "—" : potentiallyOlder}</strong><small>Compared with indexed versions only</small></div>
        <div><span>Review flags</span><strong>{error ? "—" : reviewCount}</strong><small>Stored metadata, when connected</small></div>
      </section>

      <section className="document-manager-caution">
        <ShieldAlert size={18}/>
        <span>Version comparisons are against <strong>your uploaded library</strong>, not current government publications. Review flags do not remove documents from chatbot retrieval.</span>
      </section>

      <section className="document-manager-workspace">
        <div className="document-manager-main">
          <div className="document-manager-toolbar">
            <div className="document-manager-search"><Search size={17}/><input aria-label="Search indexed documents" placeholder="Search filename, authority or version" value={query} onChange={(e) => setQuery(e.target.value)}/></div>
            <button type="button" className="document-manager-refresh" onClick={() => void refresh()} disabled={loading}><RefreshCcw size={16} className={loading ? "animate-spin" : ""}/> Refresh</button>
          </div>
          <div className="document-manager-filters" aria-label="Filter documents">
            {([
              ["all","All files"],["older","Older indexed"],["review","Needs attention"],["reviewed","Reviewed"],
            ] as const).map(([value,label]) => (
              <button key={value} type="button" className={filter === value ? "is-active" : ""} onClick={() => setFilter(value)}><Filter size={13}/>{label}</button>
            ))}
          </div>
          {error ? (
            <div className="document-manager-empty"><AlertCircle size={28}/><h2>Inventory connection required</h2><p>{error}</p><p>Configure the read-only n8n inventory webhook to display actual uploaded documents.</p></div>
          ) : loading ? (
            <div className="document-manager-empty"><LoaderCircle size={27} className="animate-spin"/><h2>Loading document inventory</h2></div>
          ) : filtered.length === 0 ? (
            <div className="document-manager-empty"><FolderOpen size={28}/><h2>No matching documents</h2><p>{docs.length ? "Try another search or filter." : "No documents returned by the inventory service."}</p></div>
          ) : (
            <div className="document-manager-table-wrap">
              <table className="document-manager-table">
                <thead><tr><th>Document</th><th>Version</th><th>Pages</th><th>Review status</th></tr></thead>
                <tbody>
                  {filtered.map((doc) => (
                    <tr key={doc.filename} className={selectedFile === doc.filename ? "is-selected" : ""}>
                      <td>
                        <button type="button" className="document-manager-file" onClick={() => selectDocument(doc)}>
                          <FileText size={19}/>
                          <span><strong>{doc.filename}</strong><small>{doc.authority || "Authority not classified"} · {doc.chunks.toLocaleString()} chunks</small></span>
                        </button>
                      </td>
                      <td><div className="document-manager-version"><strong>{doc.version || "Unspecified"}</strong>{isOlderIndexed(doc) && <small>Older indexed version</small>}</div></td>
                      <td className="document-manager-numeric">{doc.pages || "—"}</td>
                      <td><span className={"document-manager-status status-" + doc.reviewStatus}>{statusName[doc.reviewStatus]}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <aside className="document-manager-detail">
          {!selected ? (
            <div className="document-manager-detail-empty"><FileText size={28}/><h2>Document details</h2><p>Select a file to inspect its version and review controls.</p></div>
          ) : (
            <>
              <div className="document-manager-detail-title">
                <span>DOCUMENT REVIEW</span>
                <button type="button" aria-label="Close document details" onClick={() => setSelectedFile("")}><X size={17}/></button>
              </div>
              <h2 className="document-manager-selected-filename">{selected.filename}</h2>
              <dl className="document-manager-facts">
                <div><dt>Authority</dt><dd>{selected.authority || "Unclassified"}</dd></div>
                <div><dt>Version detected</dt><dd>{selected.version || "Not available"}</dd></div>
                <div><dt>Indexed pages</dt><dd>{selected.pages || "Unknown"}</dd></div>
                <div><dt>Text chunks</dt><dd>{selected.chunks}</dd></div>
                <div><dt>Library comparison</dt><dd>{isOlderIndexed(selected) ? "Older than another indexed version" : selected.version ? "No newer indexed version detected" : "Version unknown"}</dd></div>
              </dl>
              <div className="document-manager-review-box">
                <div><ShieldCheck size={18}/><strong>Review status</strong></div>
                {selected.reviewedAt && <p>Last updated: {selected.reviewedAt}</p>}
                <form onSubmit={(event) => void saveReview(event)}>
                  <label htmlFor="doc-review-status">Classification</label>
                  <select id="doc-review-status" value={reviewStatus} onChange={(e) => {setReviewStatus(e.target.value as "review" | "reviewed" | "superseded"); setActionError(""); }} disabled={!reviewEnabled || saving}>
                    <option value="review">Needs review</option>
                    <option value="reviewed">Reviewed</option>
                    <option value="superseded">Superseded by newer file</option>
                  </select>
                  {reviewStatus === "superseded" && (
                    <>
                      <label htmlFor="doc-superseded-by">Replacement document</label>
                      <select id="doc-superseded-by" value={supersededBy} onChange={(e) => setSupersededBy(e.target.value)} disabled={!reviewEnabled || saving}>
                        <option value="">Choose newer indexed document</option>
                        {newerDocuments.map((doc) => <option key={doc.filename} value={doc.filename}>{doc.filename}</option>)}
                      </select>
                    </>
                  )}
                  <label htmlFor="doc-review-note">Review note</label>
                  <textarea id="doc-review-note" value={reviewNote} maxLength={500} onChange={(e) => setReviewNote(e.target.value)} rows={3} placeholder="Reason, reference or reviewer note" disabled={!reviewEnabled || saving}/>
                  {actionError && <p className="document-manager-action-error" role="alert">{actionError}</p>}
                  {success && <p className="document-manager-action-success" role="status">{success}</p>}
                  <button type="submit" className="document-manager-save" disabled={!reviewEnabled || saving}>{saving ? "Saving..." : "Save review status"}</button>
                  {!reviewEnabled && <p className="document-manager-review-hint"><Clock3 size={14}/> Review controls will unlock after the protected n8n review endpoint is configured.</p>}
                  <p className="document-manager-review-hint">Review-only metadata. This does not delete the document or stop SQL/PGVector from retrieving it.</p>
                </form>
              </div>
            </>
          )}
        </aside>
      </section>
    </main>
  );
}
