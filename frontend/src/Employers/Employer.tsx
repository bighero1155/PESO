/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useCallback, useRef } from "react";
import { useNavigate } from "react-router-dom";
import EmployerDesign from "./EmployerDesign";
import { isValidGDriveLink } from "../pesolanding/Jobs";
import { employerRequest, type ApiResult } from "./employerApi";

// ── Types ────────────────────────────────────────────────────────────────────

export const APPLICATION_STATUSES = ["New", "Interview", "Hired", "Not selected"] as const;
export type ApplicationStatus = (typeof APPLICATION_STATUSES)[number];

/** Only fields covered by the applicant's consent: name, contact, address, education, resume. */
export interface EmployerApplicant {
  applicationId: number;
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
  id: string;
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

/** A person registered for an event. Read-only and limited on purpose: no email, phone, address or birthday. */
export interface EventRegistrant {
  name: string;
  age: number | null;
  gender: string;
  education: string;
  school: string;
  degree: string;
  employmentStatus: string;
  preferredOccupation: string;
  preferredWorkLocation: string;
  languages: string;
  registeredOn: string | null;   // skills are not shown: event forms don't ask for them (only Job Matching does)
}

/** An event the employer is part of. The dashboard only has a registrant count; the list is loaded on demand. */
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
  joinCompanies?: string[];
  createEvents?: JoinableEvent[];
  canCreateCompany?: boolean;
  companyCount?: number;
  maxCompanies?: number;
}

export interface PositionValues {
  position: string;
  minEducationRank: number;
  requiredSkills: string[];
  description: string;
  expiresOn: string;
}

/** A brand-new company in one step. The server uses the signed-in email as the Employer Email. */
export interface NewCompanyValues {
  company: string;
  location: string;
  postJobs: boolean;
  events: { kind: EventKind; id: string }[];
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
export type AccountStatus = "pending" | "rejected" | "approved" | "disabled";

/** A document the employer added for approval (names only; the Drive links stay on the server). */
export interface UploadedDocument {
  name: string;
  type: string;
  uploadedAt: string;
}

export interface ActionResult {
  success: boolean;
  error?: string;
  message?: string;
  signedIn?: boolean;
  pending?: boolean;
  status?: AccountStatus;
  documents?: UploadedDocument[];
  reviewNote?: string;
  registrants?: EventRegistrant[];
  googleSignup?: GoogleSignup;   // Google sign-in for an email with no account yet: finish the sign-up form
  expired?: boolean;
}

/** Returned by the server when someone signs in with Google but has no employer account yet. */
export interface GoogleSignup {
  ticket: string;      // signed by the server, valid 15 minutes
  email: string;
  firstName: string;
  lastName: string;
}

export interface GoogleProfileForm {
  firstName: string;
  middleName: string;
  lastName: string;
  position: string;
}

interface Session {
  email: string;
  token: string;
  pending: boolean;   // true = limited token of a pending / rejected account (documents only, no dashboard)
}

// ── Documents (approval) ─────────────────────────────────────────────────────

export const DOC_MAX_FILES = 6;   // same limit as the server (EmployerService::MAX_DOCUMENTS)

/** Returns an error message for a link that cannot be added, or null when it looks fine. The server checks it again. */
export function validateDocLink(link: string): string | null {
  const v = link.trim();
  if (!v) return "Please paste a Google Drive share link.";
  if (v.length > 500) return "That link is too long.";
  if (!isValidGDriveLink(v)) return "Please paste a Google Drive share link.";
  return null;
}

// ── Helpers ──────────────────────────────────────────────────────────────────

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

const toResult = (r: ApiResult): ActionResult => ({
  success: r.success,
  error: r.error,
  message: typeof r.message === "string" ? r.message : undefined,
  pending: typeof r.pending === "boolean" ? r.pending : undefined,
  status: typeof r.status === "string" ? (r.status as AccountStatus) : undefined,
  documents: Array.isArray(r.documents) ? (r.documents as UploadedDocument[]) : undefined,
  registrants: Array.isArray(r.registrants) ? (r.registrants as EventRegistrant[]) : undefined,
  reviewNote: typeof r.reviewNote === "string" ? r.reviewNote : undefined,
});

// ── Root ─────────────────────────────────────────────────────────────────────

export default function Employer() {
  const navigate = useNavigate();

  const [session, setSession]     = useState<Session | null>(() => loadSession());
  const [dashboard, setDashboard] = useState<EmployerDashboardData | null>(null);
  const [loading, setLoading]     = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [notice, setNotice]       = useState<string | null>(null);          // shown on the sign-in card
  const [pendingNotice, setPendingNotice] = useState<string | null>(null);  // shown on the "awaiting approval" page

  // Sign-in is two steps. The server's challenge from step 1 is kept here and sent with the code in step 2.
  const challenge = useRef<string>("");

  const signOut = useCallback((message?: string) => {
    saveSession(null);
    setSession(null);
    setDashboard(null);
    setLoadError(null);
    setPendingNotice(null);
    setNotice(message ?? null);
  }, []);

  // ── Authenticated calls ──
  const authed = useCallback(
    async (method: "GET" | "POST" | "PUT" | "PATCH", path: string, body?: unknown): Promise<ApiResult> => {
      if (!session) return { success: false, error: "Please sign in." };
      const res = await employerRequest(method, path, body, session.token);
      if (res.unauthorized) {
        // A pending account's limited token stops working once PESO approves it.
        signOut(
          session.pending
            ? "Your session has ended. If PESO Capiz has approved your account, please sign in again."
            : "Your session has expired. Please sign in again."
        );
      }
      return res;
    },
    [session, signOut]
  );

  const refresh = useCallback(async () => {
    setLoading(true);
    setLoadError(null);
    const res = await authed("GET", "/dashboard");
    setLoading(false);
    if (res.success && res.dashboard) setDashboard(res.dashboard as EmployerDashboardData);
    else if (!res.unauthorized) setLoadError(res.error || "Could not load your dashboard.");
  }, [authed]);

  // A pending / rejected account has no dashboard to load.
  useEffect(() => {
    if (session && !session.pending && !dashboard && !loading && !loadError) void refresh();
  }, [session, dashboard, loading, loadError, refresh]);

  // Runs a change; the server returns the fresh dashboard, so no second request is needed.
  const mutate = useCallback(
    async (method: "POST" | "PUT" | "PATCH", path: string, body: unknown): Promise<ActionResult> => {
      const res = await authed(method, path, body);
      if (res.success && res.dashboard) setDashboard(res.dashboard as EmployerDashboardData);
      return toResult(res);
    },
    [authed]
  );

  // Starts the session from a server response that carries a token (login, register, password reset).
  // Approved accounts get the dashboard token; pending / rejected accounts get a limited, documents-only token.
  const startSession = (res: ApiResult, email: string): ActionResult => {
    if (res.success && typeof res.token === "string") {
      const pending = !!res.pending;
      const s: Session = { email, token: res.token, pending };
      saveSession(s);
      setSession(s);
      setDashboard(null);
      setLoadError(null);
      setNotice(null);
      setPendingNotice(pending && typeof res.message === "string" ? res.message : null);
      return { ...toResult(res), signedIn: !pending, pending };
    }
    return toResult(res);
  };

  // ── Sign in (password first, then the emailed code) ──
  const login = async (email: string, password: string, turnstileToken: string): Promise<ActionResult> => {
    const res = await employerRequest("POST", "/login", { email, password, turnstileToken });
    if (res.success && typeof res.challenge === "string") challenge.current = res.challenge;
    return toResult(res);
  };

  const verifyLogin = async (email: string, code: string): Promise<ActionResult> => {
    const res = await employerRequest("POST", "/login/verify", { challenge: challenge.current, code });
    const result = startSession(res, typeof (res.user as { email?: string } | undefined)?.email === "string"
      ? (res.user as { email: string }).email
      : email);
    // The challenge expired (10 minutes): the card shows the message and the person sends a new code.
    if (!res.success && res.expired) challenge.current = "";
    return result;
  };

  // ── Register / forgot password ──
  const registerSendCode = async (form: RegisterForm, turnstileToken: string): Promise<ActionResult> =>
    toResult(await employerRequest("POST", "/register/send-code", { ...form, turnstileToken }));

  // The Drive links entered on the register form are added right after the account exists, with the new token.
  const uploadLinks = async (res: ApiResult, links: string[]): Promise<string | null> => {
    if (!(res.success && res.pending && typeof res.token === "string" && links.length > 0)) return null;
    let done = 0;
    let lastError = "";
    for (const link of links) {
      const invalid = validateDocLink(link);
      if (invalid) { lastError = invalid; continue; }
      const up = await employerRequest("POST", "/documents", { link: link.trim() }, res.token);
      if (up.success) done++;
      else lastError = up.error || "";
    }
    const failed = links.length - done;
    return failed === 0
      ? `Your account was created and ${done} document${done !== 1 ? "s were" : " was"} added. PESO Capiz will review ${done !== 1 ? "them" : "it"} and email you when your account is approved.`
      : `Your account was created. ${done} of ${links.length} document${links.length !== 1 ? "s" : ""} added. ${lastError} You can add the rest below.`;
  };

  const register = async (form: RegisterForm, code: string, links: string[] = []): Promise<ActionResult> => {
    const res = await employerRequest("POST", "/register", { ...form, code });
    const docNotice = await uploadLinks(res, links);
    const result = startSession(res, form.email.trim().toLowerCase());
    if (docNotice) setPendingNotice(docNotice);
    return result;
  };

  // ── Sign in with Google ──
  // Existing account: signed in right away (pending / rejected go to the waiting area).
  // New email: the server returns a ticket and the card asks for name, position and documents.
  const googleSignIn = async (credential: string): Promise<ActionResult> => {
    const res = await employerRequest("POST", "/google", { credential });
    if (res.success && res.needsSignup && typeof res.ticket === "string") {
      return {
        success: true,
        googleSignup: {
          ticket: res.ticket,
          email: String(res.email ?? ""),
          firstName: String(res.firstName ?? ""),
          lastName: String(res.lastName ?? ""),
        },
      };
    }
    const email = (res.user as { email?: string } | undefined)?.email ?? "";
    return startSession(res, email);
  };

  const googleRegister = async (signup: GoogleSignup, form: GoogleProfileForm, links: string[] = []): Promise<ActionResult> => {
    const res = await employerRequest("POST", "/google/register", { ticket: signup.ticket, ...form });
    if (!res.success && res.expired) return { ...toResult(res), expired: true };
    const docNotice = await uploadLinks(res, links);
    const result = startSession(res, signup.email);
    if (docNotice) setPendingNotice(docNotice);
    return result;
  };

  const forgotSendCode = async (email: string, turnstileToken: string): Promise<ActionResult> =>
    toResult(await employerRequest("POST", "/password/forgot", { email, turnstileToken }));

  const resetPassword = async (email: string, code: string, newPassword: string): Promise<ActionResult> =>
    startSession(await employerRequest("POST", "/password/reset", { email, code, newPassword }), email.trim().toLowerCase());

  // ── Documents (pending, rejected and approved employers) ──
  const addDocumentLink = async (link: string): Promise<ActionResult> => {
    const invalid = validateDocLink(link);
    if (invalid) return { success: false, error: invalid };
    return toResult(await authed("POST", "/documents", { link: link.trim() }));
  };

  const loadDocuments = async (): Promise<ActionResult> => toResult(await authed("GET", "/account"));

  // Read-only list of the people registered for an event this employer is part of.
  const loadEventRegistrants = async (kind: EventKind, eventId: string): Promise<ActionResult> =>
    toResult(await authed("GET", `/events/registrants?kind=${encodeURIComponent(kind)}&eventId=${encodeURIComponent(eventId)}`));

  // ── Change password while signed in (needs a code too) ──
  const sendChangeCode = async (): Promise<ActionResult> => toResult(await authed("POST", "/password/change/send-code"));

  const changePassword = async (code: string, newPassword: string): Promise<ActionResult> =>
    toResult(await authed("POST", "/password/change", { code, newPassword }));

  // ── Dashboard handlers ──
  const findCompanyId = (name: string): string | null =>
    dashboard?.companies.find(c => c.company === name)?.id ?? null;

  const findApplicationId = (jobId: string, applicantEmail: string): number | null => {
    const job = dashboard?.companies.flatMap(c => c.jobs).find(j => j.id === jobId);
    return job?.applicants.find(a => a.email.toLowerCase() === applicantEmail.toLowerCase())?.applicationId ?? null;
  };

  const setStatus = (jobId: string, applicantEmail: string, status: ApplicationStatus, note: string) => {
    const id = findApplicationId(jobId, applicantEmail);
    if (id === null) return Promise.resolve<ActionResult>({ success: false, error: "That application was not found. Please refresh the page." });
    return mutate("PATCH", `/applications/${id}/status`, { status, note, notify: true });
  };

  const addPosition = (company: string, values: PositionValues) => {
    const companyId = findCompanyId(company);
    if (!companyId) return Promise.resolve<ActionResult>({ success: false, error: "That company was not found. Please refresh the page." });
    return mutate("POST", "/jobs/add-positions", { companyId, positions: [values] });
  };

  // Creates a brand-new company with 1 to 20 positions, posted to Job Matching and/or the chosen open events.
  const createCompany = (values: NewCompanyValues) =>
    mutate("POST", "/companies", {
      company: values.company,
      location: values.location,
      postJobs: values.postJobs,
      events: values.events,
      positions: values.positions,
    });

  const updateJob = (jobId: string, values: PositionValues) =>
    mutate("PUT", `/jobs/${encodeURIComponent(jobId)}`, values);

  const setJobActive = (jobId: string, active: boolean) =>
    mutate("PATCH", `/jobs/${encodeURIComponent(jobId)}/active`, { active });

  // Events (Job Fair / LRA / SRA). Event positions have no expiry date: the event date is the limit.
  const eventPosition = (values: PositionValues) => ({ ...values, expiresOn: "" });

  const addEventPosition = (kind: EventKind, eventId: string, company: string, values: PositionValues) =>
    mutate("POST", "/events/positions", { kind, eventId, company, ...eventPosition(values) });

  const updateEventPosition = (kind: EventKind, eventId: string, company: string, originalPosition: string, values: PositionValues) =>
    mutate("PUT", "/events/positions", { kind, eventId, company, originalPosition, ...eventPosition(values) });

  const removeEventPosition = (kind: EventKind, eventId: string, company: string, position: string) =>
    mutate("POST", "/events/positions/remove", { kind, eventId, company, position });

  // Joins an upcoming open event with a first position, under one of the employer's own companies.
  const joinEvent = (kind: EventKind, eventId: string, company: string, values: PositionValues) =>
    mutate("POST", "/events/join", { kind, eventId, company, ...eventPosition(values) });

  const handleSignOut = () => {
    // Best effort: the token is also removed from the server.
    if (session) void employerRequest("POST", "/logout", {}, session.token);
    signOut();
  };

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
      onGoogleSignIn={googleSignIn}
      onGoogleRegister={googleRegister}
      onForgotSendCode={forgotSendCode}
      onResetPassword={resetPassword}
      onSendChangeCode={sendChangeCode}
      onChangePassword={changePassword}
      onAddDocumentLink={addDocumentLink}
      onLoadDocuments={loadDocuments}
      onRefresh={() => { setLoadError(null); void refresh(); }}
      onSignOut={handleSignOut}
      onSetStatus={setStatus}
      onAddPosition={addPosition}
      onCreateCompany={createCompany}
      onUpdateJob={updateJob}
      onSetJobActive={setJobActive}
      onAddEventPosition={addEventPosition}
      onUpdateEventPosition={updateEventPosition}
      onRemoveEventPosition={removeEventPosition}
      onJoinEvent={joinEvent}
      onLoadEventRegistrants={loadEventRegistrants}
      onNavigateHome={() => navigate("/")}
    />
  );
}