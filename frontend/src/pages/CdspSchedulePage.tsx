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

// Laravel API. VITE_API_URL may be "http://host" or "http://host/api": both work.
//   GET  {API}/cdsp               approved + cancelled activities and PESO's blocked dates (one call)
//   POST {API}/cdsp/otp/send      email a 6-digit code (needs a Turnstile token)
//   POST {API}/cdsp/otp/verify    check the code -> token
//   POST {API}/cdsp/submit        the teacher's request (needs the token); the admin approves it later
const API_BASE = `${(
  (import.meta.env.VITE_API_URL as string | undefined) ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "").replace(/\/api$/, "")}/api`;

export const CDSP_API = `${API_BASE}/cdsp`;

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

// Field limits: the same ones the server enforces.
export const CDSP_LIMITS = { institution: 250, time: 60, name: 150, position: 100, contact: 40, topic: 200, topics: 20 } as const;
export const CDSP_CONTACT_RE = /^[0-9+()\-\s]{7,40}$/;

/** Today as "YYYY-MM-DD" in the browser's local time (used as the earliest date a teacher can pick). */
export const todayYMD = (): string => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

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

interface ApiCdspEvent {
  date?: unknown;
  institution?: unknown;
  time?: unknown;
  participants?: unknown;
  topics?: unknown;
  photos?: unknown;
  status?: unknown;
}

interface ApiUnavailableDateRow {
  date?: unknown;
  period?: unknown;
  label?: unknown;
}

const str = (v: unknown): string => (typeof v === "string" ? v : "");

/** Maps one activity from the API to a CdspEvent (photo links become embeddable URLs). */
function toCdspEvent(row: ApiCdspEvent): CdspEvent {
  const participants = Array.isArray(row.participants)
    ? (row.participants as Record<string, unknown>[]).map((g) => ({
        label: str(g.label),
        female: Number(g.female) || 0,
        male: Number(g.male) || 0,
      }))
    : [];
  const photos = Array.isArray(row.photos) ? row.photos.filter((u): u is string => typeof u === "string") : [];

  return {
    date: str(row.date),
    institution: str(row.institution),
    time: str(row.time),
    participants,
    topics: Array.isArray(row.topics) ? row.topics.filter((t): t is string => typeof t === "string") : [],
    images: photos.map((url) => ({ src: driveLinkToEmbedUrl(url), alt: "" })),
    placeholderCount: 3,
    status: row.status === "cancelled" ? "cancelled" : "approved",
  };
}

/** Blocked dates: rows without a valid period count as full-day blocks. */
function toUnavailableDate(row: ApiUnavailableDateRow): UnavailableDate {
  return {
    date: str(row.date),
    period: row.period === "am" || row.period === "pm" ? row.period : "full",
    label: str(row.label),
  };
}

/** Loads the public calendar: approved + cancelled activities and PESO's blocked dates. ok=false if the server couldn't be reached. */
export async function fetchCdspData(): Promise<{ ok: boolean; events: CdspEvent[]; unavailableDates: UnavailableDate[] }> {
  try {
    const res = await fetch(CDSP_API, { headers: { Accept: "application/json" } });
    if (!res.ok) return { ok: false, events: [], unavailableDates: [] };
    const data = await res.json();
    if (!data?.success) return { ok: false, events: [], unavailableDates: [] };

    return {
      ok: true,
      events: Array.isArray(data.events) ? (data.events as ApiCdspEvent[]).map(toCdspEvent) : [],
      unavailableDates: Array.isArray(data.unavailableDates)
        ? (data.unavailableDates as ApiUnavailableDateRow[]).map(toUnavailableDate).filter((u) => u.date)
        : [],
    };
  } catch {
    return { ok: false, events: [], unavailableDates: [] };
  }
}

/** Asks the server to email a one-time code to the teacher, verified with a Cloudflare Turnstile token. */
export async function sendCdspOtp(
  email: string,
  turnstileToken: string
): Promise<{ success: boolean; error?: string }> {
  const r = await postJson(`${CDSP_API}/otp/send`, {
    email: email.trim().toLowerCase(),
    formLabel: "CDSP Schedule Submission",
    turnstileToken,
  });
  return r.data?.success ? { success: true } : { success: false, error: errorFrom(r) };
}

/** Verifies the emailed code and returns a verification token that must accompany the schedule submission. */
export async function verifyCdspOtp(
  email: string,
  code: string
): Promise<{ success: boolean; token?: string; error?: string }> {
  const r = await postJson(`${CDSP_API}/otp/verify`, { email: email.trim().toLowerCase(), code: code.trim() });
  return r.data?.success && typeof r.data.token === "string"
    ? { success: true, token: r.data.token }
    : { success: false, error: errorFrom(r) };
}

/** Sends the teacher's form data plus the verification token; the request waits for admin approval. */
export async function submitCdspSchedule(
  form: SubmitFormState,
  verificationToken: string
): Promise<{ success: boolean; message?: string; error?: string }> {
  const r = await postJson(`${CDSP_API}/submit`, {
    verificationToken,
    institution: form.institution.trim(),
    event_date: form.event_date,
    time_range: form.time_range.trim(),
    teacher_name: form.teacher_name.trim(),
    teacher_email: form.teacher_email.trim().toLowerCase(),
    teacher_contact: form.teacher_contact.trim(),
    teacher_position: form.teacher_position.trim(),
    participants: form.participants,
    topics: form.topics.map((t) => t.trim()).filter((t) => t.length > 0),
  });
  if (r.data?.success) return { success: true, message: typeof r.data.message === "string" ? r.data.message : undefined };
  return { success: false, error: errorFrom(r) };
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
  const [loadError, setLoadError] = useState(false);
  const [showSubmissionModal, setShowSubmissionModal] = useState(false);
  const [justSubmitted, setJustSubmitted] = useState(false);

  const [unavailableDates, setUnavailableDates] = useState<UnavailableDate[]>([]);
  const [loadingUnavailableDates, setLoadingUnavailableDates] = useState(true);

  const allEvents = dbEvents;
  const unavailableByDate = buildUnavailableDateMap(unavailableDates);

  /** Loads the calendar (activities + blocked dates in one call). Also used by the "Try again" button. */
  const loadCalendar = () => {
    setLoadingEvents(true);
    setLoadingUnavailableDates(true);
    setLoadError(false);
    fetchCdspData().then((data) => {
      setDbEvents(data.events);
      setUnavailableDates(data.unavailableDates);
      setLoadError(!data.ok);
      setLoadingEvents(false);
      setLoadingUnavailableDates(false);
    });
  };

  useEffect(() => {
    loadCalendar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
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
      loadError={loadError}
      onRetryLoad={loadCalendar}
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