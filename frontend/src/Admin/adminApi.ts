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

/** The employer's hiring decision on one application. */
export type HireStatus = "New" | "Interview" | "Hired" | "Not selected";
export const HIRE_STATUSES: HireStatus[] = ["New", "Interview", "Hired", "Not selected"];

export interface ApplicationRow {
  id: number;
  jobId: string;
  company: string;
  position: string;
  status: ReferralStatus;
  error: string | null;
  referredAt: string | null;
  appliedAt: string | null;
  hireStatus: HireStatus;
  employerNote: string | null;
  hireUpdatedAt: string | null;
  hireUpdatedBy: string | null;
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
  registrations: EventRegistrationRow[];   // Job Fair / LRA / SRA (no hiring status: employers only see a read-only list)
}

export type EventKind = "fair" | "lra" | "sra";

export interface EventRegistrationRow {
  id: number;
  kind: EventKind;
  kindLabel: string;                       // "Job Fair" | "LRA" | "SRA"
  eventName: string;
  eventDate: string | null;                // YYYY-MM-DD
  past: boolean;
  registeredAt: string | null;
  positions: { company: string; position: string }[];   // empty = registered without choosing a position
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

export interface ApplicantInput {
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  contact: string;
  address: string;
  birthday: string;               // YYYY-MM-DD
  gender: string;
  civilStatus: string;
  hasDisability: string;
  disabilityDetails: string;
  employmentStatus: string;
  employmentType: string;
  employmentTypeDetail: string;
  monthsLookingForWork: string;
  unemployedReason: string;
  unemployedReasonDetail: string;
  ofwStatus: string;
  fourPsBeneficiary: string;
  educationalAttainment: string;  // the label, e.g. "College Graduate"
  school: string;
  degree: string;
  preferredOccupation: string;
  preferredWorkLocation: string;
  languages: string[];
  otherLanguage: string;
  skills: string[];
  resumeLink: string;             // "" = no resume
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
  hire_status: string;
  source: string;   // "Applied through": "" | "jobs" | "fair" | "lra" | "sra"
  from: string;
  to: string;
}

export const EMPTY_FILTERS: Filters = {
  search: "",
  education: "",
  employment: "",
  referral_status: "",
  hire_status: "",
  source: "",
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
  hireStatus: Record<string, number>;
  byDay: Record<string, number>;
}

// ── Contact Us messages ──────────────────────────────────────────────────────

export type ContactStatus = "new" | "read" | "replied";

export interface ContactMessage {
  id: number;
  name: string;
  email: string;
  subject: string;
  message: string;
  status: ContactStatus;
  receivedAt: string | null;   // ISO 8601
  readAt: string | null;
  repliedAt: string | null;
  handledBy: string;
}

export interface ContactPage {
  messages: ContactMessage[];
  total: number;
  page: number;
  lastPage: number;
  counts: Record<ContactStatus, number>;
}

export type EmployerStatus = "pending" | "approved" | "rejected" | "disabled";

export interface EmployerDoc {
  id: number;
  name: string;
  type: string;
  size: number;
  url: string;
  uploadedAt: string | null;
}

export interface AdminEmployer {
  userId: number;
  name: string;
  email: string;
  position: string;
  status: EmployerStatus;
  reviewNote: string;
  reviewedAt: string | null;
  registeredAt: string | null;
  documents: EmployerDoc[];
  companies: string[];
}

export interface EmployersPage {
  employers: AdminEmployer[];
  counts: Record<string, number>;   // pending, approved, rejected, disabled, all
}

export interface EmployerActionResult {
  employer: AdminEmployer;
  emailSent?: boolean;              // only on approve / reject
  emailError?: string | null;
}

// ── Events (Job Fair now; LRA / SRA later use the same shapes) ───────────────

export interface AdminEventPosition {
  id: number;
  company: string;
  position: string;
  employerEmail: string;
  minEducationRank: number;
  requiredSkills: string[];
  description: string;
  registrantCount: number;
}

export interface AdminEvent {
  id: string;
  kind: string;
  name: string;
  imageLink: string;
  date: string;       // YYYY-MM-DD
  time: string;
  venue: string;
  deadline: string;   // YYYY-MM-DD or ""
  active: boolean;
  closed: boolean;    // deadline passed
  registrantCount: number;
  positions: AdminEventPosition[];
}

export interface EventInput {
  name: string;
  imageLink: string;
  date: string;
  time: string;
  venue: string;
  deadline: string;
  active: boolean;
}

export interface EventPositionInput {
  company: string;
  position: string;
  employerEmail: string;
  minEducationRank: number;
  requiredSkills: string[];
  description: string;
}

export interface EventRegistrant {
  registrationId: number;
  registeredAt: string | null;
  name: string;
  email: string;
  contact: string;
  address: string;
  birthday: string | null;
  gender: string;
  civilStatus: string;
  disability: string;
  employmentStatus: string;
  employmentType: string | null;
  ofw: string;
  fourPs: string;
  education: string;
  school: string;
  degree: string;
  preferredOccupation: string;
  preferredWorkLocation: string;
  languages: string;
  positions: string[];
}

// ── CDSP (school / institution visits) ───────────────────────────────────────

export type CdspStatus = "pending" | "approved" | "rejected" | "cancelled";

export const CDSP_GROUPS = ["Junior High School", "Senior High School", "College", "Faculty"];

export interface CdspHeadcount {
  label: string;
  female: number;
  male: number;
}

export interface AdminCdsp {
  id: number;
  status: CdspStatus;
  statusReason: string;
  institution: string;
  eventDate: string;          // YYYY-MM-DD
  timeRange: string;
  teacherName: string;
  teacherEmail: string;
  teacherContact: string;
  teacherPosition: string;
  groups: string[];           // groups the teacher asked for
  headcounts: CdspHeadcount[];// entered counts, or the groups with 0 / 0 until the admin fills them in
  hasHeadcounts: boolean;
  topics: string[];
  photos: string[];           // Google Drive share links
  submittedAt: string | null;
  reviewedBy: string;
  reviewedAt: string | null;
}

export interface CdspList {
  activities: AdminCdsp[];
  counts: Record<CdspStatus, number>;
  groups: string[];
}

/** Admin add / edit. Keys match the server (snake_case). */
export interface CdspInput {
  institution: string;
  event_date: string;
  time_range: string;
  teacher_name: string;
  teacher_email: string;
  teacher_contact: string;
  teacher_position: string;
  headcounts: CdspHeadcount[];
  topics: string[];
  photos: string[];
}

export type CdspPeriod = "full" | "am" | "pm";

export interface CdspUnavailable {
  id: number;
  date: string;               // YYYY-MM-DD
  period: CdspPeriod;
  label: string;
}

export interface CdspUnavailableInput {
  date: string;
  period: CdspPeriod;
  label: string;
}

/** approve / reject / cancel: the status is saved even when the email to the teacher fails. */
export interface CdspStatusResult {
  success: boolean;
  emailError?: string;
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
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE",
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
  updateApplicant: (id: number, body: ApplicantInput) =>
    request<{ success: boolean }>("PUT", `/admin/applicants/${id}`, body),
  /** Permanent: removes the applicant and all their applications and event registrations. */
  deleteApplicant: (id: number) =>
    request<{ success: boolean }>("DELETE", `/admin/applicants/${id}`),

  contactMessages: (status: string, search: string, page: number) =>
    request<ContactPage>("GET", "/admin/contact", undefined, { status, search, page }),
  setContactStatus: (id: number, status: ContactStatus) =>
    request<{ message: ContactMessage }>("PATCH", `/admin/contact/${id}/status`, { status }),
  deleteContactMessage: (id: number) =>
    request<{ success: boolean }>("DELETE", `/admin/contact/${id}`),

  employers: (status: string, search: string) =>
    request<EmployersPage>("GET", "/admin/employers", undefined, { status, search }),
  approveEmployer: (id: number) =>
    request<EmployerActionResult>("POST", `/admin/employers/${id}/approve`),
  rejectEmployer: (id: number, note: string) =>
    request<EmployerActionResult>("POST", `/admin/employers/${id}/reject`, { note }),
  disableEmployer: (id: number, note: string) =>
    request<EmployerActionResult>("POST", `/admin/employers/${id}/disable`, { note }),
  enableEmployer: (id: number) =>
    request<EmployerActionResult>("POST", `/admin/employers/${id}/enable`),
  deleteEmployer: (id: number) =>
    request<{ success: boolean }>("DELETE", `/admin/employers/${id}`),

  events: (kind: string) => request<{ events: AdminEvent[] }>("GET", `/admin/events/${kind}`),
  createEvent: (kind: string, body: EventInput) =>
    request<{ id: string }>("POST", `/admin/events/${kind}`, body),
  updateEvent: (kind: string, id: string, body: EventInput) =>
    request<{ success: boolean }>("PUT", `/admin/events/${kind}/${id}`, body),
  setEventActive: (kind: string, id: string, active: boolean) =>
    request<{ success: boolean }>("PATCH", `/admin/events/${kind}/${id}/active`, { active }),
  deleteEvent: (kind: string, id: string) =>
    request<{ success: boolean }>("DELETE", `/admin/events/${kind}/${id}`),
  addEventPosition: (kind: string, id: string, body: EventPositionInput) =>
    request<{ id: number }>("POST", `/admin/events/${kind}/${id}/positions`, body),
  updateEventPosition: (kind: string, id: string, pid: number, body: EventPositionInput) =>
    request<{ success: boolean }>("PUT", `/admin/events/${kind}/${id}/positions/${pid}`, body),
  removeEventPosition: (kind: string, id: string, pid: number) =>
    request<{ success: boolean }>("DELETE", `/admin/events/${kind}/${id}/positions/${pid}`),
  cdspList: (status: string) => request<CdspList>("GET", "/admin/cdsp", undefined, { status }),
  cdspCreate: (body: CdspInput) => request<{ id: number }>("POST", "/admin/cdsp", body),
  cdspUpdate: (id: number, body: CdspInput) => request<{ success: boolean }>("PUT", `/admin/cdsp/${id}`, body),
  cdspApprove: (id: number) => request<CdspStatusResult>("POST", `/admin/cdsp/${id}/approve`),
  cdspReject: (id: number, reason: string) => request<CdspStatusResult>("POST", `/admin/cdsp/${id}/reject`, { reason }),
  cdspCancel: (id: number, reason: string) => request<CdspStatusResult>("POST", `/admin/cdsp/${id}/cancel`, { reason }),
  cdspDelete: (id: number) => request<{ success: boolean }>("DELETE", `/admin/cdsp/${id}`),
  cdspUnavailable: () => request<{ dates: CdspUnavailable[] }>("GET", "/admin/cdsp/unavailable"),
  cdspAddUnavailable: (body: CdspUnavailableInput) => request<{ id: number }>("POST", "/admin/cdsp/unavailable", body),
  cdspUpdateUnavailable: (id: number, body: CdspUnavailableInput) =>
    request<{ success: boolean }>("PUT", `/admin/cdsp/unavailable/${id}`, body),
  cdspRemoveUnavailable: (id: number) => request<{ success: boolean }>("DELETE", `/admin/cdsp/unavailable/${id}`),

  eventRegistrants: (kind: string, id: string) =>
    request<{ event: { id: string; name: string }; registrants: EventRegistrant[] }>(
      "GET", `/admin/events/${kind}/${id}/registrants`),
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