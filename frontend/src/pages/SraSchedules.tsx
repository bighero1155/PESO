/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import isEmail from "validator/lib/isEmail";
import disposableDomains from "disposable-email-domains";
import SraSchedulesDesign from "./SraSchedulesDesign";

export interface SraPosition {
  company: string;
  position: string;
  minEducation: string;
  requiredSkills: string[];
  description: string;
}

export interface SraEvent {
  id: string;
  name: string;
  image: string | null;
  date: string;
  time: string;
  venue: string;
  deadline: string | null;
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

export interface SraRegistration {
  eventName: string;
  date: string;
  time: string;
  venue: string;
}

export interface SraReturningApplicant {
  name: string;
  contactMasked: string;
  address: string;
  education: string;
  preferredOccupation: string;
  registrations: SraRegistration[];
  registeredEventIds: string[];
}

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

export const SRA_GENDER_OPTIONS     = ["Male", "Female"];
export const SRA_CIVIL_OPTIONS      = ["Single", "Married", "Widowed", "Separated", "Divorced"];
export const SRA_DISABILITY_OPTIONS = ["None", "Yes"];
export const SRA_EMPLOYMENT_OPTIONS = ["Employed", "Unemployed"];
export const SRA_OFW_OPTIONS        = ["Yes", "No"];
export const SRA_FOURPS_OPTIONS     = ["Yes", "No"];
export const SRA_LANGUAGE_OPTIONS   = ["Filipino", "English", "Hiligaynon/Ilonggo", "Cebuano", "Others"];

export const SRA_EMPLOYED_TYPE_OPTIONS = [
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

export const SRA_EMPLOYED_NEEDS_DETAIL = ["Self-employed", "Other"];

export const SRA_UNEMPLOYED_ABROAD = "Terminated/Laid off (abroad)";

export const SRA_UNEMPLOYED_REASON_OPTIONS = [
  "New entrant/Fresh graduate",
  "Finished contract",
  "Resigned",
  "Retired",
  "Terminated/Laid off due to calamity",
  "Terminated/Laid off (local)",
  SRA_UNEMPLOYED_ABROAD,
  "Others",
];

export const SRA_UNEMPLOYED_NEEDS_DETAIL = [SRA_UNEMPLOYED_ABROAD, "Others"];

export const SRA_MAX_FREE_TEXT_WORDS = 150;
export const SRA_MAX_FREE_TEXT_CHARS = 1000;
export const SRA_MIN_MONTHS_LOOKING  = 0;
export const SRA_MAX_MONTHS_LOOKING  = 250;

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

/** Counts the words in a typed box, treating any run of spaces as one (same rule as the server). */
export function sraCountWords(value: string): number {
  const t = String(value ?? "").replace(/\s+/g, " ").trim();
  return t ? t.split(" ").length : 0;
}

/** Returns an error message for a typed "please specify" box (empty, too many words, too many characters, or unsafe characters), or null when it is fine. */
function freeTextProblem(label: string, value: string, required: boolean): string | null {
  const v = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!v) return required ? `${label} is required.` : null;
  if (sraCountWords(v) > SRA_MAX_FREE_TEXT_WORDS) {
    return `${label} is too long (maximum ${SRA_MAX_FREE_TEXT_WORDS} words).`;
  }
  if (v.length > SRA_MAX_FREE_TEXT_CHARS) {
    return `${label} is too long (maximum ${SRA_MAX_FREE_TEXT_CHARS} characters).`;
  }
  if (/[<>]/.test(v)) return `${label} contains characters that are not allowed.`;
  return null;
}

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

/** Returns a message when the birthday is not acceptable (empty, not a real date, in the future, or an age outside 15 to 100), or null when it is fine. */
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

/** True when a contact number only uses digits and + ( ) - with spaces, and has 7 to 15 digits. */
export function isValidContact(value: string): boolean {
  const s = value.trim();
  const digits = s.replace(/\D/g, "");
  return /^[+0-9][0-9 ()+-]*$/.test(s) && digits.length >= 7 && digits.length <= 15;
}

/** Converts a "YYYY-MM-DD" deadline into the millisecond time its last day ends (Philippine time), or null when there is no deadline. */
function deadlineEndMs(deadline: string | null): number | null {
  if (!deadline) return null;
  const ms = new Date(deadline + "T23:59:59+08:00").getTime();
  return Number.isNaN(ms) ? null : ms;
}

/** True once the end of the deadline day has passed; an event with no deadline never closes. */
export function isDeadlinePassed(deadline: string | null): boolean {
  const end = deadlineEndMs(deadline);
  return end !== null && Date.now() > end;
}

/** Formats a "YYYY-MM-DD" deadline as a readable date such as "October 30, 2026". */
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

/** Returns the days, hours, minutes and seconds left until a deadline; call it again on every timer tick. */
export function getTimeRemaining(deadline: string): TimeRemaining {
  const end     = deadlineEndMs(deadline) ?? 0;
  const totalMs = Math.max(0, end - Date.now());

  const days    = Math.floor(totalMs / (1000 * 60 * 60 * 24));
  const hours   = Math.floor((totalMs / (1000 * 60 * 60)) % 24);
  const minutes = Math.floor((totalMs / (1000 * 60)) % 60);
  const seconds = Math.floor((totalMs / 1000) % 60);

  return { totalMs, days, hours, minutes, seconds, expired: totalMs <= 0 };
}

export interface PositionGroup {
  company: string;
  positions: SraPosition[];
}

/** Groups an event's positions by company (ignoring letter case) while keeping the admin's order. */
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

/** Builds the lowercase "company||position" key that identifies one position within an event. */
export function positionKey(p: Pick<SraPosition, "company" | "position">): string {
  return p.company.trim().toLowerCase() + "||" + p.position.trim().toLowerCase();
}

export const SRA_SUBMIT_URL =
  "https://script.google.com/macros/s/AKfycbzlCH-FoeIh7OBzFtYiwfOKPTk61-1yT6kepAFIblUKHiF4EFbLWdZihv4towLX76K_uA/exec";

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

/** Safely turns the server's raw positions list into clean SraPosition objects; anything malformed becomes an empty list. */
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

/** Loads the open recruitment activities (SRA events) from the Apps Script backend. */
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

/** Turns the server's returning-applicant summary into a safe object, or null when the email is new. */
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

/** Builds the request body for a new registration, sending only the employment answers that belong to the chosen status. */
export function buildSraPayload(form: SraFormState, verificationToken: string) {
  const isEmployed   = form.employmentStatus === "Employed";
  const isUnemployed = form.employmentStatus === "Unemployed";

  const employedNeedsDetail   = isEmployed && SRA_EMPLOYED_NEEDS_DETAIL.includes(form.employmentType);
  const unemployedNeedsDetail = isUnemployed && SRA_UNEMPLOYED_NEEDS_DETAIL.includes(form.unemployedReason);

  return {
    formType:               "sra",
    verificationToken:      verificationToken,
    sraId:                  form.sraId,
    sraName:                form.sraName,
    sraDate:                form.sraDate,
    sraTime:                form.sraTime,
    sraVenue:               form.sraVenue,
    firstName:              form.firstName.trim(),
    middleName:             form.middleName.trim(),
    lastName:               form.lastName.trim(),
    email:                  form.email.trim(),
    contact:                form.contact.trim(),
    address:                form.address.trim(),
    birthday:               form.birthday.trim(),
    gender:                 form.gender,
    civilStatus:            form.civilStatus,
    hasDisability:          form.hasDisability,
    disabilityDetails:      form.hasDisability === "Yes" ? form.disabilityDetails.trim() : "",
    employmentStatus:       form.employmentStatus,
    employmentType:         isEmployed ? form.employmentType : "",
    employmentTypeDetail:   employedNeedsDetail ? form.employmentTypeDetail.trim() : "",
    monthsLookingForWork:   isUnemployed ? form.monthsLookingForWork.trim() : "",
    unemployedReason:       isUnemployed ? form.unemployedReason : "",
    unemployedReasonDetail: unemployedNeedsDetail ? form.unemployedReasonDetail.trim() : "",
    ofwStatus:              form.ofwStatus,
    fourPsBeneficiary:      form.fourPsBeneficiary,
    educationalAttainment:  form.educationalAttainment,
    school:                 form.school.trim(),
    degree:                 form.degree.trim(),
    preferredOccupation:    form.preferredOccupation.trim(),
    preferredWorkLocation:  form.preferredWorkLocation.trim(),
    languages:              form.languages,
    otherLanguage:          form.languages.includes("Others") ? form.otherLanguage.trim() : "",
  };
}

/** Sends a new applicant's registration to the server and returns success or an error message. */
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

export interface ReturningResult {
  success: boolean;
  error?: string;
  returningApplicant?: SraReturningApplicant | null;
}

/** Sends a returning-applicant request and returns the result with the refreshed applicant summary. */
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

/** Registers a verified, existing applicant for one more event; only the event ID is sent. */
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

/** Updates only the contact number and/or address of a verified, existing applicant. */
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

const DISPOSABLE_DOMAIN_SET = new Set(disposableDomains);

/** True if the email's domain belongs to a known throwaway email provider. */
export function isDisposableEmail(value: string): boolean {
  const domain = value.trim().split("@")[1]?.toLowerCase();
  return !!domain && DISPOSABLE_DOMAIN_SET.has(domain);
}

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

/** Counts how many single-letter edits separate two strings (used to spot email domain typos). */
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

/** Returns the corrected email when the domain looks like a typo of a popular one (e.g. gmial.com), otherwise null. */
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
 * Checks the employed / unemployed sub-questions. The messages start with fixed
 * text because SraSchedulesDesign finds each one by prefix to show it under the
 * right field, so don't reword the beginnings.
 */
function getEmploymentIssues(form: SraFormState): string[] {
  const issues: string[] = [];

  if (form.employmentStatus === "Employed") {
    if (!form.employmentType) {
      issues.push("Please select your type of employment.");
    } else if (!SRA_EMPLOYED_TYPE_OPTIONS.includes(form.employmentType)) {
      issues.push("Please select your type of employment from the list.");
    } else if (SRA_EMPLOYED_NEEDS_DETAIL.includes(form.employmentType)) {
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
      if (n < SRA_MIN_MONTHS_LOOKING || n > SRA_MAX_MONTHS_LOOKING) {
        issues.push(`Months looking for work must be between ${SRA_MIN_MONTHS_LOOKING} and ${SRA_MAX_MONTHS_LOOKING}.`);
      }
    }

    if (!form.unemployedReason) {
      issues.push("Please select your reason for unemployment.");
    } else if (!SRA_UNEMPLOYED_REASON_OPTIONS.includes(form.unemployedReason)) {
      issues.push("Please select your reason for unemployment from the list.");
    } else if (SRA_UNEMPLOYED_NEEDS_DETAIL.includes(form.unemployedReason)) {
      const label = form.unemployedReason === SRA_UNEMPLOYED_ABROAD ? "Country" : "Reason details";
      const p = freeTextProblem(label, form.unemployedReasonDetail, true);
      if (p) issues.push(p);
    }
  }

  return issues;
}

/**
 * Lists every problem with a new applicant's form. The exact message texts are
 * matched by SraSchedulesDesign (hasIssue), so don't reword them. Not used for
 * returning applicants, whose details are already saved.
 */
export function getSraIssues(
  form: SraFormState,
  emailVerified: boolean
): string[] {
  const issues: string[] = [];

  /** Adds a "too long" message when a trimmed value is over its limit. */
  const checkLength = (value: string, max: number, label: string) => {
    if (value.trim().length > max) issues.push(`${label} is too long (${max} characters max).`);
  };

  /** Adds a message when a value is not one of the allowed options (empty values are left to the "required" checks). */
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

  issues.push(...getEmploymentIssues(form));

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

const LS_FORM      = "peso_sra_draft";
const LS_SUBMITTED = "peso_sra_submitted";

const EMPTY_FORM: SraFormState = {
  sraId:                  "",
  sraName:                "",
  sraDate:                "",
  sraTime:                "",
  sraVenue:               "",
  firstName:              "",
  middleName:             "",
  lastName:               "",
  email:                  "",
  contact:                "",
  address:                "",
  birthday:               "",
  gender:                 "",
  civilStatus:            "",
  hasDisability:          "",
  disabilityDetails:      "",
  employmentStatus:       "",
  employmentType:         "",
  employmentTypeDetail:   "",
  monthsLookingForWork:   "",
  unemployedReason:       "",
  unemployedReasonDetail: "",
  ofwStatus:              "",
  fourPsBeneficiary:      "",
  educationalAttainment:  "",
  school:                 "",
  degree:                 "",
  preferredOccupation:    "",
  preferredWorkLocation:  "",
  languages:              [],
  otherLanguage:          "",
  consentGiven:           false,
};

const SENSITIVE_FIELDS: (keyof SraFormState)[] = ["email", "contact", "address"];

/** Reads the saved draft, type-checking every field so a corrupted draft falls back to empty values; older drafts without the employment fields get blanks. */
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

    merged.languages = (merged.languages as string[]).filter(l => SRA_LANGUAGE_OPTIONS.includes(l));

    return merged as unknown as SraFormState;
  } catch { return EMPTY_FORM; }
}

/** Saves the form draft in the browser, leaving out email, contact and address. */
function saveForm(form: SraFormState): void {
  try {
    const safeToStore: Partial<SraFormState> = { ...form };
    for (const field of SENSITIVE_FIELDS) delete safeToStore[field];
    localStorage.setItem(LS_FORM, JSON.stringify(safeToStore));
  } catch { /* silent */ }
}

/** True when this browser already completed a registration as a new applicant. */
function loadSubmitted(): boolean {
  try { return localStorage.getItem(LS_SUBMITTED) === "true"; }
  catch { return false; }
}

/** Remembers in the browser that a new registration was completed. */
function saveSubmitted(): void {
  try { localStorage.setItem(LS_SUBMITTED, "true"); } catch { /* silent */ }
}

/** Removes the saved draft and the "submitted" flag from the browser. */
function clearDraft(): void {
  try {
    localStorage.removeItem(LS_FORM);
    localStorage.removeItem(LS_SUBMITTED);
  } catch { /* silent */ }
}

/** Root SRA page: holds all state and handlers and passes them to SraSchedulesDesign. */
export default function SraSchedules() {
  const navigate = useNavigate();

  const [form, setForm]                   = useState<SraFormState>(() => loadForm());
  const [attempted, setAttempted]         = useState(false);
  const [submitting, setSubmitting]       = useState(false);
  const [submitError, setSubmitError]     = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(() => loadSubmitted());
  const [isMobile, setIsMobile]           = useState(false);
  const formTopRef                        = useRef<HTMLDivElement>(null);

  const [events, setEvents]             = useState<SraEvent[]>([]);
  const [eventsStatus, setEventsStatus] = useState<SraEventsStatus>("loading");

  const [emailVerified, setEmailVerified]         = useState(false);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);

  const [returningApplicant, setReturningApplicant] = useState<SraReturningApplicant | null>(null);

  /** Reloads the list of recruitment activities and updates the loading status. */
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

  useEffect(() => {
    if (returningApplicant) {
      formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!returningApplicant]);

  const issues = attempted
    ? getSraIssues(form, emailVerified)
    : [];

  /** Merges changed fields into the form and clears any old submit error. */
  const updateForm = (patch: Partial<SraFormState>) => {
    setForm(prev => ({ ...prev, ...patch }));
    setSubmitError(null);
  };

  /** Adds or removes one language from the selected languages. */
  const toggleLanguage = (lang: string) => {
    setForm(prev => ({
      ...prev,
      languages: prev.languages.includes(lang)
        ? prev.languages.filter(l => l !== lang)
        : [...prev.languages, lang],
    }));
    setSubmitError(null);
  };

  /** Picks an event for registration (unless its deadline has passed) and scrolls to the form. */
  const handleSelectSra = (event: SraEvent) => {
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

  /** Goes back to the event list, clears the chosen event, and refreshes the list. */
  const handleBackToEvents = () => {
    setForm(prev => ({
      ...prev,
      sraId:    "",
      sraName:  "",
      sraDate:  "",
      sraTime:  "",
      sraVenue: "",
      ...(returningApplicant ? { consentGiven: false } : {}),
    }));
    setAttempted(false);
    setSubmitError(null);
    void loadEvents();
  };

  /** Runs after the email code is confirmed; a returning applicant switches the page to the "Welcome back" view. */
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

  /** Cancels the completed email verification so a different email can be used. */
  const handleChangeEmail = () => {
    setEmailVerified(false);
    setVerificationToken(null);
    setReturningApplicant(null);
    setSubmitError(null);
    setForm(prev => ({ ...prev, email: "", consentGiven: false }));
  };

  /** Validates and submits a new applicant's registration. */
  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAttempted(true);
    setSubmitError(null);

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

  /** Registers a returning applicant for the selected event after checking duplicates, deadline and consent. */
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

  /** Saves a returning applicant's new contact number and/or address. */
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

  /** Starts another registration: a returning applicant stays verified and only picks a new event, a new applicant starts from a blank form. */
  const handleRegisterAnother = () => {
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