/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect } from "react";
import CdspScheduleDesign from "./CdspScheduleDesign";

export interface ParticipantGroup {
  label: string;
  female: number;
  male: number;
}

export interface CdspPhoto {
  src: string;
  alt: string;
}

export interface CdspEvent {
  date: string;
  institution: string;
  time: string;
  participants: ParticipantGroup[];
  topics: string[];
  images: CdspPhoto[];
  placeholderCount: number;
  status?: "approved" | "cancelled";
}

export interface UnavailableDate {
  date: string;
  period: "full" | "am" | "pm";
  label: string;
}

export type SummaryModalType = "activities" | "participants" | "institutions";

export interface InstitutionBreakdownRow {
  institution: string;
  visits: number;
  totalParticipants: number;
}

export interface GroupBreakdownRow {
  label: string;
  female: number;
  male: number;
}

export interface SubmitFormState {
  institution: string;
  event_date: string;
  time_range: string;
  teacher_name: string;
  teacher_email: string;
  teacher_contact: string;
  teacher_position: string;
  participants: string[];
  topics: string[];
}

const CDSP_OTP_URL =
  "https://script.google.com/macros/s/AKfycbxVUdDDcjlero2CFR_8W7zPa313LMvwD08Rl-5xMyz219Yt8PA-cxezW9IgjNXdxaZ_Og/exec";

export const PARTICIPANT_GROUP_OPTIONS = [
  "Junior High School",
  "Senior High School",
  "College",
  "Faculty",
] as const;

export const EMPTY_SUBMIT_FORM: SubmitFormState = {
  institution: "",
  event_date: "",
  time_range: "",
  teacher_name: "",
  teacher_email: "",
  teacher_contact: "",
  teacher_position: "",
  participants: [],
  topics: [""],
};

export const STATIC_EVENTS: CdspEvent[] = [
  {
    date: "2026-08-07",
    institution: "Bungsuan National High School, Bungsuan, Dumarao, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "Junior High School", female: 30, male: 42 },
      { label: "Senior High School", female: 60, male: 48 },
      { label: "Faculty",            female: 3,  male: 4  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Four Curriculum Exits",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-07-11",
    institution: "Maindang National High School, Maindang, Cuartero, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "Junior High School", female: 37, male: 38 },
      { label: "Senior High School", female: 49, male: 52 },
      { label: "Faculty",            female: 1,  male: 7  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Four Curriculum Exits",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-06-01",
    institution: "Capiz State University - Roxas City Campus, Fuentes Drive, Roxas City, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "College", female: 221, male: 274 },
      { label: "Faculty", female: 3,  male: 0  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Four Curriculum Exits",
      "Businesses Top 10 Skills Priorities for 2027",
      "Resume and Job Interview Preparation",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-05-29",
    institution: "Capiz State University - Tapaz Sattelite College, San Julian, Tapaz, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "College", female: 40, male: 27 },
      { label: "Faculty", female: 2,  male: 1  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Four Curriculum Exits",
      "Businesses Top 10 Skills Priorities for 2027",
      "Resume and Job Interview Preparation",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-05-26",
    institution: "Capiz State University - Sigma Sattelite College, Poblacion Sur, Sigma, Capiz",
    time: "1:00 p.m. – 3:00 p.m.",
    participants: [
      { label: "College", female: 101, male: 44 },
      { label: "Faculty", female: 2,  male: 1  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
      "Resume and Job Interview Preparation",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-05-26",
    institution: "Capiz State University - Dumarao Sattelite College, Codingle, Dumarao, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "College", female: 75, male: 39 },
      { label: "Faculty", female: 5,  male: 2  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
      "Resume and Job Interview Preparation",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-05-25",
    institution: "Capiz State University - Pilar Sattelite College, Natividad, Pilar, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "College", female: 129, male: 62 },
      { label: "Faculty", female: 5,  male: 1  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
      "Resume and Job Interview Preparation",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-05-20",
    institution: "Capiz State University - Burias Campus, Burias, Mambusao, Capiz",
    time: "1:00 p.m. – 3:00 p.m.",
    participants: [
      { label: "College", female: 93, male: 18 },
      { label: "Faculty", female: 0,  male: 0  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
      "Resume and Job Interview Preparation",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-05-20",
    institution: "Capiz State University - Mambusao Sattelite College, Poblacion Proper, Mambusao, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "College", female: 51, male: 15 },
      { label: "Faculty", female: 0,  male: 0  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
      "Resume and Job Interview Preparation",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-05-07",
    institution: "Hercor College - Roxas City, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "College", female: 319, male: 245 },
      { label: "Faculty", female: 0,  male: 0  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
      "Resume and Job Interview Preparation",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-04-08",
    institution: "Filamer Christian University - Roxas City, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "College", female: 222, male: 130 },
      { label: "Faculty", female: 0,  male: 0  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
      "Resume and Job Interview Preparation",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-02-20",
    institution: "Ramon A. Benjamin Sr. National High School - Dacuton, Dumarao, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "Junior High School", female: 113, male: 92 },
      { label: "Senior High School", female: 54, male: 30 },
      { label: "Faculty",            female: 8,  male: 4  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Four Curriculum Exits",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-01-28",
    institution: "Commissioner Luis R. Asis National High School - Poblacion Ilaya, Panay, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "Senior High School", female: 92, male: 116 },
      { label: "Faculty",            female: 9,  male: 1  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Four Curriculum Exits",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
    ],
    images: [],
    placeholderCount: 3,
  },
  {
    date: "2026-01-27",
    institution: "Marciano M. Patricio National High School - Natividad, Pilar, Capiz",
    time: "8:00 a.m. – 11:00 a.m.",
    participants: [
      { label: "Senior High School", female: 96, male: 56 },
      { label: "Faculty",            female: 10,  male: 1  },
    ],
    topics: [
      "Programs and Core Services of PESO",
      "LMI Situation in Capiz",
      "Four Curriculum Exits",
      "Businesses Top 10 Skills Priorities for 2027",
      "Career advice for New Entrants to the Labor Force",
    ],
    images: [],
    placeholderCount: 3,
  },
];

export const MONTH_NAMES = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

export const DAY_NAMES = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

/** Totals the activities, participants (female + male), and unique institutions across all events. */
export const getOverallSummary = (events: CdspEvent[]) => {
  const totalActivities = events.length;
  const totalParticipants = events.reduce(
    (sum, ev) => sum + ev.participants.reduce((s, g) => s + g.female + g.male, 0),
    0
  );
  const uniqueInstitutions = new Set(events.map((ev) => ev.institution)).size;
  return { totalActivities, totalParticipants, uniqueInstitutions };
};

/** Turns an event date ("MM-DD" or "YYYY-MM-DD") into a readable label like "May 26, 2026". */
export const formatEventDateLabel = (dateStr: string): string => {
  if (dateStr.length === 5) {
    const [mm, dd] = dateStr.split("-").map(Number);
    return `${MONTH_NAMES[mm - 1]} ${dd} (yearly)`;
  }
  const [yy, mm, dd] = dateStr.split("-").map(Number);
  return `${MONTH_NAMES[mm - 1]} ${dd}, ${yy}`;
};

/** Returns a string key for sorting events by date; yearly ("MM-DD") events sort after dated ones. */
export const eventSortKey = (dateStr: string): string =>
  dateStr.length === 5 ? `9999-${dateStr}` : dateStr;

/** Total headcount (female + male) for a single event. */
export const totalForEvent = (ev: CdspEvent): number =>
  ev.participants.reduce((sum, g) => sum + g.female + g.male, 0);

/** Groups events by institution, counting visits and total participants, sorted A–Z. */
export const getInstitutionBreakdown = (events: CdspEvent[]): InstitutionBreakdownRow[] => {
  const map = new Map<string, InstitutionBreakdownRow>();
  events.forEach((ev) => {
    const existing = map.get(ev.institution);
    const eventTotal = totalForEvent(ev);
    if (existing) {
      existing.visits += 1;
      existing.totalParticipants += eventTotal;
    } else {
      map.set(ev.institution, { institution: ev.institution, visits: 1, totalParticipants: eventTotal });
    }
  });
  return Array.from(map.values()).sort((a, b) => a.institution.localeCompare(b.institution));
};

/** Sums female/male counts per participant group across all events, largest group first. */
export const getParticipantGroupBreakdown = (events: CdspEvent[]): GroupBreakdownRow[] => {
  const map = new Map<string, GroupBreakdownRow>();
  events.forEach((ev) => {
    ev.participants.forEach((g) => {
      const existing = map.get(g.label);
      if (existing) {
        existing.female += g.female;
        existing.male += g.male;
      } else {
        map.set(g.label, { label: g.label, female: g.female, male: g.male });
      }
    });
  });
  return Array.from(map.values()).sort((a, b) => (b.female + b.male) - (a.female + a.male));
};

/** Returns the events that fall in the given month/year, each tagged with its day number, sorted by day. */
export const getEventsForMonth = (
  events: CdspEvent[],
  year: number,
  month: number,
): (CdspEvent & { day: number })[] => {
  const results: (CdspEvent & { day: number })[] = [];
  events.forEach((ev) => {
    let day: number | null = null;
    if (ev.date.length === 5) {
      const [mm, dd] = ev.date.split("-").map(Number);
      if (mm === month) day = dd;
    } else {
      const [yy, mm, dd] = ev.date.split("-").map(Number);
      if (yy === year && mm === month) day = dd;
    }
    if (day !== null) results.push({ ...ev, day });
  });
  return results.sort((a, b) => a.day - b.day);
};

/** Builds a zero-padded "YYYY-MM-DD" string from year, month, and day numbers. */
export const formatDateYMD = (year: number, month: number, day: number): string =>
  `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

/** Indexes the blocked dates by "YYYY-MM-DD" so a date can have several rows (e.g. separate AM and PM blocks). */
export const buildUnavailableDateMap = (
  unavailableDates: UnavailableDate[]
): Map<string, UnavailableDate[]> => {
  const map = new Map<string, UnavailableDate[]>();
  unavailableDates.forEach((u) => {
    if (!u.date) return;
    const existing = map.get(u.date) || [];
    existing.push(u);
    map.set(u.date, existing);
  });
  return map;
};

export interface DayBlockInfo {
  full: string | null;
  am: string | null;
  pm: string | null;
}

/** Summarizes a date's blocks: the reason for a full-day, morning, and/or afternoon block (null if none). */
export const getDayBlockInfo = (
  dateStr: string,
  unavailableByDate: Map<string, UnavailableDate[]>
): DayBlockInfo => {
  const entries = unavailableByDate.get(dateStr) || [];
  const info: DayBlockInfo = { full: null, am: null, pm: null };
  entries.forEach((u) => {
    const reason = u.label || "PESO is unavailable";
    if (u.period === "full") info.full = reason;
    else if (u.period === "am") info.am = reason;
    else if (u.period === "pm") info.pm = reason;
  });
  return info;
};

/** Detects whether a typed time range (e.g. "8:00 a.m. – 11:00 a.m.") mentions AM, PM, or both. */
const guessPeriodsInTimeRange = (timeRange: string): ("am" | "pm")[] => {
  const t = timeRange.toLowerCase();
  const hasAm = /\ba\.?m\.?\b/.test(t);
  const hasPm = /\bp\.?m\.?\b/.test(t);
  const periods: ("am" | "pm")[] = [];
  if (hasAm) periods.push("am");
  if (hasPm) periods.push("pm");
  return periods;
};

/**
 * Checks a date + typed time range against admin-blocked dates and returns the block reason, or null if free.
 * A full-day block always applies; an AM/PM block applies only if the typed time mentions that period.
 */
export const getUnavailableReason = (
  dateStr: string,
  timeRange: string,
  unavailableByDate: Map<string, UnavailableDate[]>
): string | null => {
  const info = getDayBlockInfo(dateStr, unavailableByDate);
  if (info.full) return info.full;
  if (!info.am && !info.pm) return null;

  const periods = guessPeriodsInTimeRange(timeRange);
  if (periods.includes("am") && info.am) return info.am;
  if (periods.includes("pm") && info.pm) return info.pm;
  return null;
};

/** Returns the blocked-date rows that fall in the given month/year, tagged with their day number. */
export const getUnavailableDatesForMonth = (
  unavailableDates: UnavailableDate[],
  year: number,
  month: number,
): (UnavailableDate & { day: number })[] => {
  const prefix = `${year}-${String(month).padStart(2, "0")}-`;
  return unavailableDates
    .filter((u) => u.date.startsWith(prefix))
    .map((u) => ({ ...u, day: Number(u.date.slice(-2)) }))
    .sort((a, b) => a.day - b.day);
};

/** Pulls the file ID out of a Google Drive share link ("/d/FILE_ID" or "?id=FILE_ID"). */
const extractDriveFileId = (url: string): string | null => {
  const pathMatch = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (pathMatch) return pathMatch[1];
  const queryMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (queryMatch) return queryMatch[1];
  return null;
};

/** Converts a Drive share link into a thumbnail URL that works in an <img>; non-Drive URLs pass through unchanged. */
export const driveLinkToEmbedUrl = (url: string): string => {
  const fileId = extractDriveFileId(url);
  if (!fileId) return url;
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
};

interface ApiCdspRow {
  institution: string;
  event_date: string;
  time_range: string;
  participants: ParticipantGroup[];
  topics: string[];
  photos?: string[];
  status?: string;
}

/** Fetches admin-approved schedules from Apps Script and maps them to CdspEvents (photo links become embeddable URLs). Returns [] on failure. */
export async function fetchApprovedCdspSchedules(): Promise<CdspEvent[]> {
  try {
    const res = await fetch(CDSP_OTP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "getSchedules" }),
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!data.success || !Array.isArray(data.rows)) return [];
    const rows: ApiCdspRow[] = data.rows;
    return rows.map((row) => ({
      date: row.event_date,
      institution: row.institution,
      time: row.time_range,
      participants: row.participants || [],
      topics: row.topics,
      images: (row.photos || []).map((url) => ({
        src: driveLinkToEmbedUrl(url),
        alt: "",
      })),
      placeholderCount: 3,
      status: row.status === "cancelled" ? ("cancelled" as const) : ("approved" as const),
    }));
  } catch {
    return [];
  }
}

interface ApiUnavailableDateRow {
  date: string;
  period?: string;
  label: string;
}

/** Fetches admin-blocked dates from Apps Script; rows without a period count as full-day blocks. Returns [] on failure. */
export async function fetchUnavailableDates(): Promise<UnavailableDate[]> {
  try {
    const res = await fetch(CDSP_OTP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "getUnavailableDates" }),
    });
    if (!res.ok) return [];
    const data = await res.json();
    if (!data.success || !Array.isArray(data.dates)) return [];
    const rows: ApiUnavailableDateRow[] = data.dates;
    return rows.map((row) => ({
      date: row.date,
      period: row.period === "am" || row.period === "pm" ? row.period : "full",
      label: row.label || "",
    }));
  } catch {
    return [];
  }
}

/** Asks Apps Script to email a one-time code to the teacher, verified with a Cloudflare Turnstile token. */
export async function sendCdspOtp(
  email: string,
  turnstileToken: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(CDSP_OTP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "sendOtp",
        email,
        formLabel: "CDSP Schedule Submission",
        turnstileToken,
      }),
    });
    const data = await res.json();
    return data.success ? { success: true } : { success: false, error: data.error };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

/** Verifies the emailed code and returns a verification token that must accompany the schedule submission. */
export async function verifyCdspOtp(
  email: string,
  code: string
): Promise<{ success: boolean; token?: string; error?: string }> {
  try {
    const res = await fetch(CDSP_OTP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "verifyOtp", email, code }),
    });
    const data = await res.json();
    return data.success
      ? { success: true, token: data.token }
      : { success: false, error: data.error };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

/** Sends the teacher's trimmed form data plus the verification token to Apps Script, which saves it to Sheets for admin approval. */
export async function submitCdspSchedule(
  form: SubmitFormState,
  verificationToken: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  try {
    const res = await fetch(CDSP_OTP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({
        action: "submitSchedule",
        verificationToken,
        institution: form.institution.trim(),
        event_date: form.event_date,
        time_range: form.time_range.trim(),
        teacher_name: form.teacher_name.trim(),
        teacher_email: form.teacher_email.trim(),
        teacher_contact: form.teacher_contact.trim(),
        teacher_position: form.teacher_position.trim(),
        participants: form.participants,
        topics: form.topics.filter((t) => t.trim().length > 0),
      }),
    });
    const data = await res.json();
    if (data.success) return { success: true, message: data.message };
    return { success: false, error: data.error || "Something went wrong. Please try again." };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

/** Page container: owns the calendar, modal, and fetched-data state, and hands everything to CdspScheduleDesign for rendering. */
export default function CdspSchedule() {
  const today = new Date();

  const [year, setYear] = useState(today.getFullYear());
  const [month, setMonth] = useState(today.getMonth() + 1);
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [lightbox, setLightbox] = useState<{ photo: CdspPhoto; institution: string } | null>(null);
  const [summaryModal, setSummaryModal] = useState<SummaryModalType | null>(null);
  const [isMobile, setIsMobile] = useState(() => window.matchMedia("(max-width: 640px)").matches);

  const [dbEvents, setDbEvents] = useState<CdspEvent[]>([]);
  const [loadingEvents, setLoadingEvents] = useState(true);
  const [showSubmissionModal, setShowSubmissionModal] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);

  const [unavailableDates, setUnavailableDates] = useState<UnavailableDate[]>([]);
  const [loadingUnavailableDates, setLoadingUnavailableDates] = useState(true);

  const allEvents = [...STATIC_EVENTS, ...dbEvents];
  const unavailableByDate = buildUnavailableDateMap(unavailableDates);

  useEffect(() => {
    fetchApprovedCdspSchedules().then((events) => {
      setDbEvents(events);
      setLoadingEvents(false);
    });
    fetchUnavailableDates().then((dates) => {
      setUnavailableDates(dates);
      setLoadingUnavailableDates(false);
    });
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const update = () => setIsMobile(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const monthEvents = getEventsForMonth(allEvents, year, month);
  const monthUnavailableDates = getUnavailableDatesForMonth(unavailableDates, year, month);
  const activeEvents = allEvents.filter((e) => e.status !== "cancelled");
  const summary = getOverallSummary(activeEvents);
  const firstDow = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const cells: (number | null)[] = [
    ...Array(firstDow).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  /** Goes back one month (wrapping to December of the previous year) and clears the selected day. */
  const prevMonth = () => {
    if (month === 1) { setMonth(12); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
    setSelectedDay(null);
  };

  /** Goes forward one month (wrapping to January of the next year) and clears the selected day. */
  const nextMonth = () => {
    if (month === 12) { setMonth(1); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
    setSelectedDay(null);
  };

  /** Events scheduled on a given day of the currently viewed month. */
  const eventsForDay = (day: number) => monthEvents.filter((e) => e.day === day);

  /** True if the given day of the viewed month is today. */
  const isToday = (day: number) =>
    day === today.getDate() && month === today.getMonth() + 1 && year === today.getFullYear();

  /** Block info (full/AM/PM) for a day of the viewed month, used to grey out calendar cells. */
  const isDayUnavailable = (day: number): DayBlockInfo =>
    getDayBlockInfo(formatDateYMD(year, month, day), unavailableByDate);

  /** Block reason for a date + typed time from the submission form, or null if available. */
  const isDateStringUnavailable = (dateStr: string, timeRange: string): string | null =>
    getUnavailableReason(dateStr, timeRange, unavailableByDate);

  /** Closes the submission modal and shows the "awaiting approval" notice. */
  const handleSubmitted = () => {
    setShowSubmissionModal(false);
    setJustSubmitted(true);
  };

  return (
    <CdspScheduleDesign
      year={year}
      month={month}
      cells={cells}
      allEvents={activeEvents}
      monthEvents={monthEvents}
      summary={summary}
      selectedDay={selectedDay}
      lightbox={lightbox}
      summaryModal={summaryModal}
      isMobile={isMobile}
      loadingEvents={loadingEvents}
      showSubmissionModal={showSubmissionModal}
      justSubmitted={justSubmitted}
      unavailableDates={unavailableDates}
      monthUnavailableDates={monthUnavailableDates}
      loadingUnavailableDates={loadingUnavailableDates}
      isDayUnavailable={isDayUnavailable}
      isDateStringUnavailable={isDateStringUnavailable}
      onPrevMonth={prevMonth}
      onNextMonth={nextMonth}
      onSelectDay={setSelectedDay}
      onOpenLightbox={(photo, institution) => setLightbox({ photo, institution })}
      onCloseLightbox={() => setLightbox(null)}
      onOpenSummaryModal={setSummaryModal}
      onCloseSummaryModal={() => setSummaryModal(null)}
      onOpenSubmissionModal={() => setShowSubmissionModal(true)}
      onCloseSubmissionModal={() => setShowSubmissionModal(false)}
      onSubmitted={handleSubmitted}
      onDismissJustSubmitted={() => setJustSubmitted(false)}
      eventsForDay={eventsForDay}
      isToday={isToday}
    />
  );
}