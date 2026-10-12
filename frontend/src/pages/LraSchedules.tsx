/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import isEmail from "validator/lib/isEmail";
import disposableDomains from "disposable-email-domains";
import LraSchedulesDesign from "./LraSchedulesDesign";

// ── Types ─────────────────────────────────────────────────────────────────────

/**
 * One position offered at an LRA event. Entered by the admin in the Master
 * Dashboard and shown on the public page so applicants know which employers
 * and vacancies to expect.
 *
 * NOTE: the admin also stores a PRIVATE employer email per position. The server
 * never sends it to this page, so it is intentionally not part of this type.
 */
export interface LraPosition {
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
 * An LRA event as returned by LraSchedules.gs ("getLraEvents"). Events are
 * managed by the admin in the Master Dashboard — nothing is hardcoded here.
 */
export interface LraEvent {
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
  positions: LraPosition[];
}

export type LraEventsStatus = "loading" | "ready" | "error";

export interface LraFormState {
  lraId: string;
  lraName: string;
  lraDate: string;
  lraTime: string;
  lraVenue: string;
  /**
   * Positions the applicant is interested in, as keys from positionKey().
   * Only the employers of these positions receive the applicant's details.
   */
  selectedPositions: string[];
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

// ── Data ──────────────────────────────────────────────────────────────────────

export const LRA_EDUCATION_LEVELS = [
  { rank: 1, label: "Elementary Graduate" },
  { rank: 2, label: "High School Graduate" },
  { rank: 3, label: "Senior High School" },
  { rank: 4, label: "College Undergraduate" },
  { rank: 5, label: "College Graduate" },
  { rank: 6, label: "Post-Graduate" },
  { rank: 7, label: "Vocational (TESDA) Graduate" },
  { rank: 8, label: "ALS Graduate" },
];

export const LRA_DEGREE_OPTIONS = [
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

export const LRA_GENDER_OPTIONS     = ["Male", "Female"];
export const LRA_CIVIL_OPTIONS      = ["Single", "Married", "Widowed", "Separated", "Divorced"];
export const LRA_DISABILITY_OPTIONS = ["None", "Yes"];
export const LRA_EMPLOYMENT_OPTIONS = ["Employed", "Unemployed"];
export const LRA_OFW_OPTIONS        = ["Yes", "No"];
export const LRA_FOURPS_OPTIONS     = ["Yes", "No"];
export const LRA_LANGUAGE_OPTIONS   = ["Filipino", "English", "Hiligaynon/Ilonggo", "Cebuano", "Others"];

// ── Registration deadline (per event) ─────────────────────────────────────────
// Each LRA event carries its own deadline, set by the admin in the Master
// Dashboard. Registration closes at 23:59:59 (Philippine time) on that date.
// The server (LraSchedules.gs) re-checks this on submit, so these helpers only
// drive what the page SHOWS — they can't be used to bypass the deadline.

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
  positions: LraPosition[];
}

/** Groups an event's positions by company (case-insensitive), keeping the admin's order. */
export function groupPositionsByCompany(positions: LraPosition[]): PositionGroup[] {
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
 * Stable identifier for a position within one LRA event: "company||position",
 * lowercased and trimmed. This is the SAME key the Master Dashboard uses to
 * reject duplicate positions, so it is unique per event. The server
 * (LraSchedules.gs) matches the submitted keys against the event's positions in
 * the sheet to decide which employers get emailed.
 */
export function positionKey(p: Pick<LraPosition, "company" | "position">): string {
  return p.company.trim().toLowerCase() + "||" + p.position.trim().toLowerCase();
}

// ── Apps Script endpoint ──────────────────────────────────────────────────────
// This one URL handles the event list ("getLraEvents"), the OTP send/verify
// actions, AND the final registration submission — see LraSchedules.gs.
// It's also passed to the inline email verification widget as `otpUrl`.

export const LRA_SUBMIT_URL =
  "https://script.google.com/macros/s/AKfycbzs-mNuyC5E5R1DGVfNgAnfs9jVFvjmZnBFrt_3-IxbWW3fjoqVTjdX1QBitbYIIxpFrQ/exec";

// ── Fetch LRA events ──────────────────────────────────────────────────────────
// Public, read-only. The server returns only ACTIVE events and nothing private
// (employer emails are never included).

interface RawLraPosition {
  company?: unknown;
  position?: unknown;
  minEducation?: unknown;
  requiredSkills?: unknown;
  description?: unknown;
}

interface RawLraEvent {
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
function parsePositions(raw: unknown): LraPosition[] {
  if (!Array.isArray(raw)) return [];

  const result: LraPosition[] = [];
  for (const item of raw as RawLraPosition[]) {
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

export async function fetchLraEvents(): Promise<{
  success: boolean;
  events: LraEvent[];
  error?: string;
}> {
  try {
    const res = await fetch(LRA_SUBMIT_URL, {
      method:  "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body:    JSON.stringify({ action: "getLraEvents" }),
    });
    const data = await res.json();

    if (!data.success || !Array.isArray(data.events)) {
      return { success: false, events: [], error: data.error || "Could not load recruitment activities." };
    }

    const events: LraEvent[] = (data.events as RawLraEvent[]).map(e => ({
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

// ── Payload builder ───────────────────────────────────────────────────────────
// verificationToken is the signed HMAC token issued by LraSchedules.gs after
// a successful OTP check. doPost rejects the submission outright if this
// doesn't verify, so it's required here.
//
// The server looks the event up by lraId and uses ITS OWN name/date/time/venue,
// so the lra* text fields below are informational only.
//
// selectedPositions holds positionKey() values. The server matches them against
// the event's positions and emails ONLY those employers.

export function buildLraPayload(form: LraFormState, verificationToken: string) {
  return {
    formType:              "lra",
    verificationToken:     verificationToken,
    lraId:                 form.lraId,
    lraName:               form.lraName,
    lraDate:               form.lraDate,
    lraTime:               form.lraTime,
    lraVenue:              form.lraVenue,
    selectedPositions:     form.selectedPositions,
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
    disabilityDetails:     form.disabilityDetails.trim(),
    employmentStatus:      form.employmentStatus,
    ofwStatus:             form.ofwStatus,
    fourPsBeneficiary:     form.fourPsBeneficiary,
    educationalAttainment: form.educationalAttainment,
    school:                form.school.trim(),
    degree:                form.degree.trim(),
    preferredOccupation:   form.preferredOccupation.trim(),
    preferredWorkLocation: form.preferredWorkLocation.trim(),
    languages:             form.languages,
    otherLanguage:         form.otherLanguage.trim(),
  };
}

// ── Submission ────────────────────────────────────────────────────────────────
// No longer uses mode: "no-cors" — a rejected/invalid verification token (or a
// closed event) needs to come back as a real, readable error message instead of
// silently failing as if it succeeded.

export async function submitLra(
  form: LraFormState,
  verificationToken: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(LRA_SUBMIT_URL, {
      method:  "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body:    JSON.stringify(buildLraPayload(form, verificationToken)),
    });
    const data = await res.json();

    if (data.success) return { success: true };
    return { success: false, error: data.error || "Something went wrong. Please try again." };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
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
 * gmail.con) — 1-2 edits away from a known provider, but not an exact match.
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

/** Exact message used when no position is ticked (the design matches on this text). */
export const LRA_POSITION_ISSUE =
  "Please select at least one position you're interested in.";

// ── Field checks (mirror the rules in LraSchedules.gs) ────────────────────────
// The server re-checks everything; these only give friendlier messages first.

const LRA_MAX_EMAIL_LEN  = 200;
const LRA_MIN_AGE        = 15;
const LRA_MAX_AGE        = 100;
const LRA_NAME_BAD_CHARS = /[<>{}[\]\\|^~`$%*=;"@]/;

/** A name needs at least one letter, no markup/formula characters, and at most 60 characters. */
function isValidPersonName(v: string): boolean {
  const t = v.trim();
  return t.length <= 60 && /\p{L}/u.test(t) && !LRA_NAME_BAD_CHARS.test(t);
}

/** Digits, spaces, + ( ) - only, with 7 to 15 digits. */
function isValidContactNumber(v: string): boolean {
  if (!/^[0-9 ()+-]+$/.test(v) || v.length > 30) return false;
  const digits = v.replace(/\D/g, "").length;
  return digits >= 7 && digits <= 15;
}

/** Returns a message if the birthday is not a real date, is in the future, or gives an age outside 15–100. */
function getBirthdayIssue(birthday: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday);
  if (!m) return "Birthday is not a valid date.";
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return "Birthday is not a valid date.";
  }
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" }); // YYYY-MM-DD
  if (birthday > today) return "Birthday can't be in the future.";
  const ty = Number(today.slice(0, 4));
  const tail = today.slice(4);
  if (birthday > `${ty - LRA_MIN_AGE}${tail}`) return `Applicants must be at least ${LRA_MIN_AGE} years old.`;
  if (birthday < `${ty - LRA_MAX_AGE}${tail}`) return "Birthday is not a valid date.";
  return null;
}

/**
 * `emailVerified` is required (not optional) so every call site is forced to
 * think about whether verification has happened yet — see
 * LraSchedulesDesign.tsx's inline widget, which is the thing that actually
 * sets it to true.
 *
 * `eventHasPositions` is true when the selected event lists positions. In that
 * case at least one must be ticked (that's how we know which employers may
 * receive the applicant's details). An event with no positions needs no selection.
 */
export function getLraIssues(
  form: LraFormState,
  emailVerified: boolean,
  eventHasPositions: boolean = false
): string[] {
  const issues: string[] = [];

  if (!emailVerified) {
    issues.push("Please verify your email before continuing.");
  }

  if (eventHasPositions && form.selectedPositions.length === 0) {
    issues.push(LRA_POSITION_ISSUE);
  }

  if (!form.firstName.trim())  issues.push("First name is required.");
  else if (!isValidPersonName(form.firstName)) issues.push("First name is not valid.");
  if (!form.middleName.trim()) issues.push("Middle name is required.");
  else if (!isValidPersonName(form.middleName)) issues.push("Middle name is not valid.");
  if (!form.lastName.trim())   issues.push("Last name is required.");
  else if (!isValidPersonName(form.lastName)) issues.push("Last name is not valid.");

  if (!form.email.trim()) {
    issues.push("Email address is required.");
  } else if (form.email.trim().length > LRA_MAX_EMAIL_LEN) {
    issues.push("Email address is too long.");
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

  if (!form.contact.trim())           issues.push("Contact number is required.");
  else if (!isValidContactNumber(form.contact.trim())) issues.push("Please enter a valid contact number.");
  if (!form.address.trim())           issues.push("Address is required.");
  else if (form.address.trim().length > 300) issues.push("Address is too long (maximum 300 characters).");
  if (!form.birthday.trim())          issues.push("Birthday is required.");
  else {
    const birthdayIssue = getBirthdayIssue(form.birthday);
    if (birthdayIssue) issues.push(birthdayIssue);
  }
  if (!form.gender.trim())            issues.push("Gender is required.");
  if (!form.civilStatus.trim())       issues.push("Civil status is required.");
  if (!form.hasDisability.trim())     issues.push("Please indicate if you have a disability.");
  if (!form.employmentStatus.trim())  issues.push("Employment status is required.");
  if (!form.ofwStatus.trim())         issues.push("OFW status is required.");
  if (!form.fourPsBeneficiary.trim()) issues.push("Please indicate if you are a 4Ps beneficiary.");

  if (!form.educationalAttainment.trim()) issues.push("Educational attainment is required.");
  if (!form.school.trim())                issues.push("School name is required.");
  else if (form.school.trim().length > 150) issues.push("School name is too long (maximum 150 characters).");
  if (!form.degree.trim())                issues.push("Degree/Course is required.");
  else if (form.degree.trim().length > 150) issues.push("Degree/Course is too long (maximum 150 characters).");

  if (!form.preferredOccupation.trim())   issues.push("Preferred occupation is required.");
  else if (form.preferredOccupation.trim().length > 300) issues.push("Preferred occupation is too long (maximum 300 characters).");
  if (!form.preferredWorkLocation.trim()) issues.push("Preferred work location is required.");
  else if (form.preferredWorkLocation.trim().length > 200) issues.push("Preferred work location is too long (maximum 200 characters).");

  if (form.languages.length === 0) {
    issues.push("Please select at least one language you're proficient in.");
  }
  if (form.languages.includes("Others") && !form.otherLanguage.trim()) {
    issues.push("Please specify your other language(s).");
  }

  if (!form.consentGiven) {
    issues.push("You must agree to the data privacy consent before submitting.");
  }

  return issues;
}

// ── localStorage helpers ──────────────────────────────────────────────────────

const LS_FORM      = "peso_lra_draft";
const LS_SUBMITTED = "peso_lra_submitted";

const EMPTY_FORM: LraFormState = {
  lraId:                 "",
  lraName:               "",
  lraDate:               "",
  lraTime:               "",
  lraVenue:              "",
  selectedPositions:     [],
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
// pattern as Jobs.tsx / JobFairSchedules.tsx. They reset on refresh;
// everything else autosaves.
const SENSITIVE_FIELDS: (keyof LraFormState)[] = ["email", "contact", "address"];

function loadForm(): LraFormState {
  try {
    const raw = localStorage.getItem(LS_FORM);
    if (!raw) return EMPTY_FORM;
    const parsed = JSON.parse(raw) as Partial<LraFormState>;
    const merged = { ...EMPTY_FORM, ...parsed };
    // Drafts saved before position selection existed (or a corrupted value)
    // must still give us a real string array.
    merged.selectedPositions = Array.isArray(merged.selectedPositions)
      ? merged.selectedPositions.filter((k): k is string => typeof k === "string")
      : [];
    return merged;
  } catch { return EMPTY_FORM; }
}

function saveForm(form: LraFormState): void {
  try {
    const safeToStore: Partial<LraFormState> = { ...form };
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

export default function LraSchedules() {
  const navigate = useNavigate();

  const [form, setForm]                   = useState<LraFormState>(() => loadForm());
  const [attempted, setAttempted]         = useState(false);
  const [submitting, setSubmitting]       = useState(false);
  const [submitError, setSubmitError]     = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(() => loadSubmitted());
  const [isMobile, setIsMobile]           = useState(false);
  const formTopRef                        = useRef<HTMLDivElement>(null);

  // LRA events come from the admin-managed LRAEvents sheet (via Apps Script).
  const [events, setEvents]             = useState<LraEvent[]>([]);
  const [eventsStatus, setEventsStatus] = useState<LraEventsStatus>("loading");

  // Email verification state — intentionally NOT persisted to localStorage.
  // A page reload always requires re-verification, on purpose.
  const [emailVerified, setEmailVerified]         = useState(false);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);

  const loadEvents = useCallback(async () => {
    setEventsStatus("loading");
    const result = await fetchLraEvents();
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
  // selection; otherwise refresh its date/time/venue from the latest data and
  // drop any ticked positions the admin has since removed.
  useEffect(() => {
    if (eventsStatus !== "ready" || !form.lraId || submitSuccess) return;
    const match = events.find(e => e.id === form.lraId);
    setForm(prev => {
      if (!match) {
        return {
          ...prev,
          lraId: "", lraName: "", lraDate: "", lraTime: "", lraVenue: "",
          selectedPositions: [],
        };
      }

      const validKeys = new Set(match.positions.map(positionKey));
      const keptPositions = prev.selectedPositions.filter(k => validKeys.has(k));
      const positionsUnchanged = keptPositions.length === prev.selectedPositions.length;

      if (
        prev.lraName  === match.name &&
        prev.lraDate  === match.date &&
        prev.lraTime  === match.time &&
        prev.lraVenue === match.venue &&
        positionsUnchanged
      ) {
        return prev;
      }
      return {
        ...prev,
        lraName:           match.name,
        lraDate:           match.date,
        lraTime:           match.time,
        lraVenue:          match.venue,
        selectedPositions: keptPositions,
      };
    });
  }, [events, eventsStatus, form.lraId, submitSuccess]);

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

  // Whether the chosen event lists positions (then at least one must be ticked).
  const selectedEvent     = events.find(e => e.id === form.lraId);
  const eventHasPositions = !!selectedEvent && selectedEvent.positions.length > 0;

  const issues = attempted
    ? getLraIssues(form, emailVerified, eventHasPositions)
    : [];

  const updateForm = (patch: Partial<LraFormState>) => {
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

  // Ticks / unticks one position. `key` comes from positionKey().
  const togglePosition = (key: string) => {
    setForm(prev => ({
      ...prev,
      selectedPositions: prev.selectedPositions.includes(key)
        ? prev.selectedPositions.filter(k => k !== key)
        : [...prev.selectedPositions, key],
    }));
    setSubmitError(null);
  };

  const handleSelectLra = (event: LraEvent) => {
    // Registration for an event can close while the page is open — don't let a
    // stale card start a registration the server would reject anyway.
    if (isDeadlinePassed(event.deadline)) return;

    setForm(prev => ({
      ...prev,
      lraId:    event.id,
      lraName:  event.name,
      lraDate:  event.date,
      lraTime:  event.time,
      lraVenue: event.venue,
      // Ticked positions belong to ONE event; keep them only if it's the same event.
      selectedPositions: prev.lraId === event.id ? prev.selectedPositions : [],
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
      lraId:             "",
      lraName:           "",
      lraDate:           "",
      lraTime:           "",
      lraVenue:          "",
      selectedPositions: [],
    }));
    setAttempted(false);
    setSubmitError(null);
    void loadEvents(); // pick up anything the admin changed meanwhile
  };

  // Called by the inline email-verification widget once the OTP is
  // confirmed. Fills the form's email field and flips emailVerified — it no
  // longer unmounts/replaces anything, since the widget stays mounted inside
  // the always-visible form now.
  const handleEmailVerified = (email: string, token: string) => {
    setForm(prev => ({ ...prev, email }));
    setVerificationToken(token);
    setEmailVerified(true);
    setSubmitError(null);
  };

  // Lets someone back out of a completed verification to use a different
  // address. Clears the stored token too, since it's bound to the old email.
  const handleChangeEmail = () => {
    setEmailVerified(false);
    setVerificationToken(null);
    setForm(prev => ({ ...prev, email: "" }));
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

    if (!form.lraId) {
      setSubmitError("Please choose a recruitment activity first.");
      return;
    }

    const validationIssues = getLraIssues(form, emailVerified, eventHasPositions);
    if (validationIssues.length > 0) return;

    setSubmitting(true);

    const result = await submitLra(form, verificationToken);
    setSubmitting(false);

    if (result.success) {
      saveSubmitted();
      setSubmitSuccess(true);
    } else {
      setSubmitError(result.error || "Something went wrong. Please try again.");
    }
  };

  const handleRegisterAnother = () => {
    clearDraft();
    setForm(EMPTY_FORM);
    setAttempted(false);
    setSubmitError(null);
    setSubmitSuccess(false);
    setEmailVerified(false);
    setVerificationToken(null);
  };

  return (
    <LraSchedulesDesign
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
      onUpdateForm={updateForm}
      onToggleLanguage={toggleLanguage}
      onTogglePosition={togglePosition}
      onSelectLra={handleSelectLra}
      onBackToEvents={handleBackToEvents}
      onReloadEvents={() => { void loadEvents(); }}
      onEmailVerified={handleEmailVerified}
      onChangeEmail={handleChangeEmail}
      onSubmit={handleSubmit}
      onNavigateHome={() => navigate("/")}
      onRegisterAnother={handleRegisterAnother}
    />
  );
}