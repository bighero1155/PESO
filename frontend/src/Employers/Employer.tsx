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

export interface EmployerDashboardData {
  companies: EmployerCompany[];
}

export interface PositionValues {
  position: string;
  minEducationRank: number;
  requiredSkills: string[];
  description: string;
  expiresOn: string;
}

export interface ActionResult {
  success: boolean;
  error?: string;
}

interface Session {
  email: string;
  token: string;
}

type ApiResponse = {
  success: boolean;
  error?: string;
  token?: string;
  email?: string;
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

  const [session, setSession]       = useState<Session | null>(() => loadSession());
  const [dashboard, setDashboard]   = useState<EmployerDashboardData | null>(null);
  const [loading, setLoading]       = useState(false);
  const [loadError, setLoadError]   = useState<string | null>(null);

  // Login
  const [loginStep, setLoginStep]   = useState<"email" | "code">("email");
  const [loginEmail, setLoginEmail] = useState("");
  const [loginBusy, setLoginBusy]   = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [cooldown, setCooldown]     = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const signOut = useCallback((message?: string) => {
    saveSession(null);
    setSession(null);
    setDashboard(null);
    setLoginStep("email");
    setLoginError(message ?? null);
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
      return { success: res.success, error: res.error };
    },
    [authed]
  );

  // ── Login handlers ──
  const sendCode = async (email: string, turnstileToken: string) => {
    setLoginBusy(true);
    setLoginError(null);
    const res = await call({ action: "employerSendOtp", email, turnstileToken, formLabel: "Employer Dashboard" });
    setLoginBusy(false);
    if (res.success) {
      setLoginEmail(email);
      setLoginStep("code");
      setCooldown(60);
    } else {
      setLoginError(res.error || "Could not send the code. Please try again.");
    }
  };

  const verifyCode = async (code: string) => {
    setLoginBusy(true);
    setLoginError(null);
    const res = await call({ action: "employerVerifyOtp", email: loginEmail, code });
    setLoginBusy(false);
    if (res.success && res.token && res.email) {
      const s = { email: res.email, token: res.token };
      saveSession(s);
      setSession(s);
      setDashboard(res.dashboard ?? null);
      setLoadError(null);
      setLoginStep("email");
    } else {
      setLoginError(res.error || "Could not verify the code. Please try again.");
    }
  };

  // ── Dashboard handlers ──
  const setStatus = (jobId: string, applicantEmail: string, status: ApplicationStatus, note: string) =>
    mutate("employerSetStatus", { jobId, applicantEmail, status, note });

  const addPosition = (company: string, values: PositionValues) =>
    mutate("employerAddPositions", { company, positions: [values] });

  const updateJob = (jobId: string, values: PositionValues) =>
    mutate("employerUpdateJob", { jobId, ...values });

  const setJobActive = (jobId: string, active: boolean) =>
    mutate("employerSetJobActive", { jobId, active });

  return (
    <EmployerDesign
      signedInEmail={session?.email ?? null}
      dashboard={dashboard}
      loading={loading}
      loadError={loadError}
      loginStep={loginStep}
      loginBusy={loginBusy}
      loginError={loginError}
      cooldown={cooldown}
      onSendCode={sendCode}
      onVerifyCode={verifyCode}
      onBackToEmail={() => { setLoginStep("email"); setLoginError(null); }}
      onRefresh={() => { setLoadError(null); void refresh(); }}
      onSignOut={() => signOut()}
      onSetStatus={setStatus}
      onAddPosition={addPosition}
      onUpdateJob={updateJob}
      onSetJobActive={setJobActive}
      onNavigateHome={() => navigate("/")}
    />
  );
}