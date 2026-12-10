/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import isEmail from "validator/lib/isEmail";
import { isDisposableEmail, preloadDisposableDomainsWhenIdle } from "../utils/disposableEmail";
import JobFairSchedulesDesign from "./Jobfairschedulesdesign";

// ── Types ─────────────────────────────────────────────────────────────────────
export interface JobFairPosition {
  company: string;
  position: string;
  minEducation: string;
  requiredSkills: string[];
  description: string;
}

export interface JobFairSchedulesJobFair {
  id: string;
  name: string;
  image: string | null;
  date: string;
  time: string;
  venue: string;
  deadline: string | null;
  positions: JobFairPosition[];
}

export type JobFairsStatus = "loading" | "ready" | "error";

export interface JobFairSchedulesFormState {
  jobFairId: string;
  jobFairName: string;
  jobFairDate: string;
  jobFairTime: string;
  jobFairVenue: string;
  firstName: string;
  middleName: string;
  lastName: string;
  email: string;
  contact: string;
  address: string;
  birthday: string;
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
  educationalAttainment: string;
  school: string;
  degree: string;
  preferredOccupation: string;
  preferredWorkLocation: string;
  languages: string[];
  otherLanguage: string;
  consentGiven: boolean;
}

export interface JobFairRegistration {
  fairName: string;
  date: string;
  time: string;
  venue: string;
}

/** A saved profile in the exact shape of the form (everything except the email and the fair). */
export type JobFairProfile = Omit<
  JobFairSchedulesFormState,
  "jobFairId" | "jobFairName" | "jobFairDate" | "jobFairTime" | "jobFairVenue" | "email" | "consentGiven"
>;

export interface JobFairReturningApplicant {
  name: string;
  contactMasked: string;
  address: string;
  education: string;
  preferredOccupation: string;
  registrations: JobFairRegistration[];
  registeredFairIds: string[];
  profile: JobFairProfile | null;
}

// ── Data ─────────────────────────────────────────────────────────────────────

export const JOBFAIR_SCHEDULES_EDUCATION_LEVELS = [
  { rank: 1, label: "Elementary Graduate" },
  { rank: 2, label: "High School Graduate" },
  { rank: 3, label: "Senior High School" },
  { rank: 4, label: "College Undergraduate" },
  { rank: 5, label: "College Graduate" },
  { rank: 6, label: "Post-Graduate" },
  { rank: 7, label: "Vocational (TESDA) Graduate" },
  { rank: 8, label: "ALS Graduate" },
];

export const JOBFAIR_SCHEDULES_DEGREE_OPTIONS = [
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

// NOTE: these option lists must match the ALLOWED_... lists in Jobfairschedules.gs.
// The server refuses any value that is not in its copy of the list.
export const JOBFAIR_SCHEDULES_GENDER_OPTIONS     = ["Male", "Female"];
export const JOBFAIR_SCHEDULES_CIVIL_OPTIONS      = ["Single", "Married", "Widowed", "Separated", "Divorced"];
export const JOBFAIR_SCHEDULES_DISABILITY_OPTIONS = ["None", "Yes"];
export const JOBFAIR_SCHEDULES_EMPLOYMENT_OPTIONS = ["Employed", "Unemployed"];
export const JOBFAIR_SCHEDULES_OFW_OPTIONS        = ["Yes", "No"];
export const JOBFAIR_SCHEDULES_FOURPS_OPTIONS     = ["Yes", "No"];
export const JOBFAIR_SCHEDULES_LANGUAGE_OPTIONS   = ["Filipino", "English", "Hiligaynon/Ilonggo", "Cebuano", "Others"];

// ── Employment sub-options ────────────────────────────────────────────────────
// These lists must match ALLOWED_EMPLOYED_TYPE / ALLOWED_UNEMPLOYED_REASON in
// Jobfairschedules.gs exactly (same spelling, same capitalisation).

export const JOBFAIR_SCHEDULES_EMPLOYED_TYPE_OPTIONS = [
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
export const JOBFAIR_SCHEDULES_EMPLOYED_NEEDS_DETAIL = ["Self-employed", "Other"];

export const JOBFAIR_SCHEDULES_UNEMPLOYED_ABROAD = "Terminated/Laid off (abroad)";

export const JOBFAIR_SCHEDULES_UNEMPLOYED_REASON_OPTIONS = [
  "New entrant/Fresh graduate",
  "Finished contract",
  "Resigned",
  "Retired",
  "Terminated/Laid off due to calamity",
  "Terminated/Laid off (local)",
  JOBFAIR_SCHEDULES_UNEMPLOYED_ABROAD,
  "Others",
];

export const JOBFAIR_SCHEDULES_UNEMPLOYED_NEEDS_DETAIL = [JOBFAIR_SCHEDULES_UNEMPLOYED_ABROAD, "Others"];

export const JOBFAIR_SCHEDULES_MAX_FREE_TEXT_WORDS = 150;
export const JOBFAIR_SCHEDULES_MAX_FREE_TEXT_CHARS = 1000;
export const JOBFAIR_SCHEDULES_MIN_MONTHS_LOOKING  = 0;
export const JOBFAIR_SCHEDULES_MAX_MONTHS_LOOKING  = 250;

export function jobFairCountWords(value: string): number {
  const t = String(value ?? "").replace(/\s+/g, " ").trim();
  return t ? t.split(" ").length : 0;
}

function freeTextProblem(label: string, value: string, required: boolean): string | null {
  const v = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!v) return required ? `${label} is required.` : null;
  if (jobFairCountWords(v) > JOBFAIR_SCHEDULES_MAX_FREE_TEXT_WORDS) {
    return `${label} is too long (maximum ${JOBFAIR_SCHEDULES_MAX_FREE_TEXT_WORDS} words).`;
  }
  if (v.length > JOBFAIR_SCHEDULES_MAX_FREE_TEXT_CHARS) {
    return `${label} is too long (maximum ${JOBFAIR_SCHEDULES_MAX_FREE_TEXT_CHARS} characters).`;
  }
  if (/[<>]/.test(v)) return `${label} contains characters that are not allowed.`;
  return null;
}


export const JOBFAIR_SCHEDULES_LIMITS = {
  name:                60,
  email:               254,
  contact:             30,
  address:             300,
  disabilityDetails:   300,
  school:              150,
  degree:              150,
  preferredOccupation: 300,
  preferredWorkLocation: 200,
  otherLanguage:       40,
} as const;

export const JOBFAIR_SCHEDULES_MIN_AGE = 15;
export const JOBFAIR_SCHEDULES_MAX_AGE = 100;


function deadlineEndMs(deadline: string | null): number | null {
  if (!deadline) return null;
  const ms = new Date(deadline + "T23:59:59+08:00").getTime();
  return Number.isNaN(ms) ? null : ms;
}

/** True once the end of the deadline day has passed. A fair with no deadline is never "passed". */
export function isDeadlinePassed(deadline: string | null): boolean {
  const end = deadlineEndMs(deadline);
  return end !== null && Date.now() > end;
}

export function formatDeadline(deadline: string): string {
  return new Date(deadline + "T12:00:00+08:00").toLocaleDateString("en-PH", {
    year:     "numeric",
    month:    "long",
    day:      "numeric",
    timeZone: "Asia/Manila",
  });
}

export interface TimeRemaining {
  totalMs: number;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  expired: boolean;
}

export function getTimeRemaining(deadline: string): TimeRemaining {
  const end     = deadlineEndMs(deadline) ?? 0;
  const totalMs = Math.max(0, end - Date.now());

  const days    = Math.floor(totalMs / (1000 * 60 * 60 * 24));
  const hours   = Math.floor((totalMs / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((totalMs / (1000 * 60)) % 60);
  const seconds = Math.floor((totalMs / 1000) % 60);

  return { totalMs, days, hours, minutes, seconds, expired: totalMs <= 0 };
}

// ── Positions helpers ─────────────────────────────────────────────────────────

export interface PositionGroup {
  company: string;
  positions: JobFairPosition[];
}

/** Groups a fair's positions by company (case-insensitive), keeping the admin's order. */
export function groupPositionsByCompany(positions: JobFairPosition[]): PositionGroup[] {
  const groups: PositionGroup[] = [];
  const indexByKey: Record<string, number> = {};

  for (const p of positions) {
    const key = p.company.trim().toLowerCase();
    if (!(key in indexByKey)) {
      indexByKey[key] = groups.length;
      groups.push({ company: p.company.trim(), positions: [] });
    }
    groups[indexByKey[key]].positions.push(p);
  }

  return groups;
}

export function positionKey(p: Pick<JobFairPosition, "company" | "position">): string {
  return p.company.trim().toLowerCase() + "||" + p.position.trim().toLowerCase();
}

const LIST_SEP = ", ";

/** Distinct position titles offered at the fair (case-insensitive), in the admin's order. */
export function getOccupationSuggestions(positions: JobFairPosition[]): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const p of positions) {
    const title = p.position.trim();
    const key = title.toLowerCase();
    if (!title || seen.has(key)) continue;
    seen.add(key);
    out.push(title);
  }
  return out;
}

/** The fair's venue first, then each distinct company that has positions at the fair. */
export function getLocationSuggestions(
  fair: Pick<JobFairSchedulesJobFair, "venue" | "positions">
): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const add = (raw: string) => {
    const v = raw.trim();
    const key = v.toLowerCase();
    if (!v || seen.has(key)) return;
    seen.add(key);
    out.push(v);
  };
  add(fair.venue);
  for (const p of fair.positions) add(p.company);
  return out;
}

/** True if `item` is already one of the ", "-separated values in `value` (case-insensitive). */
export function hasListItem(value: string, item: string): boolean {
  const it = item.trim().toLowerCase();
  if (!it) return false;
  return (LIST_SEP + value.trim().toLowerCase() + LIST_SEP).includes(LIST_SEP + it + LIST_SEP);
}

export function toggleListItem(value: string, item: string): string {
  const v  = value.trim();
  const it = item.trim();
  if (!it) return v;
  if (!v) return it;

  if (!hasListItem(v, it)) return v + LIST_SEP + it;

  const padded = LIST_SEP + v + LIST_SEP;
  const idx    = padded.toLowerCase().indexOf(LIST_SEP + it.toLowerCase() + LIST_SEP);
  const next   =
    padded.slice(0, idx) + LIST_SEP + padded.slice(idx + LIST_SEP.length + it.length + LIST_SEP.length);
  return next.slice(LIST_SEP.length, next.length - LIST_SEP.length);
}


// Laravel API. VITE_API_URL may be "http://host" or "http://host/api": both work.
//   GET  {API}/jobfairs                      active job fairs (no employer emails)
//   POST {API}/jobfairs/otp/send             email a 6-digit code (needs a Turnstile token)
//   POST {API}/jobfairs/otp/verify           check the code -> token (+ saved profile for a returning email)
//   POST {API}/jobfairs/register             NEW applicant (needs the token)
//   POST {API}/jobfairs/register-returning   RETURNING applicant: saves edits + registers (needs the token)
const API_BASE = `${(
  (import.meta.env.VITE_API_URL as string | undefined) ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "").replace(/\/api$/, "")}/api`;

export const JOBFAIRS_API = `${API_BASE}/jobfairs`;
export const JOBFAIR_SCHEDULES_OTP_URL = `${JOBFAIRS_API}/otp`;

const JSON_HEADERS = { "Content-Type": "application/json", Accept: "application/json" };

interface ApiResult {
  status: number;                         // 0 = the request never reached the server
  data: Record<string, unknown> | null;
}

async function postJson(url: string, body: unknown): Promise<ApiResult> {
  try {
    const res = await fetch(url, { method: "POST", headers: JSON_HEADERS, body: JSON.stringify(body) });
    const data = await res.json().catch(() => null);
    return { status: res.status, data: data && typeof data === "object" ? (data as Record<string, unknown>) : null };
  } catch {
    return { status: 0, data: null };
  }
}

/** Laravel sends { error } for our messages and { message } for throttling / framework errors. */
function errorFrom(r: ApiResult): string {
  if (r.status === 0) return "Network error — please check your connection and try again.";
  if (r.status === 429) return "Too many attempts. Please wait a moment and try again.";
  const e = r.data?.error ?? r.data?.message;
  return typeof e === "string" && e ? e : "Something went wrong. Please try again.";
}

// ── Fetch job fairs ───────────────────────────────────────────────────────────

interface RawJobFairPosition {
  company?: unknown;
  position?: unknown;
  minEducation?: unknown;
  requiredSkills?: unknown;
  description?: unknown;
}

interface RawJobFair {
  id?: unknown;
  name?: unknown;
  image?: unknown;
  date?: unknown;
  time?: unknown;
  venue?: unknown;
  deadline?: unknown;
  positions?: unknown;
}

function parsePositions(raw: unknown): JobFairPosition[] {
  if (!Array.isArray(raw)) return [];

  const result: JobFairPosition[] = [];
  for (const item of raw as RawJobFairPosition[]) {
    if (!item || typeof item !== "object") continue;

    const position = String(item.position ?? "").trim();
    if (!position) continue;

    result.push({
      company:        String(item.company ?? "").trim(),
      position,
      minEducation:   String(item.minEducation ?? "").trim(),
      requiredSkills: Array.isArray(item.requiredSkills)
        ? item.requiredSkills.map(s => String(s).trim()).filter(Boolean)
        : [],
      description:    String(item.description ?? "").trim(),
    });
  }
  return result;
}

export async function fetchJobFairs(): Promise<{
  success: boolean;
  fairs: JobFairSchedulesJobFair[];
  error?: string;
}> {
  try {
    const res = await fetch(JOBFAIRS_API, { headers: { Accept: "application/json" } });
    const data = await res.json();

    if (!data.success || !Array.isArray(data.fairs)) {
      return { success: false, fairs: [], error: data.error || data.message || "Could not load job fairs." };
    }

    const fairs: JobFairSchedulesJobFair[] = (data.fairs as RawJobFair[]).map(f => ({
      id:        String(f.id ?? ""),
      name:      String(f.name ?? ""),
      image:     f.image ? String(f.image) : null,
      date:      String(f.date ?? ""),
      time:      String(f.time ?? ""),
      venue:     String(f.venue ?? ""),
      deadline:  f.deadline ? String(f.deadline) : null,
      positions: parsePositions(f.positions),
    }));

    return { success: true, fairs };
  } catch (err) {
    return { success: false, fairs: [], error: (err as Error).message };
  }
}

// ── Returning applicant: parse the server summary ────────────────────────────

export function normalizeReturningApplicant(raw: unknown): JobFairReturningApplicant | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;

  const str = (v: unknown) => (typeof v === "string" ? v : "");

  const registrations: JobFairRegistration[] = Array.isArray(r.registrations)
    ? r.registrations
        .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
        .map(p => ({
          fairName: str(p.fairName),
          date:     str(p.date),
          time:     str(p.time),
          venue:    str(p.venue),
        }))
        .filter(p => p.fairName)
    : [];

  const registeredFairIds = Array.isArray(r.registeredFairIds)
    ? r.registeredFairIds.filter((id): id is string => typeof id === "string")
    : [];

  return {
    name:                str(r.name),
    contactMasked:       str(r.contactMasked),
    address:             str(r.address),
    education:           str(r.education),
    preferredOccupation: str(r.preferredOccupation),
    registrations,
    registeredFairIds,
    profile:             normalizeProfile(r.profile),
  };
}

function normalizeProfile(raw: unknown): JobFairProfile | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const str = (v: unknown) => (typeof v === "string" ? v : "");

  return {
    firstName:              str(r.firstName),
    middleName:             str(r.middleName),
    lastName:               str(r.lastName),
    contact:                str(r.contact),
    address:                str(r.address),
    birthday:               str(r.birthday),
    gender:                 str(r.gender),
    civilStatus:            str(r.civilStatus),
    hasDisability:          str(r.hasDisability),
    disabilityDetails:      str(r.disabilityDetails),
    employmentStatus:       str(r.employmentStatus),
    employmentType:         str(r.employmentType),
    employmentTypeDetail:   str(r.employmentTypeDetail),
    monthsLookingForWork:   str(r.monthsLookingForWork),
    unemployedReason:       str(r.unemployedReason),
    unemployedReasonDetail: str(r.unemployedReasonDetail),
    ofwStatus:              str(r.ofwStatus),
    fourPsBeneficiary:      str(r.fourPsBeneficiary),
    educationalAttainment:  str(r.educationalAttainment),
    school:                 str(r.school),
    degree:                 str(r.degree),
    preferredOccupation:    str(r.preferredOccupation),
    preferredWorkLocation:  str(r.preferredWorkLocation),
    languages:              Array.isArray(r.languages) ? r.languages.filter((l): l is string => typeof l === "string") : [],
    otherLanguage:          str(r.otherLanguage),
  };
}

// ── Payload builder ───────────────────────────────────────────────────────────

export function buildJobFairSchedulesPayload(
  form: JobFairSchedulesFormState,
  verificationToken: string
) {
  const isEmployed   = form.employmentStatus === "Employed";
  const isUnemployed = form.employmentStatus === "Unemployed";

  const employedNeedsDetail   = isEmployed && JOBFAIR_SCHEDULES_EMPLOYED_NEEDS_DETAIL.includes(form.employmentType);
  const unemployedNeedsDetail = isUnemployed && JOBFAIR_SCHEDULES_UNEMPLOYED_NEEDS_DETAIL.includes(form.unemployedReason);

  return {
    verificationToken:     verificationToken,
    jobFairId:             form.jobFairId,
    jobFairName:           form.jobFairName,
    jobFairDate:           form.jobFairDate,
    jobFairTime:           form.jobFairTime,
    jobFairVenue:          form.jobFairVenue,
    firstName:             form.firstName.trim(),
    middleName:            form.middleName.trim(),
    lastName:              form.lastName.trim(),
    email:                 form.email.trim(),
    contact:               form.contact.trim(),
    address:               form.address.trim(),
    birthday:              form.birthday,
    gender:                form.gender,
    civilStatus:           form.civilStatus,
    hasDisability:         form.hasDisability,
    disabilityDetails:     form.hasDisability === "Yes" ? form.disabilityDetails.trim() : "",
    employmentStatus:      form.employmentStatus,
    employmentType:        isEmployed ? form.employmentType : "",
    employmentTypeDetail:  employedNeedsDetail ? form.employmentTypeDetail.trim() : "",
    monthsLookingForWork:  isUnemployed ? form.monthsLookingForWork.trim() : "",
    unemployedReason:      isUnemployed ? form.unemployedReason : "",
    unemployedReasonDetail: unemployedNeedsDetail ? form.unemployedReasonDetail.trim() : "",
    ofwStatus:             form.ofwStatus,
    fourPsBeneficiary:     form.fourPsBeneficiary,
    educationalAttainment: form.educationalAttainment,
    school:                form.school.trim(),
    degree:                form.degree.trim(),
    preferredOccupation:   form.preferredOccupation.trim(),
    preferredWorkLocation: form.preferredWorkLocation.trim(),
    languages:             form.languages,
    otherLanguage:         form.languages.includes("Others") ? form.otherLanguage.trim() : "",
    consentGiven:          form.consentGiven,
  };
}

// ── Submission ────────────────────────────────────────────────────────────────

export interface SubmitResult {
  success: boolean;
  error?: string;
  alreadyRegistered?: boolean;                       // returning applicant who only saved edits
  emailError?: string | null;                        // why the confirmation email wasn't sent (null = sent)
  returningApplicant?: JobFairReturningApplicant | null;
}

function toSubmitResult(r: ApiResult): SubmitResult {
  if (r.data?.success) {
    return {
      success: true,
      alreadyRegistered: r.data.alreadyRegistered === true,
      emailError: typeof r.data.emailError === "string" && r.data.emailError ? r.data.emailError : null,
      returningApplicant: normalizeReturningApplicant(r.data.returningApplicant),
    };
  }
  return { success: false, error: errorFrom(r) };
}

/** NEW applicant: creates the profile and the registration. */
export async function submitJobFairSchedules(
  form: JobFairSchedulesFormState,
  verificationToken: string
): Promise<SubmitResult> {
  return toSubmitResult(await postJson(`${JOBFAIRS_API}/register`, buildJobFairSchedulesPayload(form, verificationToken)));
}

/** RETURNING applicant: saves the edited profile, then registers for the fair (unless already registered). */
export async function submitReturningJobFair(
  form: JobFairSchedulesFormState,
  verificationToken: string
): Promise<SubmitResult> {
  return toSubmitResult(await postJson(`${JOBFAIRS_API}/register-returning`, buildJobFairSchedulesPayload(form, verificationToken)));
}

// ── Email verification (replaces the shared Apps Script hook for this page) ──
// Same shape the design expects: status, error, token, returningApplicant, cooldown, sendCode, verifyCode.

export type JobFairVerifyStatus = "idle" | "sending" | "sent" | "verifying" | "verified" | "error";

const OTP_RESEND_SECONDS = 60;

export function useJobFairVerification(otpUrl: string) {
  const [status, setStatus]     = useState<JobFairVerifyStatus>("idle");
  const [error, setError]       = useState<string | null>(null);
  const [token, setToken]       = useState<string | null>(null);
  const [returningApplicant, setReturningApplicant] = useState<JobFairReturningApplicant | null>(null);
  const [cooldown, setCooldown] = useState(0);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const sendCode = useCallback(async (email: string, formLabel: string, turnstileToken: string) => {
    setStatus("sending");
    setError(null);

    const r = await postJson(`${otpUrl}/send`, {
      email: email.trim().toLowerCase(),
      formLabel,
      turnstileToken,
    });

    if (r.data?.success) {
      setStatus("sent");
      setCooldown(OTP_RESEND_SECONDS);
    } else {
      setStatus("error");   // back to the email box, with the message
      setError(errorFrom(r));
    }
  }, [otpUrl]);

  const verifyCode = useCallback(async (email: string, code: string) => {
    setStatus("verifying");
    setError(null);

    const r = await postJson(`${otpUrl}/verify`, {
      email: email.trim().toLowerCase(),
      code: code.trim(),
    });

    if (r.data?.success && typeof r.data.token === "string") {
      setReturningApplicant(normalizeReturningApplicant(r.data.returningApplicant));
      setToken(r.data.token);
      setStatus("verified");
    } else {
      setStatus("sent");    // stay on the code box so they can try again
      setError(errorFrom(r));
    }
  }, [otpUrl]);

  return { status, error, token, returningApplicant, cooldown, sendCode, verifyCode };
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

// ── Field-format helpers (mirror the server rules in Jobfairschedules.gs) ─────
export function isValidIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export function todayManila(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

function ageOn(birthIso: string, todayIso: string): number {
  const [by, bm, bd] = birthIso.split("-").map(Number);
  const [ty, tm, td] = todayIso.split("-").map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age--;
  return age;
}

export function birthdayBounds(): { min: string; max: string } {
  const today = todayManila();
  const y = Number(today.slice(0, 4));
  const mmdd = today.slice(4); // "-MM-DD"
  return {
    min: `${y - JOBFAIR_SCHEDULES_MAX_AGE - 1}${mmdd}`,
    max: `${y - JOBFAIR_SCHEDULES_MIN_AGE}${mmdd}`,
  };
}

function birthdayProblem(value: string): string | null {
  if (!isValidIsoDate(value)) return "Please enter a valid birthday.";
  const today = todayManila();
  if (value > today) return "Birthday can't be in the future.";
  const age = ageOn(value, today);
  if (age < JOBFAIR_SCHEDULES_MIN_AGE) {
    return `Applicants must be at least ${JOBFAIR_SCHEDULES_MIN_AGE} years old.`;
  }
  if (age > JOBFAIR_SCHEDULES_MAX_AGE) return "Please check your birthday.";
  return null;
}

function hasLetter(s: string): boolean {
  for (const c of s) {
    if (c.toLowerCase() !== c.toUpperCase()) return true;
  }
  return false;
}

function nameProblem(value: string, label: string, allowNA: boolean): string | null {
  if (allowNA && value.toUpperCase() === "N/A") return null;
  if (!hasLetter(value) || /[\d{}[\]=+*@#$%^&|\\/;:"?!~`_]/.test(value)) {
    return `${label} contains characters that are not allowed.`;
  }
  return null;
}

function contactProblem(value: string): string | null {
  const digits = value.replace(/\D/g, "").length;
  if (!/^[0-9+()\-.\s]+$/.test(value) || digits < 7 || digits > 15) {
    return "Please enter a valid contact number.";
  }
  return null;
}

function checkText(issues: string[], label: string, value: string, max: number): void {
  const v = value.trim();
  if (!v) return;
  if (v.length > max) {
    issues.push(`${label} is too long (maximum ${max} characters).`);
  } else if (/[<>]/.test(v)) {
    issues.push(`${label} contains characters that are not allowed.`);
  }
}

function getEmploymentIssues(form: JobFairSchedulesFormState): string[] {
  const issues: string[] = [];

  if (form.employmentStatus === "Employed") {
    if (!form.employmentType) {
      issues.push("Please select your type of employment.");
    } else if (!JOBFAIR_SCHEDULES_EMPLOYED_TYPE_OPTIONS.includes(form.employmentType)) {
      issues.push("Please select your type of employment from the list.");
    } else if (JOBFAIR_SCHEDULES_EMPLOYED_NEEDS_DETAIL.includes(form.employmentType)) {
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
      if (n < JOBFAIR_SCHEDULES_MIN_MONTHS_LOOKING || n > JOBFAIR_SCHEDULES_MAX_MONTHS_LOOKING) {
        issues.push(
          `Months looking for work must be between ${JOBFAIR_SCHEDULES_MIN_MONTHS_LOOKING} and ${JOBFAIR_SCHEDULES_MAX_MONTHS_LOOKING}.`
        );
      }
    }

    if (!form.unemployedReason) {
      issues.push("Please select your reason for unemployment.");
    } else if (!JOBFAIR_SCHEDULES_UNEMPLOYED_REASON_OPTIONS.includes(form.unemployedReason)) {
      issues.push("Please select your reason for unemployment from the list.");
    } else if (JOBFAIR_SCHEDULES_UNEMPLOYED_NEEDS_DETAIL.includes(form.unemployedReason)) {
      const label = form.unemployedReason === JOBFAIR_SCHEDULES_UNEMPLOYED_ABROAD ? "Country" : "Reason details";
      const p = freeTextProblem(label, form.unemployedReasonDetail, true);
      if (p) issues.push(p);
    }
  }

  return issues;
}

export function getJobFairSchedulesIssues(
  form: JobFairSchedulesFormState,
  emailVerified: boolean
): string[] {
  const issues: string[] = [];
  const L = JOBFAIR_SCHEDULES_LIMITS;

  if (!emailVerified) {
    issues.push("Please verify your email before continuing.");
  }

  // ── Names ──
  const first  = form.firstName.trim();
  const middle = form.middleName.trim();
  const last   = form.lastName.trim();

  if (!first) {
    issues.push("First name is required.");
  } else if (first.length > L.name) {
    issues.push(`First name is too long (maximum ${L.name} characters).`);
  } else {
    const p = nameProblem(first, "First name", false);
    if (p) issues.push(p);
  }

  if (!middle) {
    issues.push("Middle name is required.");
  } else if (middle.length > L.name) {
    issues.push(`Middle name is too long (maximum ${L.name} characters).`);
  } else {
    const p = nameProblem(middle, "Middle name", true);
    if (p) issues.push(p);
  }

  if (!last) {
    issues.push("Last name is required.");
  } else if (last.length > L.name) {
    issues.push(`Last name is too long (maximum ${L.name} characters).`);
  } else {
    const p = nameProblem(last, "Last name", false);
    if (p) issues.push(p);
  }

  // ── Email ──
  const emailTrim = form.email.trim();
  if (!emailTrim) {
    issues.push("Email address is required.");
  } else if (emailTrim.length > L.email) {
    issues.push("Email address is too long.");
  } else if (!isEmail(emailTrim)) {
    issues.push("Please enter a valid email address.");
  } else if (isDisposableEmail(emailTrim)) {
    issues.push("Temporary/disposable email addresses are not allowed. Please use a permanent email.");
  } else {
    const suggestedDomain = findLikelyDomainTypo(emailTrim);
    if (suggestedDomain) {
      const [localPart] = emailTrim.split("@");
      issues.push(`Did you mean ${localPart}@${suggestedDomain}? Please double-check your email for typos.`);
    }
  }

  // ── Contact, address, birthday ──
  const contactTrim = form.contact.trim();
  if (!contactTrim) {
    issues.push("Contact number is required.");
  } else if (contactTrim.length > L.contact) {
    issues.push(`Contact number is too long (maximum ${L.contact} characters).`);
  } else {
    const p = contactProblem(contactTrim);
    if (p) issues.push(p);
  }

  if (!form.address.trim()) {
    issues.push("Address is required.");
  } else {
    checkText(issues, "Address", form.address, L.address);
  }

  if (!form.birthday.trim()) {
    issues.push("Birthday is required.");
  } else {
    const p = birthdayProblem(form.birthday.trim());
    if (p) issues.push(p);
  }

  // ── Drop-downs ──
  if (!form.gender.trim())            issues.push("Gender is required.");
  if (!form.civilStatus.trim())       issues.push("Civil status is required.");
  if (!form.hasDisability.trim())     issues.push("Please indicate if you have a disability.");
  if (form.hasDisability === "Yes")   checkText(issues, "Disability details", form.disabilityDetails, L.disabilityDetails);
  if (!form.employmentStatus.trim())  issues.push("Employment status is required.");

  // ── Employed / Unemployed sub-questions ──
  issues.push(...getEmploymentIssues(form));

  if (!form.ofwStatus.trim())         issues.push("OFW status is required.");
  if (!form.fourPsBeneficiary.trim()) issues.push("Please indicate if you are a 4Ps beneficiary.");

  // ── Education ──
  if (!form.educationalAttainment.trim()) issues.push("Educational attainment is required.");

  if (!form.school.trim()) {
    issues.push("School name is required.");
  } else {
    checkText(issues, "School", form.school, L.school);
  }

  if (!form.degree.trim()) {
    issues.push("Degree/Course is required.");
  } else {
    checkText(issues, "Course / degree", form.degree, L.degree);
  }

  // ── Preferences ──
  if (!form.preferredOccupation.trim()) {
    issues.push("Preferred occupation is required.");
  } else {
    checkText(issues, "Preferred occupation", form.preferredOccupation, L.preferredOccupation);
  }

  if (!form.preferredWorkLocation.trim()) {
    issues.push("Preferred work location is required.");
  } else {
    checkText(issues, "Preferred work location", form.preferredWorkLocation, L.preferredWorkLocation);
  }

  // ── Languages ──
  if (form.languages.length === 0) {
    issues.push("Please select at least one language you're proficient in.");
  }
  if (form.languages.includes("Others")) {
    if (!form.otherLanguage.trim()) {
      issues.push("Please specify your other language(s).");
    } else {
      checkText(issues, "Other language", form.otherLanguage, L.otherLanguage);
    }
  }

  if (!form.consentGiven) {
    issues.push("You must agree to the data privacy consent before submitting.");
  }

  return issues;
}

// ── localStorage helpers ──────────────────────────────────────────────────────

const LS_FORM      = "peso_jobfair_schedules_draft";
const LS_SUBMITTED = "peso_jobfair_schedules_submitted";   // old key: only removed now, never stored again

const EMPTY_FORM: JobFairSchedulesFormState = {
  jobFairId:             "",
  jobFairName:           "",
  jobFairDate:           "",
  jobFairTime:           "",
  jobFairVenue:          "",
  firstName:             "",
  middleName:            "",
  lastName:              "",
  email:                 "",
  contact:               "",
  address:               "",
  birthday:              "",
  gender:                "",
  civilStatus:           "",
  hasDisability:         "",
  disabilityDetails:     "",
  employmentStatus:      "",
  employmentType:        "",
  employmentTypeDetail:  "",
  monthsLookingForWork:  "",
  unemployedReason:      "",
  unemployedReasonDetail: "",
  ofwStatus:             "",
  fourPsBeneficiary:     "",
  educationalAttainment: "",
  school:                "",
  degree:                "",
  preferredOccupation:   "",
  preferredWorkLocation: "",
  languages:             [],
  otherLanguage:         "",
  consentGiven:          false,
};

const SENSITIVE_FIELDS: (keyof JobFairSchedulesFormState)[] = ["email", "contact", "address"];

function loadForm(): JobFairSchedulesFormState {
  try {
    const raw = localStorage.getItem(LS_FORM);
    if (!raw) return EMPTY_FORM;
    const parsed = JSON.parse(raw) as Partial<JobFairSchedulesFormState>;
    // Drafts saved before the employment fields existed simply get blanks.
    return { ...EMPTY_FORM, ...parsed };
  } catch { return EMPTY_FORM; }
}

function saveForm(form: JobFairSchedulesFormState): void {
  try {
    const safeToStore: Partial<JobFairSchedulesFormState> = { ...form };
    for (const field of SENSITIVE_FIELDS) delete safeToStore[field];
    localStorage.setItem(LS_FORM, JSON.stringify(safeToStore));
  } catch { /* silent */ }
}

function clearDraft(): void {
  try {
    localStorage.removeItem(LS_FORM);
    localStorage.removeItem(LS_SUBMITTED);
  } catch { /* silent */ }
}

// ── Root component ────────────────────────────────────────────────────────────

export default function JobFairSchedules() {
  const navigate = useNavigate();

  const [form, setForm]                   = useState<JobFairSchedulesFormState>(() => loadForm());
  const [attempted, setAttempted]         = useState(false);
  const [submitting, setSubmitting]       = useState(false);
  const [submitError, setSubmitError]     = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(false);   // lives only in this visit; a reload goes back to the form
  const [editingDetails, setEditingDetails] = useState(false); // returning applicant editing their saved details
  const [savedOnly, setSavedOnly]         = useState(false);   // they saved edits without a new registration
  const [emailError, setEmailError]       = useState<string | null>(null);   // confirmation email problem
  const [isMobile, setIsMobile]           = useState(false);
  const formTopRef                        = useRef<HTMLDivElement>(null);
  const [fairs, setFairs]               = useState<JobFairSchedulesJobFair[]>([]);
  const [fairsStatus, setFairsStatus]   = useState<JobFairsStatus>("loading");
  const [emailVerified, setEmailVerified]           = useState(false);
  const [verifiedByGoogle, setVerifiedByGoogle]     = useState(false);   // memory only: gone on reload
  const [verificationToken, setVerificationToken]   = useState<string | null>(null);
  const [returningApplicant, setReturningApplicant] = useState<JobFairReturningApplicant | null>(null);
  const loadFairs = useCallback(async () => {
    setFairsStatus("loading");
    const result = await fetchJobFairs();
    if (result.success) {
      setFairs(result.fairs);
      setFairsStatus("ready");
    } else {
      setFairsStatus("error");
    }
  }, []);

  useEffect(() => {
    void loadFairs();
  }, [loadFairs]);

  useEffect(() => {
    if (fairsStatus !== "ready" || !form.jobFairId || submitSuccess) return;
    const match = fairs.find(f => f.id === form.jobFairId);
    setForm(prev => {
      if (!match) {
        return {
          ...prev,
          jobFairId: "", jobFairName: "", jobFairDate: "", jobFairTime: "", jobFairVenue: "",
        };
      }

      if (
        prev.jobFairName  === match.name &&
        prev.jobFairDate  === match.date &&
        prev.jobFairTime  === match.time &&
        prev.jobFairVenue === match.venue
      ) {
        return prev;
      }
      return {
        ...prev,
        jobFairName:  match.name,
        jobFairDate:  match.date,
        jobFairTime:  match.time,
        jobFairVenue: match.venue,
      };
    });
  }, [fairs, fairsStatus, form.jobFairId, submitSuccess]);

  useEffect(() => {
    const mq     = window.matchMedia("(max-width: 900px)");
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  // Older versions remembered "already submitted" in the browser, which kept showing the
  // confirmation page forever. Clear that leftover.
  useEffect(() => {
    try { localStorage.removeItem(LS_SUBMITTED); } catch { /* silent */ }
  }, []);

  const isMounted = useRef(false);
  useEffect(() => {
    if (!isMounted.current) { isMounted.current = true; return; }
    // A returning person's details come from the server: never keep them in the browser.
    if (returningApplicant) return;
    saveForm(form);
  }, [form, returningApplicant]);

  useEffect(() => {
    if (submitSuccess) {
      formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [submitSuccess]);
  useEffect(() => {
    if (returningApplicant) {
      formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    // Only when it switches between null and a value, not on every refresh of the summary.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!returningApplicant]);

  const issues = attempted
    ? getJobFairSchedulesIssues(form, emailVerified)
    : [];

  const updateForm = (patch: Partial<JobFairSchedulesFormState>) => {
    setForm(prev => ({ ...prev, ...patch }));
    setSubmitError(null);
  };

  const toggleLanguage = (lang: string) => {
    setForm(prev => ({
      ...prev,
      languages: prev.languages.includes(lang)
        ? prev.languages.filter(l => l !== lang)
        : [...prev.languages, lang],
    }));
    setSubmitError(null);
  };

  const handleSelectFair = (fair: JobFairSchedulesJobFair) => {
    if (isDeadlinePassed(fair.deadline)) return;

    setForm(prev => ({
      ...prev,
      jobFairId:    fair.id,
      jobFairName:  fair.name,
      jobFairDate:  fair.date,
      jobFairTime:  fair.time,
      jobFairVenue: fair.venue,
    }));
    setAttempted(false);
    setSubmitError(null);
    setTimeout(() => {
      formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const handleBackToFairs = () => {
    setEditingDetails(false);
    setSavedOnly(false);
    setForm(prev => ({
      ...prev,
      jobFairId:    "",
      jobFairName:  "",
      jobFairDate:  "",
      jobFairTime:  "",
      jobFairVenue: "",
      ...(returningApplicant ? { consentGiven: false } : {}),
    }));
    setAttempted(false);
    setSubmitError(null);
    void loadFairs(); // pick up anything the admin changed meanwhile
  };

  const handleEmailVerified = (
    email: string,
    token: string,
    returning: JobFairReturningApplicant | null,
    google?: { firstName: string; lastName: string }
  ) => {
    const summary = normalizeReturningApplicant(returning);

    // Returning person: fill the form with what we have on file (they can edit all but the email).
    setForm(prev => ({
      ...prev,
      ...(summary?.profile ?? {}),
      email,
      // New applicant verified with Google: start with the name from Google (they can still edit it).
      ...(!summary && google ? {
        firstName: prev.firstName || google.firstName.toUpperCase(),
        lastName:  prev.lastName  || google.lastName.toUpperCase(),
      } : {}),
      ...(summary ? { consentGiven: false } : {}),
    }));
    setEditingDetails(false);
    setSavedOnly(false);
    setVerificationToken(token);
    setEmailVerified(true);
    setVerifiedByGoogle(!!google);
    setReturningApplicant(summary);
    setSubmitError(null);
  };

  const handleChangeEmail = () => {
    setEmailVerified(false);
    setVerifiedByGoogle(false);
    setVerificationToken(null);
    setSubmitError(null);
    setEditingDetails(false);
    setSavedOnly(false);
    // Someone else's saved details must not stay on screen: start the form over, keep the chosen fair.
    setForm(prev => ({
      ...EMPTY_FORM,
      jobFairId:    prev.jobFairId,
      jobFairName:  prev.jobFairName,
      jobFairDate:  prev.jobFairDate,
      jobFairTime:  prev.jobFairTime,
      jobFairVenue: prev.jobFairVenue,
    }));
    setReturningApplicant(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    setSubmitError(null);

    if (!emailVerified || !verificationToken) {
      setSubmitError("Please verify your email before submitting.");
      return;
    }

    if (!form.jobFairId) {
      setSubmitError("Please choose a job fair first.");
      return;
    }

    const validationIssues = getJobFairSchedulesIssues(form, emailVerified);
    if (validationIssues.length > 0) return;

    setSubmitting(true);

    const result = await submitJobFairSchedules(form, verificationToken);
    setSubmitting(false);

    if (result.success) {
      clearDraft();
      // From now on this person is "returning" in this visit: they can edit or register for another fair.
      if (result.returningApplicant) setReturningApplicant(result.returningApplicant);
      setSavedOnly(false);
      setSubmitSuccess(true);
    } else {
      setSubmitError(result.error || "Something went wrong. Please try again.");
    }
  };

  // ── Returning applicant: save edits + register for the selected fair ─────
  const handleSubmitReturning = async () => {
    setAttempted(true);
    setSubmitError(null);

    if (!returningApplicant || !emailVerified || !verificationToken) {
      setSubmitError("Your email verification has expired. Please verify your email again.");
      return;
    }

    if (!form.jobFairId) {
      setSubmitError("Please choose a job fair first.");
      return;
    }

    const alreadyHere = returningApplicant.registeredFairIds.includes(form.jobFairId);
    const fair = fairs.find(f => f.id === form.jobFairId);
    if (!alreadyHere && fair && isDeadlinePassed(fair.deadline)) {
      setSubmitError("Registration for this job fair has closed.");
      return;
    }

    if (getJobFairSchedulesIssues(form, emailVerified).length > 0) return;

    setSubmitting(true);
    const result = await submitReturningJobFair(form, verificationToken);
    setSubmitting(false);

    if (result.success) {
      clearDraft();
      if (result.returningApplicant) setReturningApplicant(result.returningApplicant);
      setSavedOnly(!!result.alreadyRegistered);
      setEmailError(result.emailError ?? null);
      setEditingDetails(false);
      setSubmitSuccess(true);
    } else {
      setSubmitError(result.error || "Something went wrong. Please try again.");
      void loadFairs();
    }
  };

  // "Edit my details" on the confirmation page.
  const handleEditDetails = () => {
    setForm(prev => ({ ...prev, consentGiven: false }));
    setAttempted(false);
    setSubmitError(null);
    setSavedOnly(false);
    setSubmitSuccess(false);
    setEditingDetails(true);
  };

  const handleRegisterAnother = () => {
    if (returningApplicant && emailVerified && verificationToken) {
      setForm(prev => ({
        ...prev,
        jobFairId:    "",
        jobFairName:  "",
        jobFairDate:  "",
        jobFairTime:  "",
        jobFairVenue: "",
        consentGiven: false,
      }));
      setAttempted(false);
      setSubmitError(null);
      setSubmitSuccess(false);
      setEditingDetails(false);
      setSavedOnly(false);
      void loadFairs();
      return;
    }

    clearDraft();
    setForm(EMPTY_FORM);
    setAttempted(false);
    setSubmitError(null);
    setSubmitSuccess(false);
    setEmailVerified(false);
    setVerificationToken(null);
    setReturningApplicant(null);
    setEditingDetails(false);
    setSavedOnly(false);
  };

  return (
    <JobFairSchedulesDesign
      form={form}
      fairs={fairs}
      fairsStatus={fairsStatus}
      issues={issues}
      attempted={attempted}
      submitting={submitting}
      submitError={submitError}
      submitSuccess={submitSuccess}
      isMobile={isMobile}
      formTopRef={formTopRef}
      emailVerified={emailVerified}
      returningApplicant={returningApplicant}
      editingDetails={editingDetails}
      savedOnly={savedOnly}
      emailError={emailError}
      onUpdateForm={updateForm}
      onToggleLanguage={toggleLanguage}
      onSelectFair={handleSelectFair}
      onBackToFairs={handleBackToFairs}
      onReloadFairs={() => { void loadFairs(); }}
      onEmailVerified={handleEmailVerified}
      emailVerifiedByGoogle={verifiedByGoogle}
      onChangeEmail={handleChangeEmail}
      onSubmit={handleSubmit}
      onNavigateHome={() => navigate("/")}
      onRegisterAnother={handleRegisterAnother}
      onSubmitReturning={handleSubmitReturning}
      onEditDetails={handleEditDetails}
    />
  );
}