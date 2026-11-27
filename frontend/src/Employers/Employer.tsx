/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import EmployerDesign from "./EmployerDesign";
import { JOBS_SUBMIT_URL } from "../pesolanding/Jobs";

// ── Types ────────────────────────────────────────────────────────────────────

export const APPLICATION_STATUSES = ["New", "Interview", "Hired", "Not selected"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Only fields covered by the applicant's consent: name, contact, address, education, resume. */
export interface EmployerApplicant {
  email: string;
  name: string;
  contact: string;
  address: string;
  education: string;
  resumeLink: string;
  appliedOn: string;
  status: ApplicationStatus;
  note: string;
}

export interface EmployerJob {
  id: string;
  company: string;
  position: string;
  location: string;
  minEducationRank: number;
  requiredSkills: string[];
  description: string;
  expiresOn: string;
  active: boolean;
  state: "open" | "inactive" | "expired";
  applicants: EmployerApplicant[];
}

export interface EmployerCompany {
  company: string;
  location: string;
  jobs: EmployerJob[];
}

/** A position the employer listed in a Job Fair / LRA / SRA event. */
export interface EventPosition {
  position: string;
  minEducationRank: number;
  requiredSkills: string[];
  description: string;
}

export interface EventCompany {
  company: string;
  positions: EventPosition[];
}

export type EventKind = "fair" | "lra" | "sra";

/** An event the employer is part of. Registrations are only a count, never names. */
export interface EmployerEvent {
  kind: EventKind;
  kindLabel: string;
  id: string;
  name: string;
  date: string;
  time: string;
  venue: string;
  deadline: string;
  active: boolean;
  state: "open" | "inactive" | "past";
  editable: boolean;
  registrants: number;
  companies: EventCompany[];
}

/** An upcoming open event the employer is not part of yet and may join with a first position. */
export interface JoinableEvent {
  kind: EventKind;
  kindLabel: string;
  id: string;
  name: string;
  date: string;
  time: string;
  venue: string;
  deadline: string;
}

export interface EmployerDashboardData {
  companies: EmployerCompany[];
  events?: EmployerEvent[];
  eventsError?: string;
  joinableEvents?: JoinableEvent[];
  joinCompanies?: string[];       // the company names this employer may use when joining
  createEvents?: JoinableEvent[]; // open events shown as checkboxes in the "Add your company" form
  canCreateCompany?: boolean;     // true while the account is under its company limit
  companyCount?: number;          // companies this account already has (jobs + events)
  maxCompanies?: number;          // the limit per account (EMP_MAX_COMPANIES_PER_ACCOUNT)
}

export interface PositionValues {
  position: string;
  minEducationRank: number;
  requiredSkills: string[];
  description: string;
  expiresOn: string;
}

/**
 * A brand-new company in one step: its positions are entered once and posted to every place chosen.
 * The server uses the signed-in email as the Employer Email.
 */
export interface NewCompanyValues {
  company: string;
  location: string;
  postJobs: boolean;                              // post to Job Matching (the public job form)
  events: { kind: EventKind; id: string }[];      // open Job Fair / LRA / SRA events to join
  positions: PositionValues[];
}

export interface RegisterForm {
  email: string;
  firstName: string;
  middleName: string;
  lastName: string;
  position: string;
  password: string;
}

/** Account status from the server: new accounts are "pending" until PESO approves them. */
export type AccountStatus = "pending" | "rejected" | "approved";

/** A document the employer uploaded for approval (names only; the files stay private in Drive). */
export interface UploadedDocument {
  name: string;
  type: string;
  uploadedAt: string;
}

export interface ActionResult {
  success: boolean;
  error?: string;
  message?: string;
  signedIn?: boolean;   // true when the server signed the person in (after register / password set)
  pending?: boolean;    // true when the account exists but PESO has not approved it (no dashboard yet)
  status?: AccountStatus;
  documents?: UploadedDocument[];
  reviewNote?: string;
}

interface Session {
  email: string;
  token: string;
  pending: boolean;     // true = limited token of a pending / rejected account (documents only, no dashboard)
}

type ApiResponse = {
  success: boolean;
  error?: string;
  message?: string;
  token?: string;
  pendingToken?: string;
  email?: string;
  signedIn?: boolean;
  pending?: boolean;
  status?: AccountStatus;
  documents?: UploadedDocument[];
  reviewNote?: string;
  dashboard?: EmployerDashboardData;
};

// ── Documents (approval) ─────────────────────────────────────────────────────

export const DOC_MAX_FILES = 6;                       // same limits as the server (Employer.gs)
export const DOC_MAX_BYTES = 5 * 1024 * 1024;
export const DOC_ACCEPT = ".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png";

const DOC_MIME_BY_EXT: Record<string, string> = { pdf: "application/pdf", jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png" };

/** The MIME type to send: the browser's, or one worked out from the file extension. "" when it is not allowed. */
export function docMime(file: File): string {
  const t = (file.type || "").toLowerCase();
  if (t === "application/pdf" || t === "image/jpeg" || t === "image/png") return t;
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  return DOC_MIME_BY_EXT[ext] ?? "";
}

/** Returns an error message for a file that cannot be uploaded, or null when it is fine. */
export function validateDocFile(file: File): string | null {
  if (!docMime(file)) return `"${file.name}" is not a PDF, JPG or PNG file.`;
  if (file.size === 0) return `"${file.name}" is empty.`;
  if (file.size > DOC_MAX_BYTES) return `"${file.name}" is larger than 5 MB.`;
  return null;
}

function fileToBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(new Error("That file could not be read."));
    reader.readAsDataURL(file);
  });
}

// ── API ──────────────────────────────────────────────────────────────────────
// Same Apps Script URL as the job form; every employer action starts with "employer".

async function call(body: Record<string, unknown>): Promise<ApiResponse> {
  try {
    const res = await fetch(JOBS_SUBMIT_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify(body),
    });
    return (await res.json()) as ApiResponse;
  } catch (err) {
    return { success: false, error: (err as Error).message || "Network error. Please try again." };
  }
}

const toResult = (r: ApiResponse): ActionResult => ({
  success: r.success,
  error: r.error,
  message: r.message,
  signedIn: r.signedIn,
  pending: r.pending,
  status: r.status,
  documents: r.documents,
  reviewNote: r.reviewNote,
});

/** Uploads one file with an explicit token (works right after registering, before the session state is updated). */
async function uploadWith(email: string, token: string, file: File): Promise<ApiResponse> {
  const invalid = validateDocFile(file);
  if (invalid) return { success: false, error: invalid };
  let fileBase64: string;
  try {
    fileBase64 = await fileToBase64(file);
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
  return call({
    action: "employerUploadDocument",
    email,
    verificationToken: token,
    fileName: file.name,
    mimeType: docMime(file),
    fileBase64,
  });
}

const SESSION_KEY = "peso_employer_session";

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Session>;
    return s.email && s.token ? { email: s.email, token: s.token, pending: !!s.pending } : null;
  } catch {
    return null;
  }
}

function saveSession(s: Session | null): void {
  try {
    if (s) sessionStorage.setItem(SESSION_KEY, JSON.stringify(s));
    else sessionStorage.removeItem(SESSION_KEY);
  } catch {
    /* silent */
  }
}

const isExpiredError = (msg?: string) => !!msg && /session has expired/i.test(msg);

// ── Root ─────────────────────────────────────────────────────────────────────

export default function Employer() {
  const navigate = useNavigate();

  const [session, setSession]     = useState<Session | null>(() => loadSession());
  const [dashboard, setDashboard] = useState<EmployerDashboardData | null>(null);
  const [loading, setLoading]     = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice]       = useState<string | null>(null);   // shown on the sign-in card
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);   // shown on the "awaiting approval" page

  const signOut = useCallback((message?: string) => {
    saveSession(null);
    setSession(null);
    setDashboard(null);
    setPendingNotice(null);
    setNotice(message ?? null);
  }, []);

  // ── Authenticated calls ──
  const authed = useCallback(
    async (action: string, extra: Record<string, unknown> = {}): Promise<ApiResponse> => {
      if (!session) return { success: false, error: "Please sign in." };
      const res = await call({ action, email: session.email, verificationToken: session.token, ...extra });
      if (!res.success && isExpiredError(res.error)) {
        // A pending account's limited token stops working once PESO approves it.
        signOut(session.pending
          ? "Your session has ended. If PESO Capiz has approved your account, please sign in again."
          : res.error);
      }
      return res;
    },
    [session, signOut]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await authed("employerGetDashboard");
    setLoading(false);
    if (res.success && res.dashboard) setDashboard(res.dashboard);
    else if (!isExpiredError(res.error)) setLoadError(res.error || "Could not load your dashboard.");
  }, [authed]);

  // A pending / rejected account has no dashboard to load.
  useEffect(() => {
    if (session && !session.pending && !dashboard && !loading && !loadError) void refresh();
  }, [session, dashboard, loading, loadError, refresh]);

  // Runs a change on the server; the server returns the fresh dashboard, so no second request is needed.
  const mutate = useCallback(
    async (action: string, extra: Record<string, unknown>): Promise<ActionResult> => {
      const res = await authed(action, extra);
      if (res.success && res.dashboard) setDashboard(res.dashboard);
      return toResult(res);
    },
    [authed]
  );

  // ── Sign in (password first, then the emailed code) ──
  const login = async (email: string, password: string, turnstileToken: string) =>
    toResult(await call({ action: "employerLogin", email, password, turnstileToken }));

  // Starts the session from a server response that carries a token (login, register, password set/reset).
  // An approved account gets the dashboard token. A pending / rejected account gets only the limited document token.
  const startSession = (res: ApiResponse): ActionResult => {
    if (res.success && res.token && res.email) {
      const s: Session = { email: res.email, token: res.token, pending: false };
      saveSession(s);
      setSession(s);
      setDashboard(res.dashboard ?? null);
      setLoadError(null);
      setNotice(null);
      setPendingNotice(null);
      return { ...toResult(res), signedIn: true };
    }
    if (res.success && res.pending && res.pendingToken && res.email) {
      const s: Session = { email: res.email, token: res.pendingToken, pending: true };
      saveSession(s);
      setSession(s);
      setDashboard(null);
      setLoadError(null);
      setNotice(null);
      setPendingNotice(res.message ?? null);
      return { ...toResult(res), pending: true };
    }
    return toResult(res);
  };

  const verifyLogin = async (email: string, code: string): Promise<ActionResult> =>
    startSession(await call({ action: "employerVerifyOtp", email, code }));

  // ── Register / forgot password (the verified code signs approved accounts straight in; new ones wait for approval) ──
  const registerSendCode = async (form: RegisterForm, turnstileToken: string) =>
    toResult(await call({ action: "employerRegisterSendOtp", ...form, turnstileToken }));

  // The files chosen on the register form are uploaded right after the account exists, using the limited token.
  const register = async (form: RegisterForm, code: string, files: File[] = []): Promise<ActionResult> => {
    const res = await call({ action: "employerRegister", ...form, code });
    const result = startSession(res);

    if (result.pending && res.pendingToken && res.email && files.length > 0) {
      let done = 0;
      let lastError = "";
      for (const file of files) {
        const up = await uploadWith(res.email, res.pendingToken, file);
        if (up.success) done++;
        else lastError = up.error || "";
      }
      const failed = files.length - done;
      setPendingNotice(
        failed === 0
          ? `Your account was created and ${done} document${done !== 1 ? "s were" : " was"} uploaded. PESO Capiz will review ${done !== 1 ? "them" : "it"} and email you when your account is approved.`
          : `Your account was created. ${done} of ${files.length} document${files.length !== 1 ? "s" : ""} uploaded. ${lastError} You can upload the rest below.`
      );
    }
    return result;
  };

  const forgotSendCode = async (email: string, turnstileToken: string) =>
    toResult(await call({ action: "employerForgotSendOtp", email, turnstileToken }));

  const resetPassword = async (email: string, code: string, newPassword: string) =>
    startSession(await call({ action: "employerResetPassword", email, code, newPassword }));

  // ── Documents (pending, rejected and approved employers) ──
  const uploadDocument = async (file: File): Promise<ActionResult> => {
    const invalid = validateDocFile(file);
    if (invalid) return { success: false, error: invalid };
    let fileBase64: string;
    try {
      fileBase64 = await fileToBase64(file);
    } catch (err) {
      return { success: false, error: (err as Error).message };
    }
    return toResult(await authed("employerUploadDocument", { fileName: file.name, mimeType: docMime(file), fileBase64 }));
  };

  const loadDocuments = async (): Promise<ActionResult> => toResult(await authed("employerAccountStatus"));

  // ── Change password while signed in (needs a code too) ──
  const sendChangeCode = async () => toResult(await authed("employerSendChangeOtp"));

  const changePassword = async (code: string, newPassword: string) =>
    toResult(await authed("employerChangePassword", { code, newPassword }));

  // ── Dashboard handlers ──
  const setStatus = (jobId: string, applicantEmail: string, status: ApplicationStatus, note: string) =>
    mutate("employerSetStatus", { jobId, applicantEmail, status, note });

  const addPosition = (company: string, values: PositionValues) =>
    mutate("employerAddPositions", { company, positions: [values] });

  // Creates a brand-new company with 1 to 20 positions and posts them to Job Matching and/or the chosen events.
  const createCompany = (values: NewCompanyValues) =>
    mutate("employerCreateCompany", {
      company: values.company,
      location: values.location,
      postJobs: values.postJobs,
      events: values.events,
      positions: values.positions,
    });

  const updateJob = (jobId: string, values: PositionValues) =>
    mutate("employerUpdateJob", { jobId, ...values });

  const setJobActive = (jobId: string, active: boolean) =>
    mutate("employerSetJobActive", { jobId, active });

  // Events (Job Fair / LRA / SRA): the employer's own positions only.
  const addEventPosition = (kind: EventKind, eventId: string, company: string, values: PositionValues) =>
    mutate("employerEventAddPosition", { kind, eventId, company, ...values });

  const updateEventPosition = (kind: EventKind, eventId: string, company: string, originalPosition: string, values: PositionValues) =>
    mutate("employerEventUpdatePosition", { kind, eventId, company, originalPosition, ...values });

  const removeEventPosition = (kind: EventKind, eventId: string, company: string, position: string) =>
    mutate("employerEventRemovePosition", { kind, eventId, company, position });

  // Joins an upcoming open event with a first position (the server checks the company belongs to this employer).
  const joinEvent = (kind: EventKind, eventId: string, company: string, values: PositionValues) =>
    mutate("employerEventJoin", { kind, eventId, company, ...values });

  return (
    <EmployerDesign
      signedInEmail={session?.email ?? null}
      accountPending={!!session?.pending}
      pendingNotice={pendingNotice}
      dashboard={dashboard}
      loading={loading}
      loadError={loadError}
      notice={notice}
      onLogin={login}
      onVerifyLogin={verifyLogin}
      onRegisterSendCode={registerSendCode}
      onRegister={register}
      onForgotSendCode={forgotSendCode}
      onResetPassword={resetPassword}
      onSendChangeCode={sendChangeCode}
      onChangePassword={changePassword}
      onUploadDocument={uploadDocument}
      onLoadDocuments={loadDocuments}
      onRefresh={() => { setLoadError(null); void refresh(); }}
      onSignOut={() => signOut()}
      onSetStatus={setStatus}
      onAddPosition={addPosition}
      onCreateCompany={createCompany}
      onUpdateJob={updateJob}
      onSetJobActive={setJobActive}
      onAddEventPosition={addEventPosition}
      onUpdateEventPosition={updateEventPosition}
      onRemoveEventPosition={removeEventPosition}
      onJoinEvent={joinEvent}
      onNavigateHome={() => navigate("/")}
    />
  );
}