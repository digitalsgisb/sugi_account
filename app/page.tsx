"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type FormEvent,
  type RefObject,
} from "react";
import Image from "next/image";
import {
  ArrowRight,
  Building2,
  CalendarDays,
  Check,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  FileInput,
  FileText,
  KeyRound,
  Layers2,
  LoaderCircle,
  LockKeyhole,
  LogOut,
  Mail,
  ReceiptText,
  BookOpenCheck,
  FolderOpen,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  UploadCloud,
  UserRound,
  WandSparkles,
  X,
} from "lucide-react";
import { PDFDocument, rgb } from "pdf-lib";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Progress } from "@/components/ui/progress";
import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarInset,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarProvider,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { Toaster } from "@/components/ui/sonner";
import AccountGuidelineChat from "@/components/account-guideline-chat";
import AccountDocumentManagement from "@/components/account-document-management";

const MAX_FILE_SIZE = 20 * 1024 * 1024;
const DEMO_STAFF_ID = "accounts";
const DEMO_PASSWORD = "digital2026";
const SESSION_STORAGE_KEY = "account-digital-session";
const SESSION_DURATION_MS = 60 * 24 * 60 * 60 * 1000;

type AccountsModelContext = {
  registerTool: (
    tool: {
      name: string;
      title: string;
      description: string;
      inputSchema: Record<string, unknown>;
      annotations: { readOnlyHint: boolean; untrustedContentHint: boolean };
      execute: (input: unknown) => Promise<unknown>;
    },
    options?: { signal?: AbortSignal },
  ) => void | Promise<void>;
};

declare global {
  interface Document {
    modelContext?: AccountsModelContext;
  }
}

function bytesLabel(bytes: number) {
  return `${(bytes / 1024 / 1024).toFixed(2)} MB`;
}

function invoiceNumberFromFilename(name: string) {
  const match = name.match(/(?:STINV|INV)[-_ ]?\d+/i);
  return match?.[0].replace(/_/g, "-").toUpperCase() ?? name.replace(/\.pdf$/i, "");
}

async function combineInvoiceWithErpHeader(customerFile: File, erpFile: File, invoiceNumber: string) {
  const customer = await PDFDocument.load(await customerFile.arrayBuffer());
  const erp = await PDFDocument.load(await erpFile.arrayBuffer());
  if (customer.getPageCount() === 0 || erp.getPageCount() === 0) {
    throw new Error("Both PDFs need at least one page.");
  }

  const output = await PDFDocument.create();
  const erpPage = erp.getPage(0);
  const erpSize = erpPage.getSize();
  const cropHeight = Math.min(166, erpSize.height * 0.24);
  const header = await output.embedPage(erpPage, {
    left: 0,
    bottom: erpSize.height - cropHeight,
    right: erpSize.width,
    top: erpSize.height,
  });

  for (let index = 0; index < customer.getPageCount(); index += 1) {
    const customerPage = customer.getPage(index);
    const customerSize = customerPage.getSize();
    const embeddedCustomer = await output.embedPage(customerPage);
    const page = output.addPage([customerSize.width, customerSize.height]);
    page.drawPage(embeddedCustomer, {
      x: 0,
      y: 0,
      width: customerSize.width,
      height: customerSize.height,
    });

   
    const naturalHeaderHeight = cropHeight * (customerSize.width / erpSize.width);
    const headerHeight = Math.min(naturalHeaderHeight, customerSize.height * 0.205);
    page.drawRectangle({
      x: 0,
      y: customerSize.height - headerHeight,
      width: customerSize.width,
      height: headerHeight,
      color: rgb(1, 1, 1),
    });
    page.drawPage(header, {
      x: 0,
      y: customerSize.height - headerHeight,
      width: customerSize.width,
      height: headerHeight,
    });
  }

  output.setTitle(`${invoiceNumber} - Combined Invoice`);
  output.setAuthor("Sugihara Grand Industries Sdn Bhd");
  output.setSubject("Customer invoice combined with the existing ERP header and QR");
  output.setCreator("Account Digital - Invoice Studio");
  return output.save();
}

type UploadPanelProps = {
  kind: "customer" | "erp";
  title: string;
  description: string;
  file: File | null;
  inputRef: RefObject<HTMLInputElement | null>;
  onFile: (file?: File) => void;
  onRemove: () => void;
};

function UploadPanel({ kind, title, description, file, inputRef, onFile, onRemove }: UploadPanelProps) {
  const [isDragging, setIsDragging] = useState(false);
  const Icon = kind === "customer" ? FileInput : Building2;

  return (
    <div
      className={`source-card ${isDragging ? "is-dragging" : ""} ${file ? "has-file" : ""}`}
      onDragEnter={(event) => { event.preventDefault(); setIsDragging(true); }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={(event) => { event.preventDefault(); setIsDragging(false); }}
      onDrop={(event) => {
        event.preventDefault();
        setIsDragging(false);
        onFile(event.dataTransfer.files[0]);
      }}
    >
      <input
        ref={inputRef}
        type="file"
        accept="application/pdf,.pdf"
        className="sr-only"
        onChange={(event) => onFile(event.target.files?.[0])}
        aria-label={`Choose ${title} PDF`}
      />
      {file ? (
        <div className="source-ready">
          <div className="source-icon"><FileText className="size-6" /></div>
          <div className="min-w-0 flex-1">
            <span className="source-label">{kind === "customer" ? "Customer invoice" : "ERP header source"}</span>
            <strong>{file.name}</strong>
            <small>{bytesLabel(file.size)} · PDF ready</small>
          </div>
          <button className="remove-file" onClick={onRemove} aria-label={`Remove ${title} PDF`} type="button"><X className="size-4" /></button>
        </div>
      ) : (
        <>
          <div className="source-icon"><Icon className="size-6" /></div>
          <span className="source-label">{kind === "customer" ? "Step 1" : "Step 2"}</span>
          <h2>{title}</h2>
          <p>{description}</p>
          <Button type="button" variant="outline" className="source-button" onClick={() => inputRef.current?.click()}>
            <UploadCloud /> Choose PDF
          </Button>
        </>
      )}
    </div>
  );
}

function BrandLockup({ className = "" }: { className?: string }) {
  return (
    <div className={`brand-lockup ${className}`}>
      <Image className="brand-lockup-mark" src="/sugihara-mark.png" alt="Sugihara Grand Industries logo" width={2000} height={2000} priority />
      <div className="brand-lockup-name"><strong>Account Digital</strong><small>Accounts workspace</small></div>
    </div>
  );
}

function LoginLanding({ onEnter }: { onEnter: (staffId: string) => void }) {
  const [staffId, setStaffId] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (staffId.trim().toLowerCase() !== DEMO_STAFF_ID || password !== DEMO_PASSWORD) {
      toast.error("The demo ID or password is incorrect.");
      return;
    }
    setIsLeaving(true);
    window.setTimeout(() => onEnter(staffId.trim()), 620);
  };

  return (
    <main className={`login-screen ${isLeaving ? "is-leaving" : ""}`}>
      <div className="login-aurora login-aurora-one" />
      <div className="login-aurora login-aurora-two" />
      <div className="login-grid-lines" />
      <section className="login-shell" aria-label="Account Digital sign in">
        <div className="login-story">
          <BrandLockup className="login-brand" />
          <div className="login-story-copy">
            <span className="login-kicker"><Sparkles className="size-4" /> Accounts workspace</span>
            <h1>Accuracy in every document.</h1>
            <p>One focused workspace for preparing official account documents with fewer manual steps.</p>
            <div className="login-capability">
              <span><ShieldCheck className="size-5" /></span>
              <div><strong>Browser-local processing</strong><small>Your invoice files stay on this device.</small></div>
            </div>
          </div>
          <div className="login-trademark">© Digital Transformation Unit</div>
        </div>

        <div className="login-form-panel">
          <BrandLockup className="login-form-brand" />
          <span className="form-overline">Internal workspace</span>
          <h2>Welcome to Account Digital</h2>
          <p className="form-intro">Sign in to continue to the Accounts department workspace.</p>
          <div className="demo-access">
            <div><span>Demo access</span><small>ID: <strong>{DEMO_STAFF_ID}</strong> · Password: <strong>{DEMO_PASSWORD}</strong></small></div>
            <button type="button" onClick={() => { setStaffId(DEMO_STAFF_ID); setPassword(DEMO_PASSWORD); }}>Use demo</button>
          </div>
          <form onSubmit={submit} className="login-form">
            <label htmlFor="staff-id">Staff ID or company email</label>
            <div className="login-field"><Mail className="size-5" /><Input id="staff-id" value={staffId} onChange={(event) => setStaffId(event.target.value)} placeholder="name@sugihara.com.my" autoComplete="username" /></div>
            <label htmlFor="password">Password</label>
            <div className="login-field"><KeyRound className="size-5" /><Input id="password" type={showPassword ? "text" : "password"} value={password} onChange={(event) => setPassword(event.target.value)} placeholder="Enter your password" autoComplete="current-password" /><button className="password-toggle" type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={showPassword ? "Hide password" : "Show password"} aria-pressed={showPassword}>{showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}</button></div>
            <Button type="submit" size="lg" className="login-button" disabled={isLeaving}>
              {isLeaving ? <><LoaderCircle className="size-5 animate-spin" /> Opening workspace</> : <>Continue to Account Digital <ArrowRight className="size-5" /></>}
            </Button>
          </form>
          <div className="login-security-note"><LockKeyhole className="size-4" /><span>Prototype access · this browser stays signed in for 60 days. Sign out to clear it sooner.</span></div>
        </div>
      </section>
      <Toaster position="top-center" richColors closeButton />
    </main>
  );
}

export default function Home() {
  const customerInputRef = useRef<HTMLInputElement>(null);
  const erpInputRef = useRef<HTMLInputElement>(null);
  const [isSessionReady, setIsSessionReady] = useState(false);
  const [activeWorkspace, setActiveWorkspace] = useState<"invoice" | "guideline" | "documents">("invoice");
  const [isSignedIn, setIsSignedIn] = useState(false);
  const [staffName, setStaffName] = useState("Accounts User");
  const [customerFile, setCustomerFile] = useState<File | null>(null);
  const [erpFile, setErpFile] = useState<File | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progress, setProgress] = useState(0);
  const [downloadUrl, setDownloadUrl] = useState<string | null>(null);
  const [outputName, setOutputName] = useState("");

  const invoiceNumber = useMemo(
    () => invoiceNumberFromFilename(customerFile?.name ?? erpFile?.name ?? "STINV-0000000.pdf"),
    [customerFile, erpFile],
  );
  const canCombine = Boolean(customerFile && erpFile && !isProcessing);
  const displayName = useMemo(() => {
    const base = staffName.includes("@") ? staffName.split("@")[0] : staffName;
    return base.replace(/[._-]+/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase());
  }, [staffName]);
  const initials = useMemo(() => displayName.split(/\s+/).map((part) => part[0]).join("").slice(0, 2).toUpperCase(), [displayName]);
  const today = useMemo(() => new Intl.DateTimeFormat("en-MY", { weekday: "short", day: "2-digit", month: "short" }).format(new Date()), []);

  const acceptFile = useCallback((nextFile: File | undefined, target: "customer" | "erp") => {
    if (!nextFile) return;
    if (nextFile.type !== "application/pdf" && !nextFile.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Please choose a PDF invoice.");
      return;
    }
    if (nextFile.size > MAX_FILE_SIZE) {
      toast.error("This PDF is over the 20 MB limit.");
      return;
    }
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setDownloadUrl(null);
    if (target === "customer") setCustomerFile(nextFile);
    else setErpFile(nextFile);
    toast.success(target === "customer" ? "Customer invoice added" : "ERP header source added");
  }, [downloadUrl]);

  const reset = () => {
    if (downloadUrl) URL.revokeObjectURL(downloadUrl);
    setCustomerFile(null);
    setErpFile(null);
    setDownloadUrl(null);
    setProgress(0);
    setOutputName("");
    if (customerInputRef.current) customerInputRef.current.value = "";
    if (erpInputRef.current) erpInputRef.current.value = "";
  };

  const beginSession = (name: string) => {
    setStaffName(name);
    setIsSignedIn(true);
    try {
      window.localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({
        staffName: name,
        expiresAt: Date.now() + SESSION_DURATION_MS,
      }));
    } catch {
      // The workspace still works for the current page when browser storage is unavailable.
    }
  };

  const signOut = () => {
    try {
      window.localStorage.removeItem(SESSION_STORAGE_KEY);
    } catch {
      // Ignore storage restrictions and complete the local sign-out.
    }
    reset();
    setIsSignedIn(false);
  };

  const combine = useCallback(async (throwOnError = false) => {
    if (!customerFile || !erpFile) {
      toast.error("Add both invoice PDFs first.");
      if (throwOnError) throw new Error("Both invoice PDFs are required.");
      return;
    }
    setIsProcessing(true);
    setProgress(14);
    try {
      await new Promise((resolve) => setTimeout(resolve, 240));
      setProgress(42);
      const bytes = await combineInvoiceWithErpHeader(customerFile, erpFile, invoiceNumber);
      setProgress(82);
      await new Promise((resolve) => setTimeout(resolve, 340));
      const blob = new Blob([new Uint8Array(bytes)], { type: "application/pdf" });
      const url = URL.createObjectURL(blob);
      const name = `${invoiceNumber}-combined.pdf`;
      setDownloadUrl(url);
      setOutputName(name);
      setProgress(100);
      toast.success("Combined invoice is ready");
      return { status: "ready", fileName: name, invoiceNumber };
    } catch (error) {
      console.error(error);
      setProgress(0);
      toast.error("We couldn’t combine these PDFs. Please check both files and try again.");
      if (throwOnError) throw error;
    } finally {
      setIsProcessing(false);
    }
  }, [customerFile, erpFile, invoiceNumber]);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SESSION_STORAGE_KEY);
      if (saved) {
        const session = JSON.parse(saved) as { staffName?: unknown; expiresAt?: unknown };
        if (typeof session.staffName === "string" && typeof session.expiresAt === "number" && session.expiresAt > Date.now()) {
          setStaffName(session.staffName);
          setIsSignedIn(true);
        } else {
          window.localStorage.removeItem(SESSION_STORAGE_KEY);
        }
      }
    } catch {
      try { window.localStorage.removeItem(SESSION_STORAGE_KEY); } catch { /* Browser storage is unavailable. */ }
    } finally {
      setIsSessionReady(true);
    }
  }, []);

  useEffect(() => {
    if (!isSignedIn) return;
    const context = document.modelContext;
    if (!context?.registerTool) return;
    const lifecycle = new AbortController();
    void Promise.resolve(context.registerTool({
      name: "create_combined_invoice",
      title: "Create combined invoice",
      description: "Combine the two PDFs already selected in Invoice Studio by transferring the existing ERP header onto the customer invoice.",
      inputSchema: { type: "object", properties: {}, additionalProperties: false },
      annotations: { readOnlyHint: false, untrustedContentHint: false },
      execute: async (input) => {
        if (!input || typeof input !== "object" || Array.isArray(input) || Object.keys(input as Record<string, unknown>).length > 0) {
          throw new Error("This tool does not accept input fields.");
        }
        return combine(true);
      },
    }, { signal: lifecycle.signal })).catch((error) => console.error("Unable to register Invoice Studio tool", error));
    return () => lifecycle.abort();
  }, [combine, isSignedIn]);

  if (!isSessionReady) {
    return <main className="session-loading" aria-label="Restoring Account Digital session"><LoaderCircle className="size-7 animate-spin" /><span>Opening Account Digital</span></main>;
  }

  if (!isSignedIn) {
    return <LoginLanding onEnter={beginSession} />;
  }

  const stageItems = [
    { label: "Customer PDF", detail: customerFile ? "Added" : "Waiting", done: Boolean(customerFile), icon: FileInput },
    { label: "ERP header", detail: erpFile ? "Added" : "Waiting", done: Boolean(erpFile), icon: Building2 },
    { label: "Combined copy", detail: downloadUrl ? "Ready" : "Output", done: Boolean(downloadUrl), icon: Layers2 },
  ];

  return (
    <SidebarProvider style={{ "--sidebar-width": "17rem" } as CSSProperties}>
      <Sidebar className="accounts-sidebar" collapsible="offcanvas">
        <div className="sidebar-glow sidebar-glow-one" />
        <div className="sidebar-glow sidebar-glow-two" />
        <SidebarHeader className="accounts-sidebar-header">
          <BrandLockup className="sidebar-brand" />
        </SidebarHeader>
        <SidebarContent className="accounts-sidebar-content">
          <SidebarGroup>
            <SidebarGroupLabel className="accounts-group-label">Account operations</SidebarGroupLabel>
            <SidebarGroupContent>
              <SidebarMenu>
                <SidebarMenuItem>
                  <SidebarMenuButton isActive={activeWorkspace === "invoice"} onClick={() => setActiveWorkspace("invoice")} size="lg" className={activeWorkspace === "invoice" ? "accounts-nav-active" : "accounts-nav-item"}>
                    <ReceiptText /><span>Invoice Studio</span>{activeWorkspace === "invoice" && <span className="nav-live-dot" />}
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton isActive={activeWorkspace === "guideline"} onClick={() => setActiveWorkspace("guideline")} size="lg" className={activeWorkspace === "guideline" ? "accounts-nav-active" : "accounts-nav-item"}>
                    <BookOpenCheck /><span>Account Guideline AI</span>{activeWorkspace === "guideline" && <span className="nav-live-dot" />}
                  </SidebarMenuButton>
                </SidebarMenuItem>
                <SidebarMenuItem>
                  <SidebarMenuButton isActive={activeWorkspace === "documents"} onClick={() => setActiveWorkspace("documents")} size="lg" className={activeWorkspace === "documents" ? "accounts-nav-active" : "accounts-nav-item"}>
                    <FolderOpen /><span>Document Management</span>{activeWorkspace === "documents" && <span className="nav-live-dot" />}
                  </SidebarMenuButton>
                </SidebarMenuItem>
              </SidebarMenu>
            </SidebarGroupContent>
          </SidebarGroup>
          <div className="sidebar-privacy-card">
            <div className="privacy-orbit"><ShieldCheck className="size-5" /></div>
            <strong>Private processing</strong>
            <p>{activeWorkspace === "invoice" ? "Invoice PDFs are processed locally in your browser." : "Accounting questions use the connected AI service once securely enabled."}</p>
          </div>
        </SidebarContent>
        <SidebarFooter className="accounts-sidebar-footer">
          <div className="system-ready"><span /><div><strong>System ready</strong><small>{activeWorkspace === "invoice" ? "Invoice Studio online" : activeWorkspace === "guideline" ? "Account Guideline AI workspace" : "Document Management workspace"}</small></div></div>
          <div className="dtu-trademark">© Digital Transformation Unit</div>
        </SidebarFooter>
      </Sidebar>

      <SidebarInset className="accounts-inset">
        <header className="app-header">
          <div className="header-leading">
            <SidebarTrigger className="sidebar-toggle" />
            <div className="breadcrumb"><span>Accounts</span><i>/</i><strong>{activeWorkspace === "invoice" ? "Invoice Studio" : activeWorkspace === "guideline" ? "Account Guideline AI" : "Document Management"}</strong></div>
          </div>
          <div className="header-actions">
            <div className="today-chip"><CalendarDays className="size-4" /><span>{today}</span></div>
            <div className="user-chip"><span>{initials}</span><div><strong>{displayName}</strong><small>Accounts department</small></div></div>
            <button className="signout-button" type="button" onClick={signOut}><LogOut className="size-4" /><span>Sign out</span></button>
          </div>
        </header>

        {/* Keep the chat mounted when switching workspaces so its in-memory conversation remains intact. */}
        <div style={{ display: activeWorkspace === "guideline" ? "contents" : "none" }}>
          <AccountGuidelineChat isActive={activeWorkspace === "guideline"} />
        </div>
        {activeWorkspace === "documents" && <AccountDocumentManagement />}
        <div className="dashboard-main" style={{ display: activeWorkspace === "invoice" ? undefined : "none" }}>
          <section className="overview-band">
            <div className="overview-copy">
              <span className="overview-kicker"><WandSparkles className="size-4" /> Live invoice workspace</span>
              <h1>Prepare a combined invoice.</h1>
              <p>Transfer the approved ERP header and QR onto the matching customer document.</p>
            </div>
            <div className="overview-stages" aria-label="Current invoice stages">
              {stageItems.map((item) => {
                const Icon = item.icon;
                return (
                  <div className={`stage-card ${item.done ? "is-complete" : ""}`} key={item.label}>
                    <Icon className="size-5" />
                    <span><small>{item.detail}</small><strong>{item.label}</strong></span>
                    {item.done && <Check className="stage-check size-4" />}
                  </div>
                );
              })}
            </div>
          </section>

          <section className="studio-layout">
            <aside className="process-panel">
              <div className="process-heading"><span>Current workflow</span><strong>Three clean steps</strong></div>
              <div className="step-list" aria-label="Invoice combination steps">
                {[
                  { number: "01", label: "Customer invoice", detail: customerFile ? customerFile.name : "PDF with the empty header space", done: Boolean(customerFile) },
                  { number: "02", label: "ERP invoice", detail: erpFile ? erpFile.name : "Source of the approved header", done: Boolean(erpFile) },
                  { number: "03", label: "Combined copy", detail: downloadUrl ? "Ready to print" : "Original document, existing header", done: Boolean(downloadUrl) },
                ].map((step) => (
                  <div className={`step-row ${step.done ? "is-done" : ""}`} key={step.number}>
                    <span className="step-number">{step.done ? <Check className="size-4" /> : step.number}</span>
                    <span><strong>{step.label}</strong><small>{step.detail}</small></span>
                  </div>
                ))}
              </div>
              <div className="trust-note"><ShieldCheck className="size-5" /><span><strong>Nothing is recreated</strong><small>The ERP header—including its QR—is transferred exactly as supplied.</small></span></div>
            </aside>

            <div className="workspace-shell">
              <div className="workspace-topbar">
                <div><span className="status-dot" /><span>New combined invoice</span></div>
                <span>2 PDFs · up to 20 MB each</span>
              </div>
              <div className="workspace-content">
                {!downloadUrl ? (
                  <div className="panel-enter" key="compose">
                    <div className="source-grid">
                      <UploadPanel
                        kind="customer"
                        title="Customer invoice"
                        description="The invoice with blank header space on every page."
                        file={customerFile}
                        inputRef={customerInputRef}
                        onFile={(file) => acceptFile(file, "customer")}
                        onRemove={() => { setCustomerFile(null); if (customerInputRef.current) customerInputRef.current.value = ""; }}
                      />
                      <div className={`merge-marker ${customerFile && erpFile ? "is-ready" : ""}`} aria-hidden="true"><Layers2 className="size-5" /></div>
                      <UploadPanel
                        kind="erp"
                        title="ERP invoice"
                        description="The matching invoice with the approved header and QR."
                        file={erpFile}
                        inputRef={erpInputRef}
                        onFile={(file) => acceptFile(file, "erp")}
                        onRemove={() => { setErpFile(null); if (erpInputRef.current) erpInputRef.current.value = ""; }}
                      />
                    </div>

                    <div className="combine-summary">
                      <div><Layers2 className="size-5" /><span><strong>Exact header transfer</strong><small>The ERP header and QR go in the blank space at the top of each page.</small></span></div>
                      {customerFile && erpFile && <CheckCircle2 className="size-5 text-[var(--brand)]" />}
                    </div>

                    {isProcessing && (
                      <div className="processing-card" aria-live="polite">
                        <div><LoaderCircle className="size-5 animate-spin" /><span>Transferring the ERP header…</span><strong>{progress}%</strong></div>
                        <Progress value={progress} className="bg-white/70 [&_[data-slot=progress-indicator]]:bg-[var(--brand)]" />
                      </div>
                    )}

                    <Button type="button" size="lg" className="generate-button" disabled={!canCombine} onClick={() => void combine()}>
                      {isProcessing ? "Combining invoices" : "Create combined invoice"}{!isProcessing && <ArrowRight className="size-5" />}
                    </Button>
                    <p className="button-note">Both files stay in this browser and clear when you close the page.</p>
                  </div>
                ) : (
                  <div className="success-panel panel-enter" key="success" aria-live="polite">
                    <div className="success-visual"><div className="success-rings" /><div className="document-card"><Layers2 className="size-9" /><span>MERGED</span></div><div className="success-check"><Check className="size-5" /></div></div>
                    <span className="success-kicker">Combined invoice complete</span>
                    <h2>{invoiceNumber} is ready.</h2>
                    <p>The customer invoice now carries the exact header and QR from the ERP invoice.</p>
                    <div className="output-file"><FileText className="size-5" /><span><strong>{outputName}</strong><small>Ready to print as one document</small></span><CheckCircle2 className="size-5 text-[var(--brand)]" /></div>
                    <Button asChild size="lg" className="generate-button"><a href={downloadUrl} download={outputName}><Download className="size-5" /> Download combined PDF</a></Button>
                    <Button type="button" variant="ghost" className="mt-2 rounded-full" onClick={reset}><RotateCcw /> Combine another invoice</Button>
                  </div>
                )}
              </div>
            </div>
          </section>
        </div>
        <Toaster position="top-center" richColors closeButton />
      </SidebarInset>
    </SidebarProvider>
  );
}
