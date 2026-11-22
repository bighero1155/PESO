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

export interface ActionResult {
  success: boolean;
  error?: string;
  message?: string;
  signedIn?: boolean;   // true when the server signed the person in (after register / password set)
}

interface Session {
  email: string;
  token: string;
}

type ApiResponse = {
  success: boolean;
  error?: string;
  message?: string;
  token?: string;
  email?: string;
  signedIn?: boolean;
  dashboard?: EmployerDashboardData;
};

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

const toResult = (r: ApiResponse): ActionResult => ({ success: r.success, error: r.error, message: r.message, signedIn: r.signedIn });

const SESSION_KEY = "peso_employer_session";

function loadSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const s = JSON.parse(raw) as Partial<Session>;
    return s.email && s.token ? { email: s.email, token: s.token } : null;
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

  const signOut = useCallback((message?: string) => {
    saveSession(null);
    setSession(null);
    setDashboard(null);
    setNotice(message ?? null);
  }, []);

  // ── Authenticated calls ──
  const authed = useCallback(
    async (action: string, extra: Record<string, unknown> = {}): Promise<ApiResponse> => {
      if (!session) return { success: false, error: "Please sign in." };
      const res = await call({ action, email: session.email, verificationToken: session.token, ...extra });
      if (!res.success && isExpiredError(res.error)) signOut(res.error);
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

  useEffect(() => {
    if (session && !dashboard && !loading && !loadError) void refresh();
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
  const startSession = (res: ApiResponse): ActionResult => {
    if (res.success && res.token && res.email) {
      const s = { email: res.email, token: res.token };
      saveSession(s);
      setSession(s);
      setDashboard(res.dashboard ?? null);
      setLoadError(null);
      setNotice(null);
      return { ...toResult(res), signedIn: true };
    }
    return toResult(res);
  };

  const verifyLogin = async (email: string, code: string): Promise<ActionResult> =>
    startSession(await call({ action: "employerVerifyOtp", email, code }));

  // ── Register / forgot password (the verified code signs them straight in) ──
  const registerSendCode = async (form: RegisterForm, turnstileToken: string) =>
    toResult(await call({ action: "employerRegisterSendOtp", ...form, turnstileToken }));

  const register = async (form: RegisterForm, code: string) =>
    startSession(await call({ action: "employerRegister", ...form, code }));

  const forgotSendCode = async (email: string, turnstileToken: string) =>
    toResult(await call({ action: "employerForgotSendOtp", email, turnstileToken }));

  const resetPassword = async (email: string, code: string, newPassword: string) =>
    startSession(await call({ action: "employerResetPassword", email, code, newPassword }));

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