/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useRef, useCallback } from "react";
import { useNavigate } from "react-router-dom";
import isEmail from "validator/lib/isEmail";
import disposableDomains from "disposable-email-domains";
import LraSchedulesDesign from "./LraSchedulesDesign";

export interface LraPosition {
  company: string;
  position: string;
  minEducation: string;
  requiredSkills: string[];
  description: string;
}

export interface LraEvent {
  id: string;
  name: string;
  image: string | null;
  date: string;
  time: string;
  venue: string;
  deadline: string | null;
  positions: LraPosition[];
}

export type LraEventsStatus = "loading" | "ready" | "error";

export interface LraFormState {
  lraId: string;
  lraName: string;
  lraDate: string;
  lraTime: string;
  lraVenue: string;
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

export interface LraRegistration {
  eventName: string;
  date: string;
  time: string;
  venue: string;
}

export interface LraReturningApplicant {
  name: string;
  contactMasked: string;
  address: string;
  education: string;
  preferredOccupation: string;
  registrations: LraRegistration[];
  registeredEventIds: string[];
}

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

export const LRA_EMPLOYED_TYPE_OPTIONS = [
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

export const LRA_EMPLOYED_NEEDS_DETAIL = ["Self-employed", "Other"];

export const LRA_UNEMPLOYED_ABROAD = "Terminated/Laid off (abroad)";

export const LRA_UNEMPLOYED_REASON_OPTIONS = [
  "New entrant/Fresh graduate",
  "Finished contract",
  "Resigned",
  "Retired",
  "Terminated/Laid off due to calamity",
  "Terminated/Laid off (local)",
  LRA_UNEMPLOYED_ABROAD,
  "Others",
];

export const LRA_UNEMPLOYED_NEEDS_DETAIL = [LRA_UNEMPLOYED_ABROAD, "Others"];

export const LRA_MAX_FREE_TEXT_WORDS = 150;
export const LRA_MAX_FREE_TEXT_CHARS = 1000;
export const LRA_MIN_MONTHS_LOOKING  = 0;
export const LRA_MAX_MONTHS_LOOKING  = 250;

export const LRA_ADDRESS_MAX = 300;
export const LRA_CONTACT_MAX = 30;

/** Counts the words in a typed box, treating any run of spaces as one (same rule as the server). */
export function lraCountWords(value: string): number {
  const t = String(value ?? "").replace(/\s+/g, " ").trim();
  return t ? t.split(" ").length : 0;
}

/** Returns an error message for a typed "please specify" box (empty, too many words, too many characters), or null when it is fine. */
function freeTextProblem(label: string, value: string, required: boolean): string | null {
  const v = String(value ?? "").replace(/\s+/g, " ").trim();
  if (!v) return required ? `${label} is required.` : null;
  if (lraCountWords(v) > LRA_MAX_FREE_TEXT_WORDS) {
    return `${label} is too long (maximum ${LRA_MAX_FREE_TEXT_WORDS} words).`;
  }
  if (v.length > LRA_MAX_FREE_TEXT_CHARS) {
    return `${label} is too long (maximum ${LRA_MAX_FREE_TEXT_CHARS} characters).`;
  }
  if (/[<>]/.test(v)) return `${label} contains characters that are not allowed.`;
  return null;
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
  positions: LraPosition[];
}

/** Groups an event's positions by company (ignoring letter case) while keeping the admin's order. */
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

/** Builds the lowercase "company||position" key that identifies one position. */
export function positionKey(p: Pick<LraPosition, "company" | "position">): string {
  return p.company.trim().toLowerCase() + "||" + p.position.trim().toLowerCase();
}

export const LRA_SUBMIT_URL =
  "https://script.google.com/macros/s/AKfycbxA77GlpsX826J0KNmkf8COAg_o8oJwE-tY0cqOuLTL8NSr_-KwWQ3-WRAaEuX1rw9rzQ/exec";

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

/** Safely turns the server's raw positions list into clean LraPosition objects; anything malformed becomes an empty list. */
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

/** Loads the open recruitment activities (LRA events) from the Apps Script backend. */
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

/** Turns the server's returning-applicant summary into a safe object, or null when the email is new. */
export function normalizeReturningApplicant(raw: unknown): LraReturningApplicant | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;

  const str = (v: unknown) => (typeof v === "string" ? v : "");

  const registrations: LraRegistration[] = Array.isArray(r.registrations)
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
export function buildLraPayload(form: LraFormState, verificationToken: string) {
  const isEmployed   = form.employmentStatus === "Employed";
  const isUnemployed = form.employmentStatus === "Unemployed";

  const employedNeedsDetail   = isEmployed && LRA_EMPLOYED_NEEDS_DETAIL.includes(form.employmentType);
  const unemployedNeedsDetail = isUnemployed && LRA_UNEMPLOYED_NEEDS_DETAIL.includes(form.unemployedReason);

  return {
    formType:               "lra",
    verificationToken:      verificationToken,
    lraId:                  form.lraId,
    lraName:                form.lraName,
    lraDate:                form.lraDate,
    lraTime:                form.lraTime,
    lraVenue:               form.lraVenue,
    firstName:              form.firstName.trim(),
    middleName:             form.middleName.trim(),
    lastName:               form.lastName.trim(),
    email:                  form.email.trim(),
    contact:                form.contact.trim(),
    address:                form.address.trim(),
    birthday:               form.birthday,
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

export interface ReturningResult {
  success: boolean;
  error?: string;
  returningApplicant?: LraReturningApplicant | null;
}

/** Sends a returning-applicant request and returns the result with the refreshed applicant summary. */
async function postReturning(body: Record<string, unknown>): Promise<ReturningResult> {
  try {
    const res = await fetch(LRA_SUBMIT_URL, {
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
  lraId: string
): Promise<ReturningResult> {
  return postReturning({
    action: "registerReturning",
    email: email.trim(),
    verificationToken,
    lraId,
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

const LRA_MAX_EMAIL_LEN  = 200;
const LRA_MIN_AGE        = 15;
const LRA_MAX_AGE        = 100;
const LRA_NAME_BAD_CHARS = /[<>{}[\]\\|^~`$%*=;"@]/;

/** True when a name has at least one letter, no unsafe characters, and is at most 60 characters. */
function isValidPersonName(v: string): boolean {
  const t = v.trim();
  return t.length <= 60 && /\p{L}/u.test(t) && !LRA_NAME_BAD_CHARS.test(t);
}

/** True when a contact number only uses digits, spaces, + ( ) - and has 7 to 15 digits. */
export function isValidContactNumber(v: string): boolean {
  if (!/^[0-9 ()+-]+$/.test(v) || v.length > LRA_CONTACT_MAX) return false;
  const digits = v.replace(/\D/g, "").length;
  return digits >= 7 && digits <= 15;
}

/** Returns a message when the birthday is not a real date, is in the future, or gives an age outside 15 to 100; otherwise null. */
function getBirthdayIssue(birthday: string): string | null {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(birthday);
  if (!m) return "Birthday is not a valid date.";
  const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
  const dt = new Date(Date.UTC(y, mo - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== mo - 1 || dt.getUTCDate() !== d) {
    return "Birthday is not a valid date.";
  }
  const today = new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  if (birthday > today) return "Birthday can't be in the future.";
  const ty = Number(today.slice(0, 4));
  const tail = today.slice(4);
  if (birthday > `${ty - LRA_MIN_AGE}${tail}`) return `Applicants must be at least ${LRA_MIN_AGE} years old.`;
  if (birthday < `${ty - LRA_MAX_AGE}${tail}`) return "Birthday is not a valid date.";
  return null;
}

/**
 * Checks the employed / unemployed sub-questions. The messages start with fixed
 * text because LraSchedulesDesign finds each one by prefix to show it under the
 * right field, so don't reword the beginnings.
 */
function getEmploymentIssues(form: LraFormState): string[] {
  const issues: string[] = [];

  if (form.employmentStatus === "Employed") {
    if (!form.employmentType) {
      issues.push("Please select your type of employment.");
    } else if (!LRA_EMPLOYED_TYPE_OPTIONS.includes(form.employmentType)) {
      issues.push("Please select your type of employment from the list.");
    } else if (LRA_EMPLOYED_NEEDS_DETAIL.includes(form.employmentType)) {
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
      if (n < LRA_MIN_MONTHS_LOOKING || n > LRA_MAX_MONTHS_LOOKING) {
        issues.push(`Months looking for work must be between ${LRA_MIN_MONTHS_LOOKING} and ${LRA_MAX_MONTHS_LOOKING}.`);
      }
    }

    if (!form.unemployedReason) {
      issues.push("Please select your reason for unemployment.");
    } else if (!LRA_UNEMPLOYED_REASON_OPTIONS.includes(form.unemployedReason)) {
      issues.push("Please select your reason for unemployment from the list.");
    } else if (LRA_UNEMPLOYED_NEEDS_DETAIL.includes(form.unemployedReason)) {
      const label = form.unemployedReason === LRA_UNEMPLOYED_ABROAD ? "Country" : "Reason details";
      const p = freeTextProblem(label, form.unemployedReasonDetail, true);
      if (p) issues.push(p);
    }
  }

  return issues;
}

/**
 * Lists every problem with a new applicant's form. The "... is required."
 * messages are matched by exact text in LraSchedulesDesign (hasIssue), so don't
 * reword them. Not used for returning applicants, whose details are already saved.
 */
export function getLraIssues(
  form: LraFormState,
  emailVerified: boolean
): string[] {
  const issues: string[] = [];

  if (!emailVerified) {
    issues.push("Please verify your email before continuing.");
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
  else if (form.address.trim().length > LRA_ADDRESS_MAX) issues.push("Address is too long (maximum 300 characters).");
  if (!form.birthday.trim())          issues.push("Birthday is required.");
  else {
    const birthdayIssue = getBirthdayIssue(form.birthday);
    if (birthdayIssue) issues.push(birthdayIssue);
  }
  if (!form.gender.trim())            issues.push("Gender is required.");
  if (!form.civilStatus.trim())       issues.push("Civil status is required.");
  if (!form.hasDisability.trim())     issues.push("Please indicate if you have a disability.");
  if (!form.employmentStatus.trim())  issues.push("Employment status is required.");

  issues.push(...getEmploymentIssues(form));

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

const LS_FORM      = "peso_lra_draft";
const LS_SUBMITTED = "peso_lra_submitted";

const EMPTY_FORM: LraFormState = {
  lraId:                  "",
  lraName:                "",
  lraDate:                "",
  lraTime:                "",
  lraVenue:               "",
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

const SENSITIVE_FIELDS: (keyof LraFormState)[] = ["email", "contact", "address"];

/** Loads the saved form draft from the browser; older drafts without the employment fields get blanks. */
function loadForm(): LraFormState {
  try {
    const raw = localStorage.getItem(LS_FORM);
    if (!raw) return EMPTY_FORM;
    const parsed = JSON.parse(raw) as Partial<LraFormState>;
    return { ...EMPTY_FORM, ...parsed };
  } catch { return EMPTY_FORM; }
}

/** Saves the form draft in the browser, leaving out email, contact and address. */
function saveForm(form: LraFormState): void {
  try {
    const safeToStore: Partial<LraFormState> = { ...form };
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

/** Root LRA page: holds all state and handlers and passes them to LraSchedulesDesign. */
export default function LraSchedules() {
  const navigate = useNavigate();

  const [form, setForm]                   = useState<LraFormState>(() => loadForm());
  const [attempted, setAttempted]         = useState(false);
  const [submitting, setSubmitting]       = useState(false);
  const [submitError, setSubmitError]     = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState(() => loadSubmitted());
  const [isMobile, setIsMobile]           = useState(false);
  const formTopRef                        = useRef<HTMLDivElement>(null);

  const [events, setEvents]             = useState<LraEvent[]>([]);
  const [eventsStatus, setEventsStatus] = useState<LraEventsStatus>("loading");

  const [emailVerified, setEmailVerified]         = useState(false);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);

  const [returningApplicant, setReturningApplicant] = useState<LraReturningApplicant | null>(null);

  /** Reloads the list of recruitment activities and updates the loading status. */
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

  useEffect(() => {
    if (eventsStatus !== "ready" || !form.lraId || submitSuccess) return;
    const match = events.find(e => e.id === form.lraId);
    setForm(prev => {
      if (!match) {
        return {
          ...prev,
          lraId: "", lraName: "", lraDate: "", lraTime: "", lraVenue: "",
        };
      }

      if (
        prev.lraName  === match.name &&
        prev.lraDate  === match.date &&
        prev.lraTime  === match.time &&
        prev.lraVenue === match.venue
      ) {
        return prev;
      }
      return {
        ...prev,
        lraName:  match.name,
        lraDate:  match.date,
        lraTime:  match.time,
        lraVenue: match.venue,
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

  useEffect(() => {
    if (returningApplicant) {
      formTopRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [!!returningApplicant]);

  const issues = attempted
    ? getLraIssues(form, emailVerified)
    : [];

  /** Merges changed fields into the form and clears any old submit error. */
  const updateForm = (patch: Partial<LraFormState>) => {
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
  const handleSelectLra = (event: LraEvent) => {
    if (isDeadlinePassed(event.deadline)) return;

    setForm(prev => ({
      ...prev,
      lraId:    event.id,
      lraName:  event.name,
      lraDate:  event.date,
      lraTime:  event.time,
      lraVenue: event.venue,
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
      lraId:    "",
      lraName:  "",
      lraDate:  "",
      lraTime:  "",
      lraVenue: "",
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
    returning: LraReturningApplicant | null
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

    if (!form.lraId) {
      setSubmitError("Please choose a recruitment activity first.");
      return;
    }

    const validationIssues = getLraIssues(form, emailVerified);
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

  /** Registers a returning applicant for the selected event after checking duplicates, deadline and consent. */
  const handleSubmitReturning = async () => {
    setSubmitError(null);

    if (!returningApplicant || !emailVerified || !verificationToken) {
      setSubmitError("Your email verification has expired. Please verify your email again.");
      return;
    }

    if (!form.lraId) {
      setSubmitError("Please choose a recruitment activity first.");
      return;
    }

    if (returningApplicant.registeredEventIds.includes(form.lraId)) {
      setSubmitError("You're already registered for this recruitment activity.");
      return;
    }

    const event = events.find(ev => ev.id === form.lraId);
    if (event && isDeadlinePassed(event.deadline)) {
      setSubmitError("Registration for this recruitment activity has closed.");
      return;
    }

    if (!form.consentGiven) {
      setSubmitError("You must agree to the data privacy consent before registering.");
      return;
    }

    setSubmitting(true);
    const result = await registerReturningRequest(form.email, verificationToken, form.lraId);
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
        lraId:        "",
        lraName:      "",
        lraDate:      "",
        lraTime:      "",
        lraVenue:     "",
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
      returningApplicant={returningApplicant}
      onUpdateForm={updateForm}
      onToggleLanguage={toggleLanguage}
      onSelectLra={handleSelectLra}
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