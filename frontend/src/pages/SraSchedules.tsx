/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import isEmail from "validator/lib/isEmail";
import disposableDomains from "disposable-email-domains";
import SraSchedulesDesign from "./SraSchedulesDesign";

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * One position offered at an SRA event. Entered by the admin in the Master
 * Dashboard and shown on the public page so applicants know which employers
 * and vacancies to expect.
 *
 * NOTE: the admin also stores a PRIVATE employer email per position. The server
 * never sends it to this page, so it is intentionally not part of this type.
 */
export interface SraPosition {
  company: string;
  position: string;
  /** Minimum education label, e.g. "College Graduate". Empty string when not set. */
  minEducation: string;
  /** Skills/requirements, one entry per item. May be empty. */
  requiredSkills: string[];
  /** Optional short description. Empty string when none. */
  description: string;
}

/**
 * An SRA event as returned by SraSchedules.gs ("getSraEvents"). Events are
 * managed by the admin in the Master Dashboard, nothing is hardcoded here.
 */
export interface SraEvent {
  id: string;
  name: string;
  /** Public Google Drive thumbnail URL, or null when the admin added no image. */
  image: string | null;
  /** Display date, e.g. "July 12, 2026". */
  date: string;
  time: string;
  venue: string;
  /** "YYYY-MM-DD". Registration closes at the end of this day (Philippine time). null = no deadline. */
  deadline: string | null;
  /** Positions the admin listed for this event. Empty array when none were added. */
  positions: SraPosition[];
}

export type SraEventsStatus = "loading" | "ready" | "error";

export interface SraFormState {
  sraId: string;
  sraName: string;
  sraDate: string;
  sraTime: string;
  sraVenue: string;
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
  preferredOccupation: string;
  preferredWorkLocation: string;
  languages: string[];
  otherLanguage: string;
  consentGiven: boolean;
}

/** One earlier registration shown on the "Welcome back" card. */
export interface SraRegistration {
  eventName: string;
  date: string;
  time: string;
  venue: string;
}

/**
 * What the server sends after a verified email that is ALREADY in the sheet
 * (see buildApplicantSummary_ in SraSchedules.gs). The contact number is
 * masked; the address is shown in full because the email's owner just proved
 * they own the inbox.
 */
export interface SraReturningApplicant {
  name: string;
  contactMasked: string;
  address: string;
  education: string;
  preferredOccupation: string;
  /** Every event this email has registered for, oldest first. */
  registrations: SraRegistration[];
  /** IDs of events (open or not) this email is already registered for. */
  registeredEventIds: string[];
}

// ── Data ──────────────────────────────────────────────────────────────────────

export const SRA_EDUCATION_LEVELS = [
  { rank: 1, label: "Elementary Graduate" },
  { rank: 2, label: "High School Graduate" },
  { rank: 3, label: "Senior High School" },
  { rank: 4, label: "College Undergraduate" },
  { rank: 5, label: "College Graduate" },
  { rank: 6, label: "Post-Graduate" },
  { rank: 7, label: "Vocational (TESDA) Graduate" },
  { rank: 8, label: "ALS Graduate" },
];

export const SRA_DEGREE_OPTIONS = [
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

// These option lists are mirrored by the ALLOWED_* lists in SraSchedules.gs.
// If you change one here, change it there too, or the server will reject it.
export const SRA_GENDER_OPTIONS     = ["Male", "Female"];
export const SRA_CIVIL_OPTIONS      = ["Single", "Married", "Widowed", "Separated", "Divorced"];
export const SRA_DISABILITY_OPTIONS = ["None", "Yes"];
export const SRA_EMPLOYMENT_OPTIONS = ["Employed", "Unemployed"];
export const SRA_OFW_OPTIONS        = ["Yes", "No"];
export const SRA_FOURPS_OPTIONS     = ["Yes", "No"];
export const SRA_LANGUAGE_OPTIONS   = ["Filipino", "English", "Hiligaynon/Ilonggo", "Cebuano", "Others"];

// ── Field limits (same numbers as cleanSraSubmission_ in SraSchedules.gs) ─────
// The server enforces these for real; checking them here just lets the
// applicant see the problem before submitting. The design file also uses
// SRA_LIMITS for maxLength on the inputs and for the returning-applicant editor.
// email is 200 because the server caps it at APPLICANT_EMAIL_MAX (200).

export const SRA_LIMITS = {
  name:              100,
  email:             200,
  contact:           40,
  address:           300,
  disabilityDetails: 300,
  school:            200,
  degree:            200,
  occupation:        300,
  location:          200,
  otherLanguage:     100,
} as const;

export const SRA_MIN_AGE = 15;
export const SRA_MAX_AGE = 100;

/** True only for a real calendar date written as YYYY-MM-DD. */
function isValidIsoDate(s: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const [y, m, d] = s.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

/** Today's date as YYYY-MM-DD in Philippine time. */
function todayPH(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
}

/**
 * Returns a message when the birthday is not acceptable, or null when it is.
 * Same rules as validateBirthday_ on the server: real date, not in the future,
 * and an age between SRA_MIN_AGE and SRA_MAX_AGE.
 */
export function getBirthdayIssue(birthday: string): string | null {
  const s = birthday.trim();
  if (!s) return "Birthday is required.";
  if (!isValidIsoDate(s)) return "Birthday is not a valid date.";

  const today = todayPH();
  if (s > today) return "Birthday can't be in the future.";

  const [by, bm, bd] = s.split("-").map(Number);
  const [ty, tm, td] = today.split("-").map(Number);
  let age = ty - by;
  if (tm < bm || (tm === bm && td < bd)) age--;

  if (age < SRA_MIN_AGE) return `Applicants must be at least ${SRA_MIN_AGE} years old.`;
  if (age > SRA_MAX_AGE) return "Birthday is not valid.";
  return null;
}

/** Digits with optional + ( ) - and spaces, 7 to 15 digits in total. */
export function isValidContact(value: string): boolean {
  const s = value.trim();
  const digits = s.replace(/\D/g, "");
  return /^[+0-9][0-9 ()+-]*$/.test(s) && digits.length >= 7 && digits.length <= 15;
}

// ── Registration deadline (per event) ─────────────────────────────────────────
// Each SRA event carries its own deadline, set by the admin in the Master
// Dashboard. Registration closes at 23:59:59 (Philippine time) on that date.
// The server (SraSchedules.gs) re-checks this on submit, so these helpers only
// drive what the page SHOWS, they can't be used to bypass the deadline.

function deadlineEndMs(deadline: string | null): number | null {
  if (!deadline) return null;
  const ms = new Date(deadline + "T23:59:59+08:00").getTime();
  return Number.isNaN(ms) ? null : ms;
}

/** True once the end of the deadline day has passed. An event with no deadline is never "passed". */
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
 * Live countdown to an event's deadline (23:59:59 on the deadline date).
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
  positions: SraPosition[];
}

/** Groups an event's positions by company (case-insensitive), keeping the admin's order. */
export function groupPositionsByCompany(positions: SraPosition[]): PositionGroup[] {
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
 * Stable identifier for a position within one SRA event: "company||position",
 * lowercased and trimmed. This is the SAME key the Master Dashboard uses to
 * reject duplicate positions, so it is unique per event. (Position selection
 * was removed from the registration form, so nothing in this form uses it any
 * more.)
 */
export function positionKey(p: Pick<SraPosition, "company" | "position">): string {
  return p.company.trim().toLowerCase() + "||" + p.position.trim().toLowerCase();
}

// ── Apps Script endpoint ──────────────────────────────────────────────────────
// This one URL handles the event list ("getSraEvents"), the OTP send/verify
// actions, the returning-applicant actions ("registerReturning", "updateDetails")
// AND the final registration submission, see SraSchedules.gs.
// It's also passed to the inline email verification widget as `otpUrl`.

export const SRA_SUBMIT_URL =
  "https://script.google.com/macros/s/AKfycbzlCH-FoeIh7OBzFtYiwfOKPTk61-1yT6kepAFIblUKHiF4EFbLWdZihv4towLX76K_uA/exec";

// ── Fetch SRA events ──────────────────────────────────────────────────────────
// Public, read-only. The server returns only ACTIVE events and nothing private
// (employer emails are never included).

interface RawSraPosition {
  company?: unknown;
  position?: unknown;
  minEducation?: unknown;
  requiredSkills?: unknown;
  description?: unknown;
}

interface RawSraEvent {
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
function parsePositions(raw: unknown): SraPosition[] {
  if (!Array.isArray(raw)) return [];

  const result: SraPosition[] = [];
  for (const item of raw as RawSraPosition[]) {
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

export async function fetchSraEvents(): Promise<{
  success: boolean;
  events: SraEvent[];
  error?: string;
}> {
  try {
    const res = await fetch(SRA_SUBMIT_URL, {
      method:  "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body:    JSON.stringify({ action: "getSraEvents" }),
    });
    const data = await res.json();

    if (!data.success || !Array.isArray(data.events)) {
      return { success: false, events: [], error: data.error || "Could not load recruitment activities." };
    }

    const events: SraEvent[] = (data.events as RawSraEvent[]).map(e => ({
      id:        String(e.id ?? ""),
      name:      String(e.name ?? ""),
      image:     e.image ? String(e.image) : null,
      date:      String(e.date ?? ""),
      time:      String(e.time ?? ""),
      venue:     String(e.venue ?? ""),
      deadline:  e.deadline ? String(e.deadline) : null,
      positions: parsePositions(e.positions),
    }));

    return { success: true, events };
  } catch (err) {
    return { success: false, events: [], error: (err as Error).message };
  }
}

// ── Returning applicant: parse the server summary ────────────────────────────
// Turns anything unexpected into safe values so the "Welcome back" view never
// crashes. Anything that is not an object counts as "new applicant" (null).

export function normalizeReturningApplicant(raw: unknown): SraReturningApplicant | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;

  const str = (v: unknown) => (typeof v === "string" ? v : "");

  const registrations: SraRegistration[] = Array.isArray(r.registrations)
    ? r.registrations
        .filter((p): p is Record<string, unknown> => !!p && typeof p === "object")
        .map(p => ({
          eventName: str(p.eventName),
          date:      str(p.date),
          time:      str(p.time),
          venue:     str(p.venue),
        }))
        .filter(p => p.eventName)
    : [];

  const registeredEventIds = Array.isArray(r.registeredEventIds)
    ? r.registeredEventIds.filter((id): id is string => typeof id === "string")
    : [];

  return {
    name:                str(r.name),
    contactMasked:       str(r.contactMasked),
    address:             str(r.address),
    education:           str(r.education),
    preferredOccupation: str(r.preferredOccupation),
    registrations,
    registeredEventIds,
  };
}

// ── Payload builder ───────────────────────────────────────────────────────────
// verificationToken is the signed HMAC token issued by SraSchedules.gs after
// a successful OTP check. doPost rejects the submission outright if this
// doesn't verify, so it's required here.
//
// The server looks the event up by sraId and uses ITS OWN name/date/time/venue,
// so the sra* text fields below are informational only.

export function buildSraPayload(form: SraFormState, verificationToken: string) {
  return {
    formType:              "sra",
    verificationToken:     verificationToken,
    sraId:                 form.sraId,
    sraName:               form.sraName,
    sraDate:               form.sraDate,
    sraTime:               form.sraTime,
    sraVenue:              form.sraVenue,
    firstName:             form.firstName.trim(),
    middleName:            form.middleName.trim(),
    lastName:              form.lastName.trim(),
    email:                 form.email.trim(),
    contact:               form.contact.trim(),
    address:               form.address.trim(),
    birthday:              form.birthday.trim(),
    gender:                form.gender,
    civilStatus:           form.civilStatus,
    hasDisability:         form.hasDisability,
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
    otherLanguage:         form.languages.includes("Others") ? form.otherLanguage.trim() : "",
  };
}

// ── Submission (new applicant) ────────────────────────────────────────────────
// No longer uses mode: "no-cors": a rejected/invalid verification token (or a
// closed event, or an email that already has a registration) needs to come
// back as a real, readable error message instead of silently failing.

export async function submitSra(
  form: SraFormState,
  verificationToken: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(SRA_SUBMIT_URL, {
      method:  "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body:    JSON.stringify(buildSraPayload(form, verificationToken)),
    });
    const data = await res.json();

    if (data.success) return { success: true };
    return { success: false, error: data.error || "Something went wrong. Please try again." };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

// ── Returning applicant: register for an event / update details ──────────────
// Both calls need the email-verification token. Neither re-sends the whole
// form: the server reuses the details already in the applicant's latest row.

export interface ReturningResult {
  success: boolean;
  error?: string;
  returningApplicant?: SraReturningApplicant | null;
}

async function postReturning(body: Record<string, unknown>): Promise<ReturningResult> {
  try {
    const res = await fetch(SRA_SUBMIT_URL, {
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

/** Registers an existing applicant for ONE more event. Only the event ID is sent. */
export function registerReturningRequest(
  email: string,
  verificationToken: string,
  sraId: string
): Promise<ReturningResult> {
  return postReturning({
    action: "registerReturning",
    email: email.trim(),
    verificationToken,
    sraId,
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

// ── Email typo detection ─────────────────────────────────────────────────────
// Catches typo'd real domains (gmail.co, gmial.com, gmail.comm) that pass
// isEmail()'s format check but are almost certainly mistakes.

const POPULAR_EMAIL_DOMAINS = [
  "gmail.com",
  "yahoo.com",
  "outlook.com",
  "hotmail.com",
  "icloud.com",
  "aol.com",
  "yahoo.com.ph",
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

/**
 * Flags a likely typo of a popular email domain (e.g. gmail.co, gmial.com,
 * gmail.con): 1-2 edits away from a known provider, but not an exact match.
 * Returns the corrected email (with the popular domain swapped in), or null
 * if no likely typo is found.
 */
function findLikelyDomainTypo(email: string): string | null {
  const parts = email.trim().split("@");
  if (parts.length !== 2) return null;
  const [local, domain] = parts;
  const domainLower = domain.toLowerCase();

  if (POPULAR_EMAIL_DOMAINS.includes(domainLower)) return null;

  for (const popular of POPULAR_EMAIL_DOMAINS) {
    const distance = levenshteinDistance(domainLower, popular);
    if (distance > 0 && distance <= 2) {
      return `${local}@${popular}`;
    }
  }
  return null;
}

/**
 * `emailVerified` is required (not optional) so every call site is forced to
 * think about whether verification has happened yet.
 *
 * NOTE: the exact message texts below are matched by SraSchedulesDesign.tsx
 * (hasIssue), so don't reword them.
 *
 * Only used for NEW applicants. A returning applicant's details already live
 * on the server, so nothing here runs for them.
 */
export function getSraIssues(
  form: SraFormState,
  emailVerified: boolean
): string[] {
  const issues: string[] = [];

  // Adds a "too long" message when a trimmed value is over its limit.
  const checkLength = (value: string, max: number, label: string) => {
    if (value.trim().length > max) issues.push(`${label} is too long (${max} characters max).`);
  };

  // Adds a message when a value is not one of the allowed options (empty is
  // handled by the "required" checks, so it is skipped here).
  const checkOption = (value: string, allowed: string[], label: string) => {
    if (value.trim() && !allowed.includes(value)) issues.push(`Please choose a valid ${label}.`);
  };

  if (!emailVerified) {
    issues.push("Please verify your email before continuing.");
  }

  if (!form.firstName.trim())  issues.push("First name is required.");
  if (!form.middleName.trim()) issues.push("Middle name is required.");
  if (!form.lastName.trim())   issues.push("Last name is required.");
  checkLength(form.firstName,  SRA_LIMITS.name, "First name");
  checkLength(form.middleName, SRA_LIMITS.name, "Middle name");
  checkLength(form.lastName,   SRA_LIMITS.name, "Last name");

  if (!form.email.trim()) {
    issues.push("Email address is required.");
  } else if (form.email.trim().length > SRA_LIMITS.email) {
    issues.push(`Email is too long (${SRA_LIMITS.email} characters max).`);
  } else if (!isEmail(form.email.trim())) {
    issues.push("Please enter a valid email address.");
  } else if (isDisposableEmail(form.email.trim())) {
    issues.push("Temporary/disposable email addresses are not allowed. Please use a permanent email.");
  } else {
    const suggestion = findLikelyDomainTypo(form.email.trim());
    if (suggestion) {
      issues.push(`Did you mean ${suggestion}? Please double-check your email for typos.`);
    }
  }

  if (!form.contact.trim()) {
    issues.push("Contact number is required.");
  } else if (form.contact.trim().length > SRA_LIMITS.contact || !isValidContact(form.contact)) {
    issues.push("Please enter a valid contact number.");
  }

  if (!form.address.trim()) issues.push("Address is required.");
  checkLength(form.address, SRA_LIMITS.address, "Address");

  const birthdayIssue = getBirthdayIssue(form.birthday);
  if (birthdayIssue) issues.push(birthdayIssue);

  if (!form.gender.trim())            issues.push("Gender is required.");
  if (!form.civilStatus.trim())       issues.push("Civil status is required.");
  if (!form.hasDisability.trim())     issues.push("Please indicate if you have a disability.");
  if (!form.employmentStatus.trim())  issues.push("Employment status is required.");
  if (!form.ofwStatus.trim())         issues.push("OFW status is required.");
  if (!form.fourPsBeneficiary.trim()) issues.push("Please indicate if you are a 4Ps beneficiary.");

  checkOption(form.gender,            SRA_GENDER_OPTIONS,     "gender");
  checkOption(form.civilStatus,       SRA_CIVIL_OPTIONS,      "civil status");
  checkOption(form.hasDisability,     SRA_DISABILITY_OPTIONS, "disability answer");
  checkOption(form.employmentStatus,  SRA_EMPLOYMENT_OPTIONS, "employment status");
  checkOption(form.ofwStatus,         SRA_OFW_OPTIONS,        "OFW answer");
  checkOption(form.fourPsBeneficiary, SRA_FOURPS_OPTIONS,     "4Ps answer");

  checkLength(form.disabilityDetails, SRA_LIMITS.disabilityDetails, "Disability details");

  if (!form.educationalAttainment.trim()) issues.push("Educational attainment is required.");
  if (!form.school.trim())                issues.push("School name is required.");
  if (!form.degree.trim())                issues.push("Degree/Course is required.");
  checkOption(
    form.educationalAttainment,
    SRA_EDUCATION_LEVELS.map(l => l.label),
    "educational attainment"
  );
  checkLength(form.school, SRA_LIMITS.school, "School name");
  checkLength(form.degree, SRA_LIMITS.degree, "Degree/Course");

  if (!form.preferredOccupation.trim())   issues.push("Preferred occupation is required.");
  if (!form.preferredWorkLocation.trim()) issues.push("Preferred work location is required.");
  checkLength(form.preferredOccupation,   SRA_LIMITS.occupation, "Preferred occupation");
  checkLength(form.preferredWorkLocation, SRA_LIMITS.location,   "Preferred work location");

  if (form.languages.length === 0) {
    issues.push("Please select at least one language you're proficient in.");
  } else if (form.languages.some(l => !SRA_LANGUAGE_OPTIONS.includes(l))) {
    issues.push("Please choose languages from the list.");
  }
  if (form.languages.includes("Others") && !form.otherLanguage.trim()) {
    issues.push("Please specify your other language(s).");
  }
  checkLength(form.otherLanguage, SRA_LIMITS.otherLanguage, "Other language");

  if (!form.consentGiven) {
    issues.push("You must agree to the data privacy consent before submitting.");
  }

  return issues;
}

// ── localStorage helpers ──────────────────────────────────────────────────────
// Only NEW applicants use these. A returning applicant's registration is
// recorded on the server (by email), so nothing about it is saved in the
// browser: reloading the page simply asks them to verify again.

const LS_FORM      = "peso_sra_draft";
const LS_SUBMITTED = "peso_sra_submitted";

const EMPTY_FORM: SraFormState = {
  sraId:                 "",
  sraName:               "",
  sraDate:               "",
  sraTime:               "",
  sraVenue:              "",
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

// PII fields stripped before writing the draft to localStorage, same
// pattern as Jobs.tsx / JobFairSchedules.tsx / LraSchedules.tsx. They reset on
// refresh; everything else autosaves.
const SENSITIVE_FIELDS: (keyof SraFormState)[] = ["email", "contact", "address"];

/**
 * Reads the saved draft. Every field is type-checked, so a draft that was
 * edited by hand or corrupted (a number where text belongs, a text where a
 * list belongs) falls back to the empty value instead of breaking the page.
 */
function loadForm(): SraFormState {
  try {
    const raw = localStorage.getItem(LS_FORM);
    if (!raw) return EMPTY_FORM;

    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return EMPTY_FORM;
    const saved = parsed as Record<string, unknown>;

    const merged: Record<string, unknown> = { ...EMPTY_FORM };
    for (const key of Object.keys(EMPTY_FORM) as (keyof SraFormState)[]) {
      const value = saved[key];
      if (key === "languages") {
        if (Array.isArray(value)) {
          merged[key] = value.filter((v): v is string => typeof v === "string");
        }
      } else if (typeof value === typeof EMPTY_FORM[key]) {
        merged[key] = value;
      }
    }

    // Drafts must not carry ticked languages that are no longer offered.
    merged.languages = (merged.languages as string[]).filter(l => SRA_LANGUAGE_OPTIONS.includes(l));

    return merged as unknown as SraFormState;
  } catch { return EMPTY_FORM; }
}

function saveForm(form: SraFormState): void {
  try {
    const safeToStore: Partial<SraFormState> = { ...form };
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

export default function SraSchedules() {
  const navigate = useNavigate();

  const [form, setForm]                   = useState<SraFormState>(() => loadForm());
  const [attempted, setAttempted]         = useState(false);
  const [submitting, setSubmitting]       = useState(false);
  const [submitError, setSubmitError]     = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(() => loadSubmitted());
  const [isMobile, setIsMobile]           = useState(false);
  const formTopRef                        = useRef<HTMLDivElement>(null);

  // SRA events come from the admin-managed SRAEvents sheet (via Apps Script).
  const [events, setEvents]             = useState<SraEvent[]>([]);
  const [eventsStatus, setEventsStatus] = useState<SraEventsStatus>("loading");

  // Email verification state, intentionally NOT persisted to localStorage.
  // A page reload always requires re-verification, on purpose.
  const [emailVerified, setEmailVerified]         = useState(false);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);

  // Set when the verified email already has a registration. While not null,
  // the design shows the "Welcome back" view instead of the form. Not persisted.
  const [returningApplicant, setReturningApplicant] = useState<SraReturningApplicant | null>(null);

  const loadEvents = useCallback(async () => {
    setEventsStatus("loading");
    const result = await fetchSraEvents();
    if (result.success) {
      setEvents(result.events);
      setEventsStatus("ready");
    } else {
      setEventsStatus("error");
    }
  }, []);

  useEffect(() => {
    void loadEvents();
  }, [loadEvents]);

  // Keep a saved draft honest: if the event it points at was removed/deactivated
  // by the admin (or an old hardcoded ID is still in localStorage), clear the
  // selection; otherwise refresh its date/time/venue from the latest data.
  useEffect(() => {
    if (eventsStatus !== "ready" || !form.sraId || submitSuccess) return;
    const match = events.find(e => e.id === form.sraId);
    setForm(prev => {
      if (!match) {
        return {
          ...prev,
          sraId: "", sraName: "", sraDate: "", sraTime: "", sraVenue: "",
        };
      }

      if (
        prev.sraName  === match.name &&
        prev.sraDate  === match.date &&
        prev.sraTime  === match.time &&
        prev.sraVenue === match.venue
      ) {
        return prev;
      }
      return {
        ...prev,
        sraName:  match.name,
        sraDate:  match.date,
        sraTime:  match.time,
        sraVenue: match.venue,
      };
    });
  }, [events, eventsStatus, form.sraId, submitSuccess]);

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
    // Only when it switches between null and a value, not on every summary refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!returningApplicant]);

  const issues = attempted
    ? getSraIssues(form, emailVerified)
    : [];

  const updateForm = (patch: Partial<SraFormState>) => {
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

  const handleSelectSra = (event: SraEvent) => {
    // Registration for an event can close while the page is open: don't let a
    // stale card start a registration the server would reject anyway.
    if (isDeadlinePassed(event.deadline)) return;

    setForm(prev => ({
      ...prev,
      sraId:    event.id,
      sraName:  event.name,
      sraDate:  event.date,
      sraTime:  event.time,
      sraVenue: event.venue,
    }));
    setAttempted(false);
    setSubmitError(null);
    setTimeout(() => {
      formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 50);
  };

  const handleBackToEvents = () => {
    setForm(prev => ({
      ...prev,
      sraId:    "",
      sraName:  "",
      sraDate:  "",
      sraTime:  "",
      sraVenue: "",
      // A returning applicant consents again for each event they register for.
      ...(returningApplicant ? { consentGiven: false } : {}),
    }));
    setAttempted(false);
    setSubmitError(null);
    void loadEvents(); // pick up anything the admin changed meanwhile
  };

  // Called by the inline email-verification widget once the OTP is confirmed.
  // When the server says this email already has a registration, it also sends
  // a summary: that switches the page to the "Welcome back" view, and consent
  // starts unticked so it is given again for the new registration.
  const handleEmailVerified = (
    email: string,
    token: string,
    returning: SraReturningApplicant | null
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

    // Second guard on top of the UI blocking submit until verified: submit
    // can't proceed without a verified token no matter how it's triggered.
    if (!emailVerified || !verificationToken) {
      setSubmitError("Please verify your email before submitting.");
      return;
    }

    if (!form.sraId) {
      setSubmitError("Please choose a recruitment activity first.");
      return;
    }

    const validationIssues = getSraIssues(form, emailVerified);
    if (validationIssues.length > 0) return;

    setSubmitting(true);

    const result = await submitSra(form, verificationToken);
    setSubmitting(false);

    if (result.success) {
      saveSubmitted();
      setSubmitSuccess(true);
    } else {
      setSubmitError(result.error || "Something went wrong. Please try again.");
    }
  };

  // Returning applicant registers for the selected event. Only the event ID is
  // sent; the server copies everything else from the latest row. The success
  // page is NOT remembered in localStorage (saveSubmitted is for new applicants).
  const handleSubmitReturning = async () => {
    setSubmitError(null);

    if (!returningApplicant || !emailVerified || !verificationToken) {
      setSubmitError("Your email verification has expired. Please verify your email again.");
      return;
    }

    if (!form.sraId) {
      setSubmitError("Please choose a recruitment activity first.");
      return;
    }

    if (returningApplicant.registeredEventIds.includes(form.sraId)) {
      setSubmitError("You're already registered for this recruitment activity.");
      return;
    }

    const event = events.find(ev => ev.id === form.sraId);
    if (event && isDeadlinePassed(event.deadline)) {
      setSubmitError("Registration for this recruitment activity has closed.");
      return;
    }

    if (!form.consentGiven) {
      setSubmitError("You must agree to the data privacy consent before registering.");
      return;
    }

    setSubmitting(true);
    const result = await registerReturningRequest(form.email, verificationToken, form.sraId);
    setSubmitting(false);

    if (result.success) {
      if (result.returningApplicant) setReturningApplicant(result.returningApplicant);
      setSubmitSuccess(true);
    } else {
      setSubmitError(result.error || "Something went wrong. Please try again.");
      void loadEvents();
    }
  };

  // Returning applicant updates the contact number and/or address.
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
    // A returning applicant stays verified: only the event choice and the
    // success screen are reset, so they can pick another event right away.
    if (returningApplicant && emailVerified && verificationToken) {
      setForm(prev => ({
        ...prev,
        sraId:        "",
        sraName:      "",
        sraDate:      "",
        sraTime:      "",
        sraVenue:     "",
        consentGiven: false,
      }));
      setAttempted(false);
      setSubmitError(null);
      setSubmitSuccess(false);
      void loadEvents();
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
    <SraSchedulesDesign
      form={form}
      events={events}
      eventsStatus={eventsStatus}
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
      onSelectSra={handleSelectSra}
      onBackToEvents={handleBackToEvents}
      onReloadEvents={() => { void loadEvents(); }}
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