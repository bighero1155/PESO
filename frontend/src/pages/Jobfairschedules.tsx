/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import isEmail from "validator/lib/isEmail";
import disposableDomains from "disposable-email-domains";
import JobFairSchedulesDesign from "./Jobfairschedulesdesign";

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * One position offered at a job fair. Entered by the admin in the Master
 * Dashboard ("Job Fair Setup" tab) and shown on the public page so applicants
 * know which employers and vacancies to expect.
 *
 * NOTE: the admin also stores a PRIVATE employer email per position. The server
 * never sends it to this page, so it is intentionally not part of this type.
 */
export interface JobFairPosition {
  company: string;
  position: string;
  /** Minimum education label, e.g. "College Graduate". Empty string when not set (older fairs). */
  minEducation: string;
  /** Skills/requirements, one entry per item. May be empty. */
  requiredSkills: string[];
  /** Optional short description. Empty string when none. */
  description: string;
}

/**
 * A job fair as returned by Jobfairschedules.gs ("getJobFairs"). Job fairs are
 * managed by the admin in the Master Dashboard ("Job Fair Setup" tab) — nothing
 * is hardcoded here anymore.
 */
export interface JobFairSchedulesJobFair {
  id: string;
  name: string;
  /** Public Google Drive thumbnail URL, or null when the admin added no image. */
  image: string | null;
  /** Display date, e.g. "June 24, 2026". */
  date: string;
  time: string;
  venue: string;
  /** "YYYY-MM-DD". Registration closes at the end of this day (Philippine time). null = no deadline. */
  deadline: string | null;
  /** Positions the admin listed for this fair. Empty array when none were added. */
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
  ofwStatus: string;
  fourPsBeneficiary: string;
  educationalAttainment: string;
  school: string;
  degree: string;
  /** Typed by the applicant (or built from tapped suggestions). */
  preferredOccupation: string;
  /** Typed by the applicant (or built from tapped suggestions). */
  preferredWorkLocation: string;
  languages: string[];
  otherLanguage: string;
  consentGiven: boolean;
}

/** One earlier registration shown on the "Welcome back" card. */
export interface JobFairRegistration {
  fairName: string;
  date: string;
  time: string;
  venue: string;
}

/**
 * What the server sends back after a verified email that is ALREADY in the
 * sheet (see buildApplicantSummary_ in Jobfairschedules.gs). The contact number
 * is masked; the address is shown in full because the email's owner just
 * proved they own the inbox.
 */
export interface JobFairReturningApplicant {
  name: string;
  contactMasked: string;
  address: string;
  education: string;
  preferredOccupation: string;
  /** Every fair this email has registered for, oldest first. */
  registrations: JobFairRegistration[];
  /** IDs of fairs (open or not) this email is already registered for. */
  registeredFairIds: string[];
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

// ── Field limits ──────────────────────────────────────────────────────────────
// Same numbers as the server (Jobfairschedules.gs). The server is the real gate;
// these just let the applicant see the problem before submitting. The design
// file can also use them for maxLength on the inputs.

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

/** Applicant age range, counted in Philippine time. Same as BIRTHDAY_MIN_AGE / BIRTHDAY_MAX_AGE in the server. */
export const JOBFAIR_SCHEDULES_MIN_AGE = 15;
export const JOBFAIR_SCHEDULES_MAX_AGE = 100;

// ── Registration deadline (per job fair) ──────────────────────────────────────
// Each job fair now carries its own deadline, set by the admin in the Master
// Dashboard. Registration closes at 23:59:59 (Philippine time) on that date.
// The server (Jobfairschedules.gs) re-checks this on submit, so these helpers
// only drive what the page SHOWS — they can't be used to bypass the deadline.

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

/**
 * Live countdown to a fair's deadline (23:59:59 on the deadline date).
 * Call this fresh (e.g. inside a setInterval tick) to get updated values.
 */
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

/**
 * Stable identifier for a position within one job fair: "company||position",
 * lowercased and trimmed. This is the SAME key the Master Dashboard uses to
 * reject duplicate positions (cleanJobFairPositions_), so it is unique per fair.
 * (Position selection was removed from the registration form, so nothing in
 * this form uses it any more.)
 */
export function positionKey(p: Pick<JobFairPosition, "company" | "position">): string {
  return p.company.trim().toLowerCase() + "||" + p.position.trim().toLowerCase();
}

// ── Suggestions for Preferred Occupation / Preferred Work Location ────────────
// The two fields are typed by the applicant. These helpers only feed the
// optional "tap to add" suggestions in the design file; nothing is filled in
// automatically. Several values in one field are joined with ", ".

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

/**
 * Adds `item` to the end of the ", "-separated `value`, or removes it if it is
 * already there. Works even when an item itself contains a comma (e.g. a venue
 * such as "Capiz Gym, Roxas City"). Returns the new field text.
 */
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

// ── Apps Script endpoint ──────────────────────────────────────────────────────
// This one URL handles the job fair list ("getJobFairs"), the OTP send/verify
// actions, the returning-applicant actions ("registerReturning",
// "updateDetails"), AND the final registration submission — see
// Jobfairschedules.gs. It's also passed to the inline email verification
// widget as `otpUrl`.

export const JOBFAIR_SCHEDULES_SUBMIT_URL =
  "https://script.google.com/macros/s/AKfycbzKUt2OyWmN8YIqYi0D7p-HUkIqoQnV7Y-zROGsPVYj-XkZslI2PH3AImWZii5xE3pq/exec";

// ── Fetch job fairs ───────────────────────────────────────────────────────────
// Public, read-only. The server returns only ACTIVE fairs and nothing private
// (employer emails are never included).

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

/** Defensive parse: a malformed or missing positions list becomes an empty array. */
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
    const res = await fetch(JOBFAIR_SCHEDULES_SUBMIT_URL, {
      method:  "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body:    JSON.stringify({ action: "getJobFairs" }),
    });
    const data = await res.json();

    if (!data.success || !Array.isArray(data.fairs)) {
      return { success: false, fairs: [], error: data.error || "Could not load job fairs." };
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
// The summary arrives from the server (verifyOtp, registerReturning,
// updateDetails). This turns anything unexpected into safe values so the
// "Welcome back" view never crashes. Anything that is not an object counts as
// "new applicant" (null).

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
  };
}

// ── Payload builder ───────────────────────────────────────────────────────────
// verificationToken is the signed HMAC token issued by Jobfairschedules.gs
// after a successful OTP check. doPost rejects the submission outright if
// this doesn't verify, so it's required here.
//
// The server looks the job fair up by jobFairId and uses ITS OWN name/date/
// time/venue, so the jobFair* text fields below are informational only.

export function buildJobFairSchedulesPayload(
  form: JobFairSchedulesFormState,
  verificationToken: string
) {
  return {
    formType:              "jobFairSchedules",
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
    // The server ignores the details unless the answer is "Yes", so don't send stale text.
    disabilityDetails:     form.hasDisability === "Yes" ? form.disabilityDetails.trim() : "",
    employmentStatus:      form.employmentStatus,
    ofwStatus:             form.ofwStatus,
    fourPsBeneficiary:     form.fourPsBeneficiary,
    educationalAttainment: form.educationalAttainment,
    school:                form.school.trim(),
    degree:                form.degree.trim(),
    preferredOccupation:   form.preferredOccupation.trim(),
    preferredWorkLocation: form.preferredWorkLocation.trim(),
    languages:             form.languages,
    // The server ignores this unless "Others" is ticked.
    otherLanguage:         form.languages.includes("Others") ? form.otherLanguage.trim() : "",
  };
}

// ── Submission (new applicant) ────────────────────────────────────────────────
// No longer uses mode: "no-cors" — a rejected/invalid verification token (or a
// closed job fair) needs to come back as a real, readable error message
// instead of silently failing as if it succeeded.

export async function submitJobFairSchedules(
  form: JobFairSchedulesFormState,
  verificationToken: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(JOBFAIR_SCHEDULES_SUBMIT_URL, {
      method:  "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body:    JSON.stringify(buildJobFairSchedulesPayload(form, verificationToken)),
    });
    const data = await res.json();

    if (data.success) return { success: true };
    return { success: false, error: data.error || "Something went wrong. Please try again." };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

// ── Returning applicant: register for a fair / update details ────────────────
// Both calls need the email-verification token. Neither one re-sends the whole
// form: the server reuses the details already in the applicant's latest row.

export interface ReturningResult {
  success: boolean;
  error?: string;
  returningApplicant?: JobFairReturningApplicant | null;
}

async function postReturning(body: Record<string, unknown>): Promise<ReturningResult> {
  try {
    const res = await fetch(JOBFAIR_SCHEDULES_SUBMIT_URL, {
      method:  "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body:    JSON.stringify(body),
    });
    const data = await res.json();

    if (data.success) {
      return { success: true, returningApplicant: normalizeReturningApplicant(data.returningApplicant) };
    }
    return { success: false, error: data.error || "Something went wrong. Please try again." };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

/** Registers an existing applicant for ONE more job fair. Only the fair ID is sent. */
export function registerReturningRequest(
  email: string,
  verificationToken: string,
  jobFairId: string
): Promise<ReturningResult> {
  return postReturning({
    action: "registerReturning",
    email: email.trim(),
    verificationToken,
    jobFairId,
  });
}

/** Changes only the contact number and/or the address on the applicant's rows. */
export function updateDetailsRequest(
  email: string,
  verificationToken: string,
  patch: { contact?: string; address?: string }
): Promise<ReturningResult> {
  const body: Record<string, unknown> = {
    action: "updateDetails",
    email: email.trim(),
    verificationToken,
  };
  if (patch.contact) body.contact = patch.contact.trim();
  if (patch.address) body.address = patch.address.trim();
  return postReturning(body);
}

// ── Validation ────────────────────────────────────────────────────────────────

const DISPOSABLE_DOMAIN_SET = new Set(disposableDomains);

/** True if the email's domain is a known disposable/throwaway provider. */
export function isDisposableEmail(value: string): boolean {
  const domain = value.trim().split("@")[1]?.toLowerCase();
  return !!domain && DISPOSABLE_DOMAIN_SET.has(domain);
}

// Common email domains used to catch typos like "gmial.com", "gmail.co", or
// "gmail.con". Same list used across SRA / LRA / JobFair.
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

/** Standard Levenshtein edit-distance between two strings. */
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

/**
 * If the email's domain is a close-but-not-exact match to a popular domain
 * (e.g. "gmail.co", "gmial.com", "gmail.con"), return the likely-intended
 * domain so the UI can suggest it. Returns null if the domain is an exact
 * match to a popular domain, or isn't close to any of them.
 */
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

/** True only for a real calendar date written as YYYY-MM-DD. */
export function isValidIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Today's date (YYYY-MM-DD) in Philippine time. */
export function todayManila(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

/** Whole years between a YYYY-MM-DD birthday and a YYYY-MM-DD "today". */
function ageOn(birthIso: string, todayIso: string): number {
  const [by, bm, bd] = birthIso.split("-").map(Number);
  const [ty, tm, td] = todayIso.split("-").map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age--;
  return age;
}

/**
 * Earliest and latest birthday the form accepts, as YYYY-MM-DD, for the date
 * input's min / max attributes. (Handy in the design file; the server still
 * checks the real rule.)
 */
export function birthdayBounds(): { min: string; max: string } {
  const today = todayManila();
  const y = Number(today.slice(0, 4));
  const mmdd = today.slice(4); // "-MM-DD"
  return {
    min: `${y - JOBFAIR_SCHEDULES_MAX_AGE - 1}${mmdd}`,
    max: `${y - JOBFAIR_SCHEDULES_MIN_AGE}${mmdd}`,
  };
}

/** Returns a message if the birthday is not acceptable, otherwise null. */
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

/** True if the text has at least one letter (works for accented letters such as Ñ). */
function hasLetter(s: string): boolean {
  for (const c of s) {
    if (c.toLowerCase() !== c.toUpperCase()) return true;
  }
  return false;
}

/** A person's name: no digits or symbol characters, at least one letter. "N/A" is allowed when allowNA is true. */
function nameProblem(value: string, label: string, allowNA: boolean): string | null {
  if (allowNA && value.toUpperCase() === "N/A") return null;
  if (!hasLetter(value) || /[\d{}[\]=+*@#$%^&|\\/;:"?!~`_]/.test(value)) {
    return `${label} contains characters that are not allowed.`;
  }
  return null;
}

/** Contact number: digits, + ( ) - . and spaces only, 7 to 15 digits. */
function contactProblem(value: string): string | null {
  const digits = value.replace(/\D/g, "").length;
  if (!/^[0-9+()\-.\s]+$/.test(value) || digits < 7 || digits > 15) {
    return "Please enter a valid contact number.";
  }
  return null;
}

/** Length + angle-bracket check for one free-text field. Pushes at most one message. */
function checkText(issues: string[], label: string, value: string, max: number): void {
  const v = value.trim();
  if (!v) return;
  if (v.length > max) {
    issues.push(`${label} is too long (maximum ${max} characters).`);
  } else if (/[<>]/.test(v)) {
    issues.push(`${label} contains characters that are not allowed.`);
  }
}

/**
 * `emailVerified` is required (not optional) so every call site is forced to
 * think about whether verification has happened yet — see
 * Jobfairschedulesdesign.tsx's inline widget, which is the thing that
 * actually sets it to true. Mirrors the same change made to
 * getStep1Issues in Jobs.tsx.
 *
 * NOTE: the "… is required." messages below are matched by exact text in
 * Jobfairschedulesdesign.tsx (hasIssue) to highlight fields, so don't reword
 * them. The newer format/length messages only appear in the summary list.
 *
 * Only used for NEW applicants. A returning applicant's details already live
 * on the server, so nothing here runs for them.
 */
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
// Only NEW applicants use these. A returning applicant's registration is
// recorded on the server (by email), so nothing about it is saved in the
// browser: reloading the page simply asks them to verify again.

const LS_FORM      = "peso_jobfair_schedules_draft";
const LS_SUBMITTED = "peso_jobfair_schedules_submitted";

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

// PII fields stripped before writing the draft to localStorage — same
// pattern as Jobs.tsx. They reset on refresh; everything else autosaves.
const SENSITIVE_FIELDS: (keyof JobFairSchedulesFormState)[] = ["email", "contact", "address"];

function loadForm(): JobFairSchedulesFormState {
  try {
    const raw = localStorage.getItem(LS_FORM);
    if (!raw) return EMPTY_FORM;
    const parsed = JSON.parse(raw) as Partial<JobFairSchedulesFormState>;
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

function loadSubmitted(): boolean {
  try { return localStorage.getItem(LS_SUBMITTED) === "true"; }
  catch { return false; }
}

function saveSubmitted(): void {
  try { localStorage.setItem(LS_SUBMITTED, "true"); } catch { /* silent */ }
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
  const [submitSuccess, setSubmitSuccess] = useState(() => loadSubmitted());
  const [isMobile, setIsMobile]           = useState(false);
  const formTopRef                        = useRef<HTMLDivElement>(null);

  // Job fairs come from the admin-managed JobFairs sheet (via Apps Script).
  const [fairs, setFairs]               = useState<JobFairSchedulesJobFair[]>([]);
  const [fairsStatus, setFairsStatus]   = useState<JobFairsStatus>("loading");

  // Email verification state — intentionally NOT persisted to localStorage.
  // A page reload always requires re-verification, on purpose.
  const [emailVerified, setEmailVerified]           = useState(false);
  const [verificationToken, setVerificationToken]   = useState<string | null>(null);

  // Set when the verified email already has a registration. While this is not
  // null, the design shows the "Welcome back" view instead of the form. Not
  // persisted either.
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

  // Keep a saved draft honest: if the fair it points at was removed/deactivated
  // by the admin (or an old hardcoded ID is still in localStorage), clear the
  // selection; otherwise refresh its date/time/venue from the latest data.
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

  const isMounted = useRef(false);
  useEffect(() => {
    if (!isMounted.current) { isMounted.current = true; return; }
    saveForm(form);
  }, [form]);

  useEffect(() => {
    if (submitSuccess) {
      formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [submitSuccess]);

  // Scroll to the top of the form when the "Welcome back" view appears.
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
    // Registration for a fair can close while the page is open — don't let a
    // stale card start a registration the server would reject anyway.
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
    setForm(prev => ({
      ...prev,
      jobFairId:    "",
      jobFairName:  "",
      jobFairDate:  "",
      jobFairTime:  "",
      jobFairVenue: "",
      // A returning applicant consents again for each fair they register for.
      ...(returningApplicant ? { consentGiven: false } : {}),
    }));
    setAttempted(false);
    setSubmitError(null);
    void loadFairs(); // pick up anything the admin changed meanwhile
  };

  // Called by the inline email-verification widget once the OTP is
  // confirmed. Fills the form's email field and flips emailVerified. When the
  // server says this email already has a registration, it also sends a summary:
  // that switches the page to the "Welcome back" view, and consent starts
  // unticked so it is given again for the new registration.
  const handleEmailVerified = (
    email: string,
    token: string,
    returning: JobFairReturningApplicant | null
  ) => {
    const summary = normalizeReturningApplicant(returning);

    setForm(prev => ({
      ...prev,
      email,
      ...(summary ? { consentGiven: false } : {}),
    }));
    setVerificationToken(token);
    setEmailVerified(true);
    setReturningApplicant(summary);
    setSubmitError(null);
  };

  // Lets someone back out of a completed verification to use a different
  // address. Clears the stored token too, since it's bound to the old email.
  const handleChangeEmail = () => {
    setEmailVerified(false);
    setVerificationToken(null);
    setReturningApplicant(null);
    setSubmitError(null);
    setForm(prev => ({ ...prev, email: "", consentGiven: false }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    setSubmitError(null);

    // Second guard on top of the UI blocking submit until verified — submit
    // can't proceed without a verified token no matter how it's triggered.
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
      saveSubmitted();
      setSubmitSuccess(true);
    } else {
      setSubmitError(result.error || "Something went wrong. Please try again.");
    }
  };

  // ── Returning applicant: register for the selected fair ───────────────────
  // Only the fair ID is sent; the server copies everything else from the
  // applicant's latest row. The success page is NOT remembered in
  // localStorage (saveSubmitted is for new applicants only).
  const handleSubmitReturning = async () => {
    setSubmitError(null);

    if (!returningApplicant || !emailVerified || !verificationToken) {
      setSubmitError("Your email verification has expired. Please verify your email again.");
      return;
    }

    if (!form.jobFairId) {
      setSubmitError("Please choose a job fair first.");
      return;
    }

    if (returningApplicant.registeredFairIds.includes(form.jobFairId)) {
      setSubmitError("You're already registered for this job fair.");
      return;
    }

    const fair = fairs.find(f => f.id === form.jobFairId);
    if (fair && isDeadlinePassed(fair.deadline)) {
      setSubmitError("Registration for this job fair has closed.");
      return;
    }

    if (!form.consentGiven) {
      setSubmitError("You must agree to the data privacy consent before registering.");
      return;
    }

    setSubmitting(true);
    const result = await registerReturningRequest(form.email, verificationToken, form.jobFairId);
    setSubmitting(false);

    if (result.success) {
      if (result.returningApplicant) setReturningApplicant(result.returningApplicant);
      setSubmitSuccess(true);
    } else {
      setSubmitError(result.error || "Something went wrong. Please try again.");
      // The fair may have been closed or removed meanwhile: reload the list.
      void loadFairs();
    }
  };

  // ── Returning applicant: update contact number / address ──────────────────
  const handleUpdateDetails = async (
    patch: { contact?: string; address?: string }
  ): Promise<{ success: boolean; error?: string }> => {
    if (!emailVerified || !verificationToken) {
      return { success: false, error: "Your email verification has expired. Please verify your email again." };
    }

    const result = await updateDetailsRequest(form.email, verificationToken, patch);
    if (result.success && result.returningApplicant) {
      setReturningApplicant(result.returningApplicant);
    }
    return { success: result.success, error: result.error };
  };

  const handleRegisterAnother = () => {
    // A returning applicant stays verified: only the fair choice and the
    // success screen are reset, so they can pick another fair right away.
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
      onUpdateForm={updateForm}
      onToggleLanguage={toggleLanguage}
      onSelectFair={handleSelectFair}
      onBackToFairs={handleBackToFairs}
      onReloadFairs={() => { void loadFairs(); }}
      onEmailVerified={handleEmailVerified}
      onChangeEmail={handleChangeEmail}
      onSubmit={handleSubmit}
      onNavigateHome={() => navigate("/")}
      onRegisterAnother={handleRegisterAnother}
      onSubmitReturning={handleSubmitReturning}
      onUpdateDetails={handleUpdateDetails}
    />
  );
}