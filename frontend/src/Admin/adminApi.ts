// All calls to the Laravel admin API + the admin session (sessionStorage:
// cleared when the tab closes). Keep EDUCATION_LEVELS in sync with
// JobApplicantService::EDUCATION on the backend.

const API_BASE = `${(
  (import.meta.env.VITE_API_URL as string | undefined) ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "").replace(/\/api$/, "")}/api`;

const TOKEN_KEY = "peso_admin_token";
const USER_KEY = "peso_admin_user";
const FALLBACK_ERROR = "Something went wrong. Please try again.";

// ── Constants ────────────────────────────────────────────────────────────────

export const EDUCATION_LEVELS = [
  { rank: 1, label: "Elementary Graduate" },
  { rank: 2, label: "High School Graduate" },
  { rank: 3, label: "Senior High School" },
  { rank: 4, label: "College Undergraduate" },
  { rank: 5, label: "College Graduate" },
  { rank: 6, label: "Post-Graduate" },
  { rank: 7, label: "Vocational (TESDA) Graduate" },
  { rank: 8, label: "ALS Graduate" },
];

export function educationLabel(rank: number | string): string {
  return EDUCATION_LEVELS.find(e => e.rank === Number(rank))?.label ?? "—";
}

export const EXPORT_PURPOSES = [
  "DOLE / regional office report",
  "Employer request",
  "Internal review / planning",
  "Referral or placement follow-up",
  "Other",
];

/** Today's date (YYYY-MM-DD) in Philippine time. */
export function todayManila(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

// ── Types ────────────────────────────────────────────────────────────────────

export interface AdminUser {
  user_id: number | string;
  username: string;
  first_name: string | null;
  last_name: string | null;
  email: string;
  role: string;
}

export interface AdminJob {
  id: string;
  company: string;
  position: string;
  location: string;
  salaryRange: string;
  minAge: number;
  maxAge: number;
  minEducationRank: number;
  requiredSkills: string[];
  description: string;
  expiresOn: string; // "YYYY-MM-DD" or "" (never expires)
  employerEmail: string;
  active: boolean;
  expired: boolean;
  open: boolean;
  applicationCount: number;
  createdAt: string | null;
}

export interface Company {
  company: string;
  location: string;
  employerEmail: string;
  positions: number;
}

export interface PositionInput {
  position: string;
  minEducationRank: number | null;
  requiredSkills: string[];
  description: string;
  expiresOn: string;
}

export type ReferralStatus = "pending" | "sent" | "failed" | "no-employer";

export interface ApplicationRow {
  id: number;
  jobId: string;
  company: string;
  position: string;
  status: ReferralStatus;
  error: string | null;
  referredAt: string | null;
  appliedAt: string | null;
}

export interface ApplicantRow {
  id: number;
  submittedAt: string | null;
  name: string;
  email: string;
  contact: string;
  education: string;
  employmentStatus: string;
  resumeLink: string;
  applications: ApplicationRow[];
}

export interface ApplicantDetail extends ApplicantRow {
  firstName: string;
  middleName: string;
  lastName: string;
  address: string;
  birthday: string | null;
  gender: string;
  civilStatus: string;
  hasDisability: string;
  disabilityDetails: string | null;
  employmentType: string | null;
  employmentTypeDetail: string | null;
  monthsLookingForWork: number | null;
  unemployedReason: string | null;
  unemployedReasonDetail: string | null;
  ofwStatus: string;
  fourPsBeneficiary: string;
  preferredOccupation: string;
  preferredWorkLocation: string;
  languages: string[];
  otherLanguage: string | null;
  school: string;
  degree: string;
  skills: string[];
  consentGivenAt: string | null;
}

export interface ApplicantsPage {
  applicants: ApplicantRow[];
  total: number;
  page: number;
  lastPage: number;
}

export interface Filters {
  search: string;
  education: string;
  employment: string;
  referral_status: string;
  from: string;
  to: string;
}

export const EMPTY_FILTERS: Filters = {
  search: "",
  education: "",
  employment: "",
  referral_status: "",
  from: "",
  to: "",
};

export interface Stats {
  total: number;
  unemployed: number;
  returning: number;
  applications: number;
  byEmployment: Record<string, number>;
  byGender: Record<string, number>;
  byEducation: Record<string, number>;
  byAgeGroup: Record<string, number>;
  ofw: number;
  fourPs: number;
  pwd: number;
  topPositions: { label: string; count: number }[];
  referralStatus: Record<string, number>;
  byDay: Record<string, number>;
}

// ── Session ──────────────────────────────────────────────────────────────────

export const auth = {
  token(): string | null {
    try { return sessionStorage.getItem(TOKEN_KEY); } catch { return null; }
  },
  user(): AdminUser | null {
    try {
      const raw = sessionStorage.getItem(USER_KEY);
      return raw ? (JSON.parse(raw) as AdminUser) : null;
    } catch { return null; }
  },
  save(token: string, user: AdminUser): void {
    try {
      sessionStorage.setItem(TOKEN_KEY, token);
      sessionStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch { /* silent */ }
  },
  clear(): void {
    try {
      sessionStorage.removeItem(TOKEN_KEY);
      sessionStorage.removeItem(USER_KEY);
    } catch { /* silent */ }
  },
};

// ── HTTP helper ──────────────────────────────────────────────────────────────

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

type Query = Record<string, string | number | undefined>;

function buildUrl(path: string, query?: Query): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(query ?? {})) {
    if (v !== undefined && v !== "") qs.set(k, String(v));
  }
  const s = qs.toString();
  return `${API_BASE}${path}${s ? `?${s}` : ""}`;
}

/** Laravel answers { error } for our messages, { errors } for validation, { message } for the framework. */
function errorMessage(data: unknown): string {
  const d = data as { error?: unknown; message?: unknown; errors?: unknown } | null;
  if (!d) return FALLBACK_ERROR;
  if (typeof d.error === "string" && d.error) return d.error;
  if (d.errors && typeof d.errors === "object") {
    const first = Object.values(d.errors as Record<string, unknown>)[0];
    if (Array.isArray(first) && typeof first[0] === "string") return first[0];
  }
  if (typeof d.message === "string" && d.message) return d.message;
  return FALLBACK_ERROR;
}

function sessionExpired(): never {
  auth.clear();
  window.location.assign("/admin/login");
  throw new ApiError("Your session has expired. Please log in again.", 401);
}

async function request<T>(
  method: "GET" | "POST" | "PUT" | "PATCH",
  path: string,
  body?: unknown,
  query?: Query
): Promise<T> {
  const token = auth.token();
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(buildUrl(path, query), {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Cannot reach the server. Check your connection and that the backend is running.", 0);
  }

  const data = await res.json().catch(() => null);

  if (res.status === 401 && token) sessionExpired();
  if (!res.ok || (data && data.success === false)) {
    throw new ApiError(errorMessage(data), res.status);
  }

  return data as T;
}

// ── Endpoints ────────────────────────────────────────────────────────────────

export const api = {
  me: () => request<AdminUser>("GET", "/me"),
  logout: () => request<unknown>("POST", "/logout"),

  jobs: () => request<{ jobs: AdminJob[]; total: number }>("GET", "/admin/jobs"),
  companies: () => request<{ companies: Company[] }>("GET", "/admin/jobs/companies"),
  createCompany: (body: { company: string; location: string; employerEmail: string; positions: PositionInput[] }) =>
    request<{ ids: string[]; count: number }>("POST", "/admin/jobs", body),
  addPositions: (company: string, positions: PositionInput[]) =>
    request<{ ids: string[]; count: number }>("POST", "/admin/jobs/add-positions", { company, positions }),
  updateJob: (
    id: string,
    body: { company: string; location: string; employerEmail: string; positions: PositionInput[] }
  ) => request<{ job: AdminJob }>("PUT", `/admin/jobs/${id}`, body),
  setJobActive: (id: string, active: boolean) =>
    request<{ job: AdminJob }>("PATCH", `/admin/jobs/${id}/active`, { active }),

  applicants: (filters: Filters, page: number) =>
    request<ApplicantsPage>("GET", "/admin/applicants", undefined, { ...filters, page, per_page: 25 }),
  applicant: (id: number) => request<{ applicant: ApplicantDetail }>("GET", `/admin/applicants/${id}`),
  stats: (filters: Filters) => request<{ stats: Stats }>("GET", "/admin/applicants/stats", undefined, { ...filters }),
  retryReferral: (applicationId: number) =>
    request<{ status: string }>("POST", `/admin/applications/${applicationId}/retry-referral`),
};

export interface LoginChallenge {
  challenge: string;
  email: string; // masked, e.g. "a*****@gmail.com"
}

/** Step 1: password (+ Turnstile token). The server emails a 6-digit code and returns a challenge. */
export async function login(identifier: string, password: string, turnstileToken?: string): Promise<LoginChallenge> {
  const data = await request<{ requiresOtp?: boolean; challenge?: string; email?: string }>(
    "POST",
    "/admin/login",
    { identifier, password, turnstileToken: turnstileToken ?? "" }
  );

  if (!data.requiresOtp || !data.challenge) {
    throw new ApiError(FALLBACK_ERROR, 500);
  }

  return { challenge: data.challenge, email: data.email ?? "" };
}

/** Step 2: the 6-digit code from the email. Saves the session on success. */
export async function verifyLoginCode(challenge: string, code: string): Promise<AdminUser> {
  const data = await request<{ token: string; user: AdminUser }>("POST", "/login/verify-otp", { challenge, code });

  if (data.user.role !== "admin") {
    throw new ApiError("This account is not an administrator.", 403);
  }

  auth.save(data.token, data.user);
  return data.user;
}

/** Emails a fresh code (the server enforces a 60-second cooldown). */
export function resendLoginCode(challenge: string): Promise<unknown> {
  return request<unknown>("POST", "/login/resend-otp", { challenge });
}

/** Downloads the applicants CSV (current filters). The purpose is required and is written to the audit log. */
export async function downloadApplicantsCsv(filters: Filters, purpose: string, purposeDetail: string): Promise<void> {
  const token = auth.token();
  let res: Response;
  try {
    res = await fetch(buildUrl("/admin/applicants/export", { ...filters, purpose, purpose_detail: purposeDetail }), {
      headers: {
        Accept: "application/json, text/csv",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
    });
  } catch {
    throw new ApiError("Cannot reach the server. Check your connection and that the backend is running.", 0);
  }

  if (res.status === 401 && token) sessionExpired();
  if (!res.ok) {
    const data = await res.json().catch(() => null);
    throw new ApiError(errorMessage(data), res.status);
  }

  const blob = await res.blob();
  const match = /filename="?([^";]+)"?/i.exec(res.headers.get("Content-Disposition") ?? "");
  const fileName = match?.[1] ?? `Applicants_${todayManila()}.csv`;

  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, 1000);
}