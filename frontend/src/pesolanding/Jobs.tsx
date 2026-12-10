/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useRef, useCallback, useMemo } from "react";
import { useNavigate } from "react-router-dom";
import isEmail from "validator/lib/isEmail";
import { isDisposableEmail, preloadDisposableDomainsWhenIdle } from "../utils/disposableEmail";
import JobsDesign from "../pesolanding/JobsDesign";
import { verifyEmailWithGoogle } from "../utils/googleVerify";

// ── Types ────────────────────────────────────────────────────────────────────

export interface JobListing {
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
  /**
   * "YYYY-MM-DD", the last day applications are accepted (Philippine time).
   * Empty string = the position never expires. Set by the admin; the server
   * (JobApplicantController) re-checks it on submit.
   */
  expiresOn: string;
}

export interface FormState {
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  contact: string;
  address: string;
  resumeLink: string;
  education: number;
  skills: string[];
  birthday: string;
  gender: string;
  civilStatus: string;
  hasDisability: string;
  disabilityDetails: string;
  employmentStatus: string;
  // Employed only
  employmentType: string;
  employmentTypeDetail: string;
  // Unemployed only (monthsLookingForWork is kept as digits-only text)
  monthsLookingForWork: string;
  unemployedReason: string;
  unemployedReasonDetail: string;
  ofwStatus: string;
  fourPsBeneficiary: string;
  preferredOccupation: string;
  preferredWorkLocation: string;
  languages: string[];
  otherLanguage: string;
  school: string;
  degree: string;
  consentGiven: boolean;
}

export interface JobResult {
  jobId: string;
  status: "qualified" | "not-qualified";
  issues: string[];
}

/** What the "Welcome back" card shows (answer of /otp/verify and /jobs/add-positions). */
export interface ReturningApplicant {
  name: string;
  appliedOn: string;            // "YYYY-MM-DD"
  contactMasked: string;
  resumeLink: string;
  education: string;            // education label
  preferredOccupation: string;
  positions: { label: string; status: "" | "sent" | "failed" | "no-employer" }[];
  appliedJobIds: string[];
}

export type FlowMode = "new" | "returning";

// ── Data ─────────────────────────────────────────────────────────────────────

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

export const GENDER_OPTIONS = ["Male", "Female"];

export const CIVIL_STATUS_OPTIONS = ["Single", "Married", "Widowed", "Separated", "Divorced"];

export const DISABILITY_OPTIONS = ["None", "Yes"];

export const EMPLOYMENT_STATUS_OPTIONS = ["Employed", "Unemployed"];

// ── Employment sub-options ────────────────────────────────────────────────────
// These lists must match JobApplicantService (EMPLOYED_TYPES / UNEMPLOYED_REASONS)
// exactly (same spelling, same capitalisation).

export const EMPLOYED_TYPE_OPTIONS = [
  "Wage employed",
  "Self-employed",
  "Fisherman/Fisherfolk",
  "Vendor/Retailer",
  "Home-based worker",
  "Transport",
  "Domestic worker",
  "Freelancer",
  "Artisan/Craft worker",
  "Other",
];

/** Employed types that also need typed details. */
export const EMPLOYED_NEEDS_DETAIL = ["Self-employed", "Other"];

export const UNEMPLOYED_ABROAD = "Terminated/Laid off (abroad)";

export const UNEMPLOYED_REASON_OPTIONS = [
  "New entrant/Fresh graduate",
  "Finished contract",
  "Resigned",
  "Retired",
  "Terminated/Laid off due to calamity",
  "Terminated/Laid off (local)",
  UNEMPLOYED_ABROAD,
  "Others",
];

/** Unemployed reasons that also need typed details (country for abroad, text for Others). */
export const UNEMPLOYED_NEEDS_DETAIL = [UNEMPLOYED_ABROAD, "Others"];

// Same limits as JobApplicantService (MAX_FREE_TEXT_WORDS, MAX_FREE_TEXT_CHARS,
// MIN/MAX_MONTHS). Change them in both places.
export const MAX_FREE_TEXT_WORDS = 150;
export const MAX_FREE_TEXT_CHARS = 1000;
export const MIN_MONTHS_LOOKING  = 0;
export const MAX_MONTHS_LOOKING  = 250;

/**
 * Number of words in a typed box. Whitespace runs count as one space and the
 * ends are trimmed, exactly like the server does.
 */
export function countWords(value: string): number {
  const t = String(value ?? "").replace(/\s+/g, " ").trim();
  return t ? t.split(" ").length : 0;
}

/** One problem with a typed "please specify" box, or null when it is fine. */
function freeTextProblem(label: string, value: string, required: boolean): string | null {
  const v = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!v) return required ? `${label} is required.` : null;
  if (countWords(v) > MAX_FREE_TEXT_WORDS) {
    return `${label} is too long (maximum ${MAX_FREE_TEXT_WORDS} words).`;
  }
  if (v.length > MAX_FREE_TEXT_CHARS) {
    return `${label} is too long (maximum ${MAX_FREE_TEXT_CHARS} characters).`;
  }
  return null;
}

export const OFW_STATUS_OPTIONS = ["Yes", "No"];

export const FOUR_PS_OPTIONS = ["Yes", "No"];

export const LANGUAGE_OPTIONS = ["Filipino", "English", "Hiligaynon/Ilonggo", "Cebuano", "Others"];

/**
 * Common Philippine degree/course programs, used to power the Degree/Course
 * dropdown on Step 2. This is a suggestion list only — applicants can still
 * type any value not present here.
 */
export const DEGREE_OPTIONS = [
  "BS Accountancy",
  "BS Accounting Information System",
  "BS Agriculture",
  "BS Agricultural Engineering",
  "BS Architecture",
  "BS Biology",
  "BS Business Administration",
  "BS Civil Engineering",
  "BS Computer Engineering",
  "BS Computer Science",
  "BS Criminology",
  "BS Education",
  "BS Electrical Engineering",
  "BS Electronics Engineering",
  "BS Elementary Education",
  "BS Fisheries",
  "BS Hospitality Management",
  "BS Industrial Engineering",
  "BS Information Technology",
  "BS Marine Engineering",
  "BS Marine Transportation",
  "BS Mechanical Engineering",
  "BS Midwifery",
  "BS Nursing",
  "BS Nutrition and Dietetics",
  "BS Office Administration",
  "BS Pharmacy",
  "BS Psychology",
  "BS Public Administration",
  "BS Secondary Education",
  "BS Social Work",
  "BS Tourism Management",
  "Bachelor of Arts in Communication",
  "Bachelor of Arts in Political Science",
  "Bachelor of Elementary Education",
  "Bachelor of Secondary Education",
];

// ── Field limits & format rules ───────────────────────────────────────────────
// These mirror the checks in the Laravel controller, so mistakes are caught in
// the browser before a round trip. The server still enforces all of them. If
// you change a number here, change it in JobApplicantController too (and the
// maxLength on the inputs in JobsDesign.tsx comes from LIMITS).

export const LIMITS = {
  name: 60,
  email: 254,
  contact: 20,
  address: 300,
  disabilityDetails: 300,
  occupation: 100,
  location: 100,
  school: 150,
  degree: 150,
  otherLanguage: 40,
  resume: 500,
} as const;

// Names: no digits and none of the symbols that never belong in a name
// (keeps Ñ, hyphens, apostrophes, periods and "N/A").
const NAME_RE = /^[^0-9<>=@#$%^&*()[\]{}|\\~"`;:?!+_]+$/;

// Phone: digits, spaces, +, -, () — 7 to 20 characters, starting with a digit or +.
export const PHONE_RE = /^[+0-9][0-9 ()+-]{6,19}$/;

export const MIN_APPLICANT_AGE = 18;
export const MAX_APPLICANT_AGE = 100;

// ── Email verification (OTP) ──────────────────────────────────────────────────
// Cloudflare Turnstile site key (public). The widget lives in JobsDesign; the
// server checks the token through the Apps Script relay.
export const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;

/** Seconds before "Resend code" works again (the server enforces 60 as well). */
export const OTP_RESEND_SECONDS = 60;

const OTP_SCOPE = "jobs";
const OTP_FORM_LABEL = "PESO Capiz Job Application";

const NO_VERIFY_MESSAGE = "Your email verification has expired. Please verify your email again.";

// ── Position expiration (per job) ─────────────────────────────────────────────
// Each position can carry its own "Expires On" date. A position accepts
// applications through the END of that day (Philippine time). The server hides
// expired positions and refuses them on submit, so these helpers only keep the
// page honest while it is open (for example, a position that expires at
// midnight while someone is filling in the form). They can't be used to bypass
// the real check.
//
// There is no global application deadline: the page closes by itself when no
// open positions are left (see JobsDesign).

/** Today's date (YYYY-MM-DD) in Philippine time. */
export function todayManila(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

/** True once the end of the position's expiry day has passed. A blank expiry never expires. */
export function isJobExpired(job: Pick<JobListing, "expiresOn">): boolean {
  return !!job.expiresOn && todayManila() > job.expiresOn;
}

/** "October 30, 2026" for a YYYY-MM-DD expiry, in Philippine time. Empty string when there is none. */
export function formatExpiry(expiresOn: string): string {
  if (!expiresOn) return "";
  const d = new Date(expiresOn + "T12:00:00+08:00");
  if (Number.isNaN(d.getTime())) return expiresOn;
  return d.toLocaleDateString("en-PH", {
    year:     "numeric",
    month:    "long",
    day:      "numeric",
    timeZone: "Asia/Manila",
  });
}

/**
 * Whole days left including today (0 = last day, 1 = tomorrow is the last day...),
 * or null when the position has no expiry or has already expired.
 */
export function daysUntilExpiry(job: Pick<JobListing, "expiresOn">): number | null {
  if (!job.expiresOn || isJobExpired(job)) return null;
  const end   = new Date(job.expiresOn + "T00:00:00+08:00").getTime();
  const start = new Date(todayManila() + "T00:00:00+08:00").getTime();
  if (Number.isNaN(end) || Number.isNaN(start)) return null;
  return Math.max(0, Math.round((end - start) / (1000 * 60 * 60 * 24)));
}

/** Short label for the form, e.g. "Apply until October 30, 2026". Empty when the position never expires. */
export function expiryLabel(job: Pick<JobListing, "expiresOn">): string {
  if (!job.expiresOn) return "";
  if (isJobExpired(job)) return `Closed on ${formatExpiry(job.expiresOn)}`;
  const left = daysUntilExpiry(job);
  if (left === 0) return "Last day to apply — closes today";
  return `Apply until ${formatExpiry(job.expiresOn)}`;
}

/** Exact message shown when a selected position has expired (the results list uses it). */
export const JOB_EXPIRED_ISSUE = "Applications for this position have closed.";

const EMPTY_FORM: FormState = {
  firstName: "",
  middleName: "",
  lastName: "",
  email: "",
  contact: "",
  address: "",
  resumeLink: "",
  education: 0,
  skills: [],
  birthday: "",
  gender: "",
  civilStatus: "",
  hasDisability: "",
  disabilityDetails: "",
  employmentStatus: "",
  employmentType: "",
  employmentTypeDetail: "",
  monthsLookingForWork: "",
  unemployedReason: "",
  unemployedReasonDetail: "",
  ofwStatus: "",
  fourPsBeneficiary: "",
  preferredOccupation: "",
  preferredWorkLocation: "",
  languages: [],
  otherLanguage: "",
  school: "",
  degree: "",
  consentGiven: false,
};

// ── Laravel API ───────────────────────────────────────────────────────────────
// VITE_API_URL is the backend root, e.g. http://127.0.0.1:8000 (the same value
// axiosInstance.ts uses). "/api" is added here, and a trailing "/api" in the
// variable is tolerated.
//   GET  {API}/jobs                  open positions
//   POST {API}/otp/send              email a 6-digit code (needs a Turnstile token)
//   POST {API}/otp/verify            check the code, get a verification token
//   POST {API}/jobs/apply            NEW applicant (needs the token)
//   POST {API}/jobs/add-positions    RETURNING applicant adds positions (needs the token)
//   POST {API}/jobs/update-details   RETURNING applicant changes contact / resume (needs the token)

const API_BASE = `${(
  (import.meta.env.VITE_API_URL as string | undefined) ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "").replace(/\/api$/, "")}/api`;

export const JOBS_API = `${API_BASE}/jobs`;
const OTP_API = `${API_BASE}/otp`;

const JSON_HEADERS = { "Content-Type": "application/json", Accept: "application/json" };

interface ApiData {
  success?: boolean;
  error?: string;
  message?: string;
  token?: string;
  returningApplicant?: ReturningApplicant | null;
}

interface ApiResult {
  status: number;            // 0 = the request never got an answer
  data: ApiData | null;
}

async function postJson(url: string, body: unknown): Promise<ApiResult> {
  try {
    const res  = await fetch(url, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(body) });
    const data = (await res.json().catch(() => null)) as ApiData | null;
    return { status: res.status, data };
  } catch {
    return { status: 0, data: null };
  }
}

/** Laravel sends { error } for our messages and { message } for throttling / framework errors. */
function errorFrom(r: ApiResult): string {
  if (r.status === 0) return "Network error — please check your connection and try again.";
  if (r.status === 429) return "Too many attempts. Please wait a moment and try again.";
  return r.data?.error || r.data?.message || "Something went wrong. Please try again.";
}

// ── Fetch jobs (admin-managed, stored in the job_listings table) ──────────────
// The server only returns OPEN jobs (switched on and not expired) and never
// includes employer emails.

export async function fetchJobs(): Promise<JobListing[]> {
  const res  = await fetch(JOBS_API, { headers: { Accept: "application/json" } });
  const data = await res.json().catch(() => null);
  if (!data?.success) throw new Error(data?.error || data?.message || "Could not load available positions.");

  return (data.jobs as JobListing[]).map(j => ({
    ...j,
    minAge: Number(j.minAge),
    maxAge: Number(j.maxAge),
    minEducationRank: Number(j.minEducationRank),
    requiredSkills: Array.isArray(j.requiredSkills) ? j.requiredSkills : [],
    salaryRange: j.salaryRange || "",
    description: j.description || "",
    // Older server versions don't send this field: treat it as "never expires".
    expiresOn: typeof j.expiresOn === "string" && /^\d{4}-\d{2}-\d{2}$/.test(j.expiresOn) ? j.expiresOn : "",
  }));
}

// ── Email verification calls ──────────────────────────────────────────────────

/** POST /api/otp/send. Always resolves; never throws. */
export async function sendOtp(
  email: string,
  turnstileToken: string
): Promise<{ success: boolean; error?: string }> {
  const r = await postJson(`${OTP_API}/send`, {
    scope: OTP_SCOPE,
    email: email.trim().toLowerCase(),
    turnstileToken,
    formLabel: OTP_FORM_LABEL,
  });
  return r.data?.success ? { success: true } : { success: false, error: errorFrom(r) };
}

/** POST /api/otp/verify. Always resolves; never throws. */
export async function verifyOtp(
  email: string,
  code: string
): Promise<{ success: boolean; error?: string; token?: string; returningApplicant?: ReturningApplicant | null }> {
  const r = await postJson(`${OTP_API}/verify`, {
    scope: OTP_SCOPE,
    email: email.trim().toLowerCase(),
    code: code.trim(),
  });

  if (r.data?.success && typeof r.data.token === "string") {
    return { success: true, token: r.data.token, returningApplicant: r.data.returningApplicant ?? null };
  }
  return { success: false, error: errorFrom(r) };
}

// ── Payload builder ───────────────────────────────────────────────────────────
// Only job IDS are sent. The server looks up company/position/employer email
// from the database itself, so the browser can't spoof them.
//
// Only the employment answers that belong to the chosen status are sent. The
// server ignores the rest anyway; this just keeps the request clean.

export function buildSubmissionPayload(form: FormState, chosenJobIds: string[], verificationToken: string) {
  const isEmployed   = form.employmentStatus === "Employed";
  const isUnemployed = form.employmentStatus === "Unemployed";

  const employedNeedsDetail   = isEmployed && EMPLOYED_NEEDS_DETAIL.includes(form.employmentType);
  const unemployedNeedsDetail = isUnemployed && UNEMPLOYED_NEEDS_DETAIL.includes(form.unemployedReason);

  return {
    firstName: form.firstName.trim(),
    middleName: form.middleName.trim(),
    lastName: form.lastName.trim(),
    email: form.email.trim().toLowerCase(),
    contact: form.contact.trim(),
    address: form.address.trim(),
    birthday: form.birthday,
    gender: form.gender,
    civilStatus: form.civilStatus,
    hasDisability: form.hasDisability,
    disabilityDetails: form.disabilityDetails.trim(),
    employmentStatus: form.employmentStatus,
    employmentType: isEmployed ? form.employmentType : "",
    employmentTypeDetail: employedNeedsDetail ? form.employmentTypeDetail.trim() : "",
    monthsLookingForWork: isUnemployed ? form.monthsLookingForWork.trim() : "",
    unemployedReason: isUnemployed ? form.unemployedReason : "",
    unemployedReasonDetail: unemployedNeedsDetail ? form.unemployedReasonDetail.trim() : "",
    ofwStatus: form.ofwStatus,
    fourPsBeneficiary: form.fourPsBeneficiary,
    preferredOccupation: form.preferredOccupation.trim(),
    preferredWorkLocation: form.preferredWorkLocation.trim(),
    languages: form.languages,
    otherLanguage: form.otherLanguage.trim(),
    school: form.school.trim(),
    degree: form.degree.trim(),
    education: form.education,
    skills: form.skills,
    resumeLink: form.resumeLink.trim(),
    chosenJobIds,
    // The server requires this and stores consent_given_at.
    consentGiven: form.consentGiven,
    // Proof that this browser verified the email (the server checks it).
    verificationToken,
  };
}

// ── Submissions ───────────────────────────────────────────────────────────────

interface SubmitResult {
  success: boolean;
  error?: string;
  /** 401 = the verification token is missing or expired. */
  status: number;
  returningApplicant?: ReturningApplicant | null;
}

function toSubmitResult(r: ApiResult): SubmitResult {
  if (r.data?.success) {
    return { success: true, status: r.status, returningApplicant: r.data.returningApplicant ?? null };
  }
  return { success: false, status: r.status, error: errorFrom(r) };
}

/** POST /api/jobs/apply (NEW applicant). Always resolves; never throws. */
export async function submitApplication(
  form: FormState,
  chosenJobIds: string[],
  verificationToken: string
): Promise<SubmitResult> {
  return toSubmitResult(
    await postJson(`${JOBS_API}/apply`, buildSubmissionPayload(form, chosenJobIds, verificationToken))
  );
}

/** POST /api/jobs/add-positions (RETURNING applicant). Always resolves; never throws. */
export async function submitAddPositions(
  email: string,
  chosenJobIds: string[],
  skills: string[],
  verificationToken: string
): Promise<SubmitResult> {
  return toSubmitResult(
    await postJson(`${JOBS_API}/add-positions`, {
      email: email.trim().toLowerCase(),
      chosenJobIds,
      skills,
      consentGiven: true,   // the box is checked before this is called
      verificationToken,
    })
  );
}

/** POST /api/jobs/update-details (contact number and/or resume link). Always resolves; never throws. */
export async function submitUpdateDetails(
  email: string,
  contact: string,
  resumeLink: string,
  verificationToken: string
): Promise<SubmitResult> {
  return toSubmitResult(
    await postJson(`${JOBS_API}/update-details`, {
      email: email.trim().toLowerCase(),
      contact: contact.trim(),
      resumeLink: resumeLink.trim(),
      verificationToken,
    })
  );
}

// ── Validation ────────────────────────────────────────────────────────────────

// Throwaway-email check: the 2 MB domain list downloads in the background (see utils/disposableEmail).
preloadDisposableDomainsWhenIdle();
export { isDisposableEmail };

const POPULAR_EMAIL_DOMAINS = [
  "gmail.com",
  "yahoo.com",
  "hotmail.com",
  "outlook.com",
  "icloud.com",
  "aol.com",
  "protonmail.com",
  "live.com",
  "msn.com",
];

function levenshteinDistance(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));

  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;

  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      if (a[i - 1] === b[j - 1]) {
        dp[i][j] = dp[i - 1][j - 1];
      } else {
        dp[i][j] = 1 + Math.min(dp[i - 1][j], dp[i][j - 1], dp[i - 1][j - 1]);
      }
    }
  }
  return dp[m][n];
}

export function findLikelyDomainTypo(value: string): string | null {
  const domain = value.trim().split("@")[1]?.toLowerCase();
  if (!domain) return null;
  if (POPULAR_EMAIL_DOMAINS.includes(domain)) return null;

  for (const popular of POPULAR_EMAIL_DOMAINS) {
    const distance = levenshteinDistance(domain, popular);
    if (distance > 0 && distance <= 2) {
      return popular;
    }
  }
  return null;
}

/**
 * The first problem with an email address, or null when it is fine. Used by the
 * verification step and by getStep1Issues. The messages start with fixed text
 * because JobsDesign matches them by prefix:
 *   "Email address" / "Please enter a valid email" / "Temporary/disposable" / "Did you mean"
 */
export function getEmailIssue(email: string): string | null {
  const v = email.trim();

  if (!v) return "Email address is required.";
  if (v.length > LIMITS.email || !isEmail(v)) return "Please enter a valid email address.";
  if (isDisposableEmail(v)) {
    return "Temporary/disposable email addresses are not allowed. Please use a permanent email.";
  }

  const suggestedDomain = findLikelyDomainTypo(v);
  if (suggestedDomain) {
    const [localPart] = v.split("@");
    return `Did you mean ${localPart}@${suggestedDomain}? Please double-check your email for typos.`;
  }

  return null;
}

/**
 * Google Drive / Docs link that points at a real file or folder. Same rule as
 * JobApplicantService::isDriveLink: https only, a Drive/Docs host, a file or
 * folder id of at least 10 characters, no spaces, and no longer than LIMITS.resume.
 */
export function isValidGDriveLink(value: string): boolean {
  const v = value.trim();
  if (!v || v.length > LIMITS.resume || /\s/.test(v)) return false;

  try {
    const url  = new URL(v);
    if (url.protocol !== "https:") return false;

    const host = url.hostname.toLowerCase();
    if (host !== "drive.google.com" && host !== "docs.google.com") return false;

    if (host === "drive.google.com") {
      return (
        /^\/file\/d\/[A-Za-z0-9_-]{10,}/.test(url.pathname) ||
        /^\/drive\/folders\/[A-Za-z0-9_-]{10,}/.test(url.pathname) ||
        /^[A-Za-z0-9_-]{10,}$/.test(url.searchParams.get("id") ?? "")
      );
    }
    if (host === "docs.google.com") {
      return /^\/(document|presentation|spreadsheets|forms)\/d\/[A-Za-z0-9_-]{10,}/.test(
        url.pathname
      );
    }
    return false;
  } catch {
    return false;
  }
}

// ── Age helpers ───────────────────────────────────────────────────────────────

/** True only for a real calendar date written as YYYY-MM-DD (rejects 2000-02-31). */
export function isRealIsoDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value.trim());
  if (!m) return false;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
}

export function calculateAge(birthday: string): number | null {
  const trimmed = birthday.trim();
  if (!trimmed || !isRealIsoDate(trimmed)) return null;

  const dob = new Date(trimmed + "T00:00:00");
  if (isNaN(dob.getTime())) return null;

  const today = new Date();
  let age = today.getFullYear() - dob.getFullYear();
  const hasHadBirthdayThisYear =
    today.getMonth() > dob.getMonth() ||
    (today.getMonth() === dob.getMonth() && today.getDate() >= dob.getDate());
  if (!hasHadBirthdayThisYear) age--;

  return age;
}

/**
 * Problems with the employment sub-questions. The messages start with fixed
 * text because JobsDesign matches them by prefix to show each one under the
 * right field:
 *   "Please select your type of employment"
 *   "Employment details"
 *   "Months looking for work"
 *   "Please select your reason for unemployment"
 *   "Country" / "Reason details"
 */
function getEmploymentIssues(form: FormState): string[] {
  const issues: string[] = [];

  if (form.employmentStatus === "Employed") {
    if (!form.employmentType) {
      issues.push("Please select your type of employment.");
    } else if (!EMPLOYED_TYPE_OPTIONS.includes(form.employmentType)) {
      issues.push("Please select your type of employment from the list.");
    } else if (EMPLOYED_NEEDS_DETAIL.includes(form.employmentType)) {
      const p = freeTextProblem("Employment details", form.employmentTypeDetail, true);
      if (p) issues.push(p);
    }
  }

  if (form.employmentStatus === "Unemployed") {
    const months = form.monthsLookingForWork.trim();
    if (!months) {
      issues.push("Months looking for work is required.");
    } else if (!/^\d{1,3}$/.test(months)) {
      issues.push("Months looking for work must be a whole number.");
    } else {
      const n = Number(months);
      if (n < MIN_MONTHS_LOOKING || n > MAX_MONTHS_LOOKING) {
        issues.push(`Months looking for work must be between ${MIN_MONTHS_LOOKING} and ${MAX_MONTHS_LOOKING}.`);
      }
    }

    if (!form.unemployedReason) {
      issues.push("Please select your reason for unemployment.");
    } else if (!UNEMPLOYED_REASON_OPTIONS.includes(form.unemployedReason)) {
      issues.push("Please select your reason for unemployment from the list.");
    } else if (UNEMPLOYED_NEEDS_DETAIL.includes(form.unemployedReason)) {
      const label = form.unemployedReason === UNEMPLOYED_ABROAD ? "Country" : "Reason details";
      const p = freeTextProblem(label, form.unemployedReasonDetail, true);
      if (p) issues.push(p);
    }
  }

  return issues;
}

export function getStep1Issues(form: FormState): string[] {
  const issues: string[] = [];

  if (!form.firstName.trim()) issues.push("First name is required.");
  if (!form.middleName.trim()) issues.push("Middle name is required.");
  if (!form.lastName.trim())  issues.push("Last name is required.");

  // Names: no digits or symbols, and within the length limit.
  const nameParts: [string, string][] = [
    ["First name", form.firstName],
    ["Middle name", form.middleName],
    ["Last name", form.lastName],
  ];
  for (const [label, value] of nameParts) {
    const v = value.trim();
    if (!v) continue;
    if (v.length > LIMITS.name) {
      issues.push(`${label} is too long (maximum ${LIMITS.name} characters).`);
    } else if (!NAME_RE.test(v)) {
      issues.push(`${label} contains invalid characters.`);
    }
  }

  const emailIssue = getEmailIssue(form.email);
  if (emailIssue) issues.push(emailIssue);

  if (!form.contact.trim()) {
    issues.push("Contact number is required.");
  } else if (!PHONE_RE.test(form.contact.trim())) {
    issues.push("Please enter a valid contact number (digits, +, spaces or dashes).");
  }

  if (!form.address.trim()) {
    issues.push("Address is required.");
  } else if (form.address.trim().length > LIMITS.address) {
    issues.push(`Address is too long (maximum ${LIMITS.address} characters).`);
  }

  if (!form.birthday.trim()) {
    issues.push("Birthday is required.");
  } else {
    const age = calculateAge(form.birthday);
    if (age === null || age > MAX_APPLICANT_AGE) {
      issues.push("Please enter a valid birthday.");
    } else if (age < MIN_APPLICANT_AGE) {
      issues.push(`You must be at least ${MIN_APPLICANT_AGE} years old to apply.`);
    }
  }

  if (!form.gender.trim()) issues.push("Gender is required.");
  if (!form.civilStatus.trim()) issues.push("Civil status is required.");
  if (!form.hasDisability.trim()) issues.push("Please indicate if you have a disability.");
  if (!form.employmentStatus.trim()) issues.push("Employment status is required.");

  // Employed / Unemployed sub-questions
  issues.push(...getEmploymentIssues(form));

  if (!form.ofwStatus.trim()) issues.push("OFW status is required.");
  if (!form.fourPsBeneficiary.trim()) issues.push("Please indicate if you are a 4Ps beneficiary.");

  if (!form.preferredOccupation.trim()) {
    issues.push("Preferred occupation is required.");
  } else if (form.preferredOccupation.trim().length > LIMITS.occupation) {
    issues.push(`Preferred occupation is too long (maximum ${LIMITS.occupation} characters).`);
  }

  if (!form.preferredWorkLocation.trim()) {
    issues.push("Preferred work location is required.");
  } else if (form.preferredWorkLocation.trim().length > LIMITS.location) {
    issues.push(`Preferred work location is too long (maximum ${LIMITS.location} characters).`);
  }

  if (form.languages.length === 0) issues.push("Please select at least one language you're proficient in.");
  if (form.languages.includes("Others") && !form.otherLanguage.trim()) {
    issues.push("Please specify your other language(s).");
  }

  return issues;
}

export function getPersonalIssues(form: FormState): string[] {
  const issues = getStep1Issues(form);

  if (!form.school.trim()) {
    issues.push("School name is required.");
  } else if (form.school.trim().length > LIMITS.school) {
    issues.push(`School name is too long (maximum ${LIMITS.school} characters).`);
  }

  if (!form.degree.trim()) {
    issues.push("Degree/Course is required.");
  } else if (form.degree.trim().length > LIMITS.degree) {
    issues.push(`Degree/Course is too long (maximum ${LIMITS.degree} characters).`);
  }

  if (!form.resumeLink.trim()) {
    issues.push("Resume link is required.");
  } else if (!isValidGDriveLink(form.resumeLink.trim())) {
    issues.push("Resume link must be a valid Google Drive link.");
  }

  if (!form.consentGiven) issues.push("You must agree to the data privacy consent before submitting.");

  return issues;
}

/** Qualification issues specific to one job. */
export function getJobIssues(job: JobListing, form: FormState): string[] {
  const issues: string[] = [];

  // A position can expire while the page is open. The server refuses it too.
  if (isJobExpired(job)) {
    issues.push(JOB_EXPIRED_ISSUE);
  }

  if (form.education === 0) {
    issues.push("Educational attainment is required.");
  } else if (form.education < job.minEducationRank) {
    const required = EDUCATION_LEVELS.find(e => e.rank === job.minEducationRank)?.label;
    issues.push(`Requires at least: ${required}.`);
  }

  const missingSkills = job.requiredSkills.filter(s => !form.skills.includes(s));
  if (missingSkills.length > 0) {
    issues.push(`Please confirm you have: ${missingSkills.join(", ")}.`);
  }

  return issues;
}

export function getMatchPercent(job: JobListing, form: FormState): number {
  let passed = 0;
  const total = 4;

  if (form.resumeLink.trim() && isValidGDriveLink(form.resumeLink.trim())) passed++;
  if (form.education >= job.minEducationRank && form.education > 0)         passed++;
  if (form.school.trim() && form.degree.trim())                            passed++;
  if (job.requiredSkills.every(s => form.skills.includes(s))) passed++;

  return Math.round((passed / total) * 100);
}

// ── localStorage helpers ──────────────────────────────────────────────────────
// Only the form draft is saved in the browser (with email, contact and address
// left out). Which positions someone already applied to is NOT stored here: the
// server knows it from the database (by email), so it can't be bypassed by
// clearing browser data. The verification token is never saved: it lives in
// memory only, so every visit starts at the "Verify email" step. After a
// successful submission the whole draft is wiped.

// Old keys from earlier versions. They are never read or written now; they are
// only removed in clearAllDraft so nothing is left behind in browsers that have them.
const LEGACY_LS_APPLIED = "peso_applied_job_ids";
const LEGACY_LS_STEP    = "peso_form_step";
const LS_FORM           = "peso_form_draft";

const SENSITIVE_FIELDS: (keyof FormState)[] = ["email", "contact", "address"];

function loadForm(): FormState {
  try {
    const raw = localStorage.getItem(LS_FORM);
    if (!raw) return EMPTY_FORM;
    // Drafts saved before the employment fields existed simply get blanks.
    return { ...EMPTY_FORM, ...(JSON.parse(raw) as Partial<FormState>) };
  } catch { return EMPTY_FORM; }
}
function saveForm(form: FormState): void {
  try {
    const safeToStore: Partial<FormState> = { ...form };
    for (const field of SENSITIVE_FIELDS) delete safeToStore[field];
    localStorage.setItem(LS_FORM, JSON.stringify(safeToStore));
  } catch { /* silent */ }
}

function clearAllDraft(): void {
  try {
    localStorage.removeItem(LEGACY_LS_APPLIED);
    localStorage.removeItem(LEGACY_LS_STEP);
    localStorage.removeItem(LS_FORM);
  } catch { /* silent */ }
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function Jobs() {
  const navigate = useNavigate();

  // 1 = personal info (the email is verified inside this form), 2 = job matching.
  // 0 = "Welcome back" card, only for returning applicants after they verify.
  const [step, setStep]                   = useState<0 | 1 | 2>(1);
  const [isMobile, setIsMobile]           = useState(false);
  const [chosenJobIds, setChosenJobIds]   = useState<string[]>([]);
  const [form, setForm]                   = useState<FormState>(() => loadForm());
  const [jobResults, setJobResults]       = useState<JobResult[]>([]);
  const [submitted, setSubmitted]         = useState(false);
  const [submitting, setSubmitting]       = useState(false);
  const [submitError, setSubmitError]     = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);

  // Admin-managed jobs, loaded from the Laravel API (open positions only).
  const [jobs, setJobs]                   = useState<JobListing[]>([]);
  const [jobsLoading, setJobsLoading]     = useState(true);
  const [jobsError, setJobsError]         = useState<string | null>(null);

  // Changes once a minute so a position that expires while the page is open
  // drops off the list without a refresh (see visibleJobs below).
  const [clockTick, setClockTick]         = useState(0);

  // Positions applied to during THIS visit only (kept in memory, not saved in
  // the browser). The real duplicate check is done by the server by email.
  const [appliedJobIds, setAppliedJobIds] = useState<string[]>([]);
  const [step1Attempted, setStep1Attempted] = useState(false);

  // ── Email verification state (memory only) ──────────────────────────────
  const [mode, setMode]                         = useState<FlowMode>("new");
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [returning, setReturning]               = useState<ReturningApplicant | null>(null);
  const [otpStage, setOtpStage]                 = useState<"email" | "code">("email");
  const [otpSending, setOtpSending]             = useState(false);
  const [otpVerifying, setOtpVerifying]         = useState(false);
  const [otpError, setOtpError]                 = useState<string | null>(null);
  const [otpInfo, setOtpInfo]                   = useState<string | null>(null);
  const [resendIn, setResendIn]                 = useState(0);
  const [turnstileToken, setTurnstileToken]     = useState<string | null>(null);
  const [turnstileKey, setTurnstileKey]         = useState(0);   // changing it remounts the widget
  const [googleBusy, setGoogleBusy]             = useState(false);
  const [verifiedByGoogle, setVerifiedByGoogle] = useState(false);   // shown as "Registering as …"

  // Returning applicant: update contact / resume.
  const [detailsSaving, setDetailsSaving]       = useState(false);
  const [detailsError, setDetailsError]         = useState<string | null>(null);
  const [detailsSuccess, setDetailsSuccess]     = useState<string | null>(null);

  const formTopRef = useRef<HTMLDivElement>(null);

  // ── Derived ───────────────────────────────────────────────────────────────
  const qualifiedResults    = jobResults.filter(r => r.status === "qualified");
  const notQualifiedResults = jobResults.filter(r => r.status === "not-qualified");

  const verified = verificationToken !== null;

  // The list shown to applicants: the server already hides expired positions,
  // this also hides ones that expired after the list was loaded. When this list
  // is empty (and loading finished without an error), JobsDesign shows the
  // "Applications closed" page.
  // clockTick is read here only so the list is recomputed every minute.
  const visibleJobs = clockTick >= 0 ? jobs.filter(j => !isJobExpired(j)) : jobs;

  // Every position the applicant already has: the ones from before (server) and
  // the ones submitted during this visit.
  const allAppliedIds = useMemo(
    () => Array.from(new Set([...(returning?.appliedJobIds ?? []), ...appliedJobIds])),
    [returning, appliedJobIds]
  );

  // Returning applicants don't retype their details, so the design and the
  // qualification check get the saved education and resume instead. "on file"
  // only makes the School/Degree row show as provided; it is never sent.
  const effectiveForm = useMemo<FormState>(() => {
    if (mode !== "returning" || !returning) return form;
    const rank = EDUCATION_LEVELS.find(e => e.label === returning.education)?.rank ?? 0;
    return {
      ...form,
      education: rank,
      resumeLink: returning.resumeLink,
      school: "on file",
      degree: "on file",
    };
  }, [mode, returning, form]);

  // ── Effects ───────────────────────────────────────────────────────────────
  const loadJobs = useCallback(async () => {
    setJobsLoading(true);
    setJobsError(null);
    try {
      const list = await fetchJobs();
      setJobs(list);
      // Drop any selection that is no longer an open job.
      setChosenJobIds(prev => prev.filter(id => list.some(j => j.id === id && !isJobExpired(j))));
    } catch (err) {
      setJobsError((err as Error).message || "Could not load available positions.");
    } finally {
      setJobsLoading(false);
    }
  }, []);

  useEffect(() => {
    loadJobs();
  }, [loadJobs]);

  // Once a minute: re-check expiry, and unselect any chosen position that has closed.
  useEffect(() => {
    const id = setInterval(() => setClockTick(t => t + 1), 60_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setChosenJobIds(prev => {
      const kept = prev.filter(id => {
        const job = jobs.find(j => j.id === id);
        return !!job && !isJobExpired(job);
      });
      return kept.length === prev.length ? prev : kept;
    });
  }, [clockTick, jobs]);

  useEffect(() => {
    const mq     = window.matchMedia("(max-width: 900px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // "Resend code" countdown.
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(s => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  const isMounted = useRef(false);
  useEffect(() => {
    if (!isMounted.current) { isMounted.current = true; return; }
    saveForm(form);
  }, [form]);

  useEffect(() => {
    formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [step]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const resetStatus = () => {
    setJobResults([]);
    setSubmitted(false);
    setSubmitError(null);
    setSubmitSuccess(false);
  };

  /** Forget the verification (expired token, different email, "use another email"). */
  const resetVerification = (message?: string) => {
    // Verified with Google ("Not you?"): also clear that Google email so the next person starts fresh.
    if (verifiedByGoogle) setForm(prev => ({ ...prev, email: "" }));
    setVerifiedByGoogle(false);
    setVerificationToken(null);
    setReturning(null);
    setMode("new");
    setOtpStage("email");
    setOtpError(message ?? null);
    setOtpInfo(null);
    setResendIn(0);
    setTurnstileToken(null);
    setTurnstileKey(k => k + 1);
    setDetailsError(null);
    setDetailsSuccess(null);
    setChosenJobIds([]);
    setAppliedJobIds([]);
    resetStatus();
  };

  const updateForm = (patch: Partial<FormState>) => {
    setForm(prev => ({ ...prev, ...patch }));
    resetStatus();
  };

  const toggleSkill = (skill: string) => {
    setForm(prev => ({
      ...prev,
      skills: prev.skills.includes(skill)
        ? prev.skills.filter(s => s !== skill)
        : [...prev.skills, skill],
    }));
    resetStatus();
  };

  const toggleLanguage = (lang: string) => {
    setForm(prev => ({
      ...prev,
      languages: prev.languages.includes(lang)
        ? prev.languages.filter(l => l !== lang)
        : [...prev.languages, lang],
    }));
    resetStatus();
  };

  const toggleChosenJob = (id: string) => {
    if (allAppliedIds.includes(id)) return;

    // A position that closed while the page was open can't be ticked anymore.
    const job = jobs.find(j => j.id === id);
    if (job && isJobExpired(job)) return;

    setChosenJobIds(prev =>
      prev.includes(id) ? prev.filter(j => j !== id) : [...prev, id]
    );
    resetStatus();
  };

  // ── Step 0: verify email ──────────────────────────────────────────────────

  /** Typing a different email throws away any code or verification for the old one. */
  const handleEmailChange = (value: string) => {
    const email = value.trim().toLowerCase();
    if (email === form.email) return;

    setForm(prev => ({ ...prev, email }));
    if (verified || otpStage === "code") resetVerification();
    setOtpError(null);
  };

  const handleSendCode = async () => {
    if (otpSending || resendIn > 0) return;

    const emailIssue = getEmailIssue(form.email);
    if (emailIssue) {
      setOtpError(emailIssue);
      return;
    }
    if (TURNSTILE_SITE_KEY && !turnstileToken) {
      setOtpError("Please complete the security check first.");
      return;
    }

    setOtpSending(true);
    setOtpError(null);
    setOtpInfo(null);
    const result = await sendOtp(form.email, turnstileToken ?? "");
    setOtpSending(false);

    // A Turnstile token works once: always get a fresh one for the next try.
    setTurnstileToken(null);
    setTurnstileKey(k => k + 1);

    if (!result.success) {
      setOtpError(result.error || "We could not send the code. Please try again.");
      return;
    }

    setOtpStage("code");
    setResendIn(OTP_RESEND_SECONDS);
    setOtpInfo(`We sent a 6-digit code to ${form.email}. It expires in 5 minutes.`);
  };

  const handleVerifyCode = async (code: string) => {
    if (otpVerifying) return;

    const trimmed = code.trim();
    if (!/^\d{6}$/.test(trimmed)) {
      setOtpError("Please enter the 6-digit code.");
      return;
    }

    setOtpVerifying(true);
    setOtpError(null);
    const result = await verifyOtp(form.email, trimmed);
    setOtpVerifying(false);

    if (!result.success || !result.token) {
      setOtpError(result.error || "Incorrect or expired code. Please try again.");
      return;
    }

    setVerificationToken(result.token);
    setVerifiedByGoogle(false);
    setOtpInfo(null);
    setOtpError(null);
    setDetailsError(null);
    setDetailsSuccess(null);

    if (result.returningApplicant) {
      // Known email: show the "Welcome back" view on step 0.
      setReturning(result.returningApplicant);
      setMode("returning");
      setStep(0);
    } else {
      setReturning(null);
      setMode("new");
      setStep(1);
    }
  };

  /** "Continue with Google": Google proves the email; the server answers like a correct code. */
  const handleGoogleCredential = async (credential: string) => {
    if (googleBusy) return;
    setGoogleBusy(true);
    setOtpError(null);
    const result = await verifyEmailWithGoogle(credential, "jobs");
    setGoogleBusy(false);

    if (!result.success || !result.token || !result.email) {
      setOtpError(result.error || "Google sign-in failed. Please try again.");
      return;
    }

    const gEmail = result.email;
    setForm(prev => ({
      ...prev,
      email: gEmail,
      firstName: prev.firstName || (result.firstName ?? "").toUpperCase(),
      lastName:  prev.lastName  || (result.lastName ?? "").toUpperCase(),
    }));
    setVerificationToken(result.token);
    setVerifiedByGoogle(true);
    setOtpStage("email");
    setOtpInfo(null);
    setDetailsError(null);
    setDetailsSuccess(null);

    const back = (result.returningApplicant ?? null) as ReturningApplicant | null;
    if (back) {
      setReturning(back);
      setMode("returning");
      setStep(0);
    } else {
      setReturning(null);
      setMode("new");
      setStep(1);
    }
  };

  /** "Use a different email" on the code screen or the welcome-back card. */
  const handleResetVerification = () => {
    resetVerification();
    // "Not you? / Use a different email": the previous person's details must not stay on a
    // shared computer. Empty the form; the draft saver then overwrites the saved draft too.
    clearAllDraft();
    setForm(EMPTY_FORM);
    setStep1Attempted(false);
    setStep(1);
  };

  // ── Returning applicant ───────────────────────────────────────────────────

  const handleStartAddPositions = () => {
    if (!verified || !returning) return;
    resetStatus();
    setChosenJobIds([]);
    setForm(prev => ({ ...prev, skills: [], consentGiven: false }));
    setStep(2);
  };

  const handleUpdateDetails = async (contact: string, resumeLink: string) => {
    if (!verificationToken || detailsSaving) return;

    const c = contact.trim();
    const r = resumeLink.trim();

    if (!c && !r) {
      setDetailsError("Enter a new contact number or resume link to update.");
      setDetailsSuccess(null);
      return;
    }
    if (c && !PHONE_RE.test(c)) {
      setDetailsError("Please enter a valid contact number (digits, +, spaces or dashes).");
      setDetailsSuccess(null);
      return;
    }
    if (r && !isValidGDriveLink(r)) {
      setDetailsError("Resume link must be a valid Google Drive link.");
      setDetailsSuccess(null);
      return;
    }

    setDetailsSaving(true);
    setDetailsError(null);
    setDetailsSuccess(null);
    const result = await submitUpdateDetails(form.email, c, r, verificationToken);
    setDetailsSaving(false);

    if (result.status === 401) {
      resetVerification(NO_VERIFY_MESSAGE);
      setStep(1);
      return;
    }
    if (!result.success) {
      setDetailsError(result.error || "Something went wrong. Please try again.");
      return;
    }

    if (result.returningApplicant) setReturning(result.returningApplicant);
    setDetailsSuccess("Your details were updated. Employers who already received your application are not emailed again.");
  };

  // ── Steps 1 and 2 ─────────────────────────────────────────────────────────

  const handleNext = () => {
    setStep1Attempted(true);
    if (!verified) {
      setOtpError("Please verify your email before continuing.");
      return;
    }
    const issues = getStep1Issues(form);
    if (issues.length > 0) return;
    setStep(2);
  };

  const handleBack = () => {
    setStep1Attempted(false);
    resetStatus();
    // Returning applicants came from the welcome-back view, new ones from step 1.
    setStep(mode === "returning" ? 0 : 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    setSubmitError(null);
    setSubmitSuccess(false);

    if (!verificationToken) {
      resetVerification(NO_VERIFY_MESSAGE);
      setStep(1);
      return;
    }

    const returningMode = mode === "returning";
    const checkForm     = returningMode ? effectiveForm : form;

    const newJobIds = chosenJobIds.filter(id => !allAppliedIds.includes(id));

    if (newJobIds.length === 0) {
      setSubmitError(
        chosenJobIds.length === 0
          ? "Please select at least one position to apply for."
          : "You've already applied to the selected position(s). Choose a different position to submit another application."
      );
      return;
    }

    // Returning applicants already gave their details: only consent is left to check.
    const personalIssues = returningMode
      ? (form.consentGiven ? [] : ["You must agree to the data privacy consent before submitting."])
      : getPersonalIssues(form);

    const results: JobResult[] = newJobIds.map(id => {
      const job = jobs.find(j => j.id === id);
      const jobIssues = job ? getJobIssues(job, checkForm) : ["This position is no longer available."];
      const allIssues = [...personalIssues, ...jobIssues];
      return {
        jobId:  id,
        status: allIssues.length === 0 ? "qualified" : "not-qualified",
        issues: allIssues,
      };
    });

    setJobResults(results);

    const allQualified = results.every(r => r.status === "qualified");
    if (!allQualified) return;

    setSubmitting(true);
    const result = returningMode
      ? await submitAddPositions(form.email, newJobIds, form.skills, verificationToken)
      : await submitApplication(form, newJobIds, verificationToken);
    setSubmitting(false);

    // The token expired (30 minutes) or was refused: verify the email again.
    if (result.status === 401) {
      resetVerification(NO_VERIFY_MESSAGE);
      setStep(1);
      return;
    }

    if (result.success) {
      const newApplied = Array.from(new Set([...allAppliedIds, ...newJobIds]));
      setAppliedJobIds(newApplied);   // in memory only, for this visit
      clearAllDraft();                // wipe the saved form draft right away
      setSubmitSuccess(true);
      setChosenJobIds(prev => prev.filter(id => !newApplied.includes(id)));

      // From now on this email has an application, so any further positions go
      // through add-positions. (Needs apply() to answer with returningApplicant.)
      if (result.returningApplicant) {
        setReturning(result.returningApplicant);
        setMode("returning");
        setForm(prev => ({ ...prev, skills: [] }));
      }
    } else {
      setSubmitError(result.error || "Something went wrong. Please try again.");
      // The server may have refused because a position was deactivated or expired
      // meanwhile: reload the list so the applicant sees what is still open.
      void loadJobs();
    }
  };

  // ── Render ────────────────────────────────────────────────────────────────
  return (
    <JobsDesign
      step={step}
      mode={mode}
      isMobile={isMobile}
      form={effectiveForm}
      jobs={visibleJobs}
      jobsLoading={jobsLoading}
      jobsError={jobsError}
      chosenJobIds={chosenJobIds}
      jobResults={jobResults}
      submitted={submitted}
      submitting={submitting}
      submitError={submitError}
      submitSuccess={submitSuccess}
      qualifiedResults={qualifiedResults}
      notQualifiedResults={notQualifiedResults}
      formTopRef={formTopRef}
      step1Attempted={step1Attempted}
      appliedJobIds={allAppliedIds}
      // email verification (step 0)
      verified={verified}
      otpStage={otpStage}
      otpSending={otpSending}
      otpVerifying={otpVerifying}
      otpError={otpError}
      otpInfo={otpInfo}
      resendIn={resendIn}
      turnstileKey={turnstileKey}
      hasTurnstileToken={turnstileToken !== null}
      onEmailChange={handleEmailChange}
      onTurnstileToken={setTurnstileToken}
      onSendCode={handleSendCode}
      onVerifyCode={handleVerifyCode}
      onResetVerification={handleResetVerification}
      onGoogleCredential={c => void handleGoogleCredential(c)}
      googleBusy={googleBusy}
      verifiedByGoogle={verifiedByGoogle}
      // returning applicant
      returningApplicant={returning}
      detailsSaving={detailsSaving}
      detailsError={detailsError}
      detailsSuccess={detailsSuccess}
      onStartAddPositions={handleStartAddPositions}
      onUpdateDetails={handleUpdateDetails}
      // form
      onUpdateForm={updateForm}
      onToggleSkill={toggleSkill}
      onToggleLanguage={toggleLanguage}
      onToggleChosenJob={toggleChosenJob}
      onRetryJobs={loadJobs}
      onNext={handleNext}
      onBack={handleBack}
      onSubmit={handleSubmit}
      onNavigateHome={() => {
        clearAllDraft();
        navigate("/");
      }}
    />
  );
}