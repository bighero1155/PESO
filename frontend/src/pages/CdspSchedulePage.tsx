/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import CdspScheduleDesign from "./CdspScheduleDesign";
// ── Types ────────────────────────────────────────────────────────────────────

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
  date: string;      // "MM-DD" repeats yearly, "YYYY-MM-DD" one-time
  institution: string;
  time: string;
  participants: ParticipantGroup[];
  topics: string[];
  images: CdspPhoto[];
  placeholderCount: number;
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
  event_date: string;   // "YYYY-MM-DD"
  time_range: string;
  teacher_name: string;
  teacher_email: string;
  teacher_contact: string;
  teacher_position: string;
  participants: string[];   // just the group labels checked — no headcounts
  topics: string[];
}

// ── Config ────────────────────────────────────────────────────────────────────

// Single Apps Script endpoint handles OTP send/verify, submission, and
// fetching approved schedules for display — Laravel/Render is no longer in
// the loop for the CDSP flow.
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

// ── Static events (existing PESO-run activities) ──────────────────────────────
// ✏️ HOW TO ADD/EDIT: date is "MM-DD" (yearly repeat) or "YYYY-MM-DD" (one-time).
// See participants[]/topics[]/images[] shape in the type defs above.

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
    images: [
      { src: "/assets/CDSP2026/bungsuannhs2026/1.JPG", alt: "" },
      { src: "/assets/CDSP2026/bungsuannhs2026/2.JPG", alt: "" },
      { src: "/assets/CDSP2026/bungsuannhs2026/3.JPG", alt: "" },
      { src: "/assets/CDSP2026/bungsuannhs2026/4.JPG", alt: "" },
      { src: "/assets/CDSP2026/bungsuannhs2026/5.JPG", alt: "" },
      { src: "/assets/CDSP2026/bungsuannhs2026/6.JPG", alt: "" },
      { src: "/assets/CDSP2026/bungsuannhs2026/7.JPG", alt: "" },
      { src: "/assets/CDSP2026/bungsuannhs2026/8.JPG", alt: "" },
      { src: "/assets/CDSP2026/bungsuannhs2026/9.JPG", alt: "" },
    ],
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
    images: [
      { src: "/assets/CDSP2026/fuentesdrivecapsu2026/1.JPG", alt: "" },
      { src: "/assets/CDSP2026/fuentesdrivecapsu2026/2.JPG", alt: "" },
      { src: "/assets/CDSP2026/fuentesdrivecapsu2026/3.JPG", alt: "" },
      { src: "/assets/CDSP2026/fuentesdrivecapsu2026/4.JPG", alt: "" },
      { src: "/assets/CDSP2026/fuentesdrivecapsu2026/5.JPG", alt: "" },
      { src: "/assets/CDSP2026/fuentesdrivecapsu2026/6.JPG", alt: "" },
      { src: "/assets/CDSP2026/fuentesdrivecapsu2026/7.JPG", alt: "" },
      { src: "/assets/CDSP2026/fuentesdrivecapsu2026/8.JPG", alt: "" },
      { src: "/assets/CDSP2026/fuentesdrivecapsu2026/9.JPG", alt: "" },
    ],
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
    images: [
      { src: "/assets/CDSP2026/tapazcapsu2026/1.JPG", alt: "" },
      { src: "/assets/CDSP2026/tapazcapsu2026/2.JPG", alt: "" },
      { src: "/assets/CDSP2026/tapazcapsu2026/3.JPG", alt: "" },
      { src: "/assets/CDSP2026/tapazcapsu2026/4.JPG", alt: "" },
      { src: "/assets/CDSP2026/tapazcapsu2026/5.JPG", alt: "" },
      { src: "/assets/CDSP2026/tapazcapsu2026/6.JPG", alt: "" },
      { src: "/assets/CDSP2026/tapazcapsu2026/7.JPG", alt: "" },
      { src: "/assets/CDSP2026/tapazcapsu2026/8.JPG", alt: "" },
      { src: "/assets/CDSP2026/tapazcapsu2026/9.JPG", alt: "" },
    ],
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
    images: [
      { src: "/assets/CDSP2026/sigmacapsu2026/1.JPG", alt: "" },
      { src: "/assets/CDSP2026/sigmacapsu2026/2.JPG", alt: "" },
      { src: "/assets/CDSP2026/sigmacapsu2026/3.JPG", alt: "" },
      { src: "/assets/CDSP2026/sigmacapsu2026/4.JPG", alt: "" },
      { src: "/assets/CDSP2026/sigmacapsu2026/5.JPG", alt: "" },
      { src: "/assets/CDSP2026/sigmacapsu2026/6.JPG", alt: "" },
      { src: "/assets/CDSP2026/sigmacapsu2026/7.JPG", alt: "" },
      { src: "/assets/CDSP2026/sigmacapsu2026/8.JPG", alt: "" },
      { src: "/assets/CDSP2026/sigmacapsu2026/9.JPG", alt: "" },
    ],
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
    images: [
      { src: "/assets/CDSP2026/dumaraocapsu2026/1.JPG", alt: "" },
      { src: "/assets/CDSP2026/dumaraocapsu2026/2.JPG", alt: "" },
      { src: "/assets/CDSP2026/dumaraocapsu2026/3.JPG", alt: "" },
      { src: "/assets/CDSP2026/dumaraocapsu2026/4.JPG", alt: "" },
      { src: "/assets/CDSP2026/dumaraocapsu2026/5.JPG", alt: "" },
      { src: "/assets/CDSP2026/dumaraocapsu2026/6.JPG", alt: "" },
      { src: "/assets/CDSP2026/dumaraocapsu2026/7.JPG", alt: "" },
      { src: "/assets/CDSP2026/dumaraocapsu2026/8.JPG", alt: "" },
      { src: "/assets/CDSP2026/dumaraocapsu2026/9.JPG", alt: "" },
    ],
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
    images: [
      { src: "/assets/CDSP2026/pilarcapsu2026/1.JPG", alt: "" },
      { src: "/assets/CDSP2026/pilarcapsu2026/2.JPG", alt: "" },
      { src: "/assets/CDSP2026/pilarcapsu2026/3.JPG", alt: "" },
      { src: "/assets/CDSP2026/pilarcapsu2026/4.JPG", alt: "" },
      { src: "/assets/CDSP2026/pilarcapsu2026/5.JPG", alt: "" },
      { src: "/assets/CDSP2026/pilarcapsu2026/6.JPG", alt: "" },
      { src: "/assets/CDSP2026/pilarcapsu2026/7.JPG", alt: "" },
      { src: "/assets/CDSP2026/pilarcapsu2026/8.JPG", alt: "" },
      { src: "/assets/CDSP2026/pilarcapsu2026/9.JPG", alt: "" },
    ],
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
    images: [
      { src: "/assets/CDSP2026/burias2026/1.JPG", alt: "" },
      { src: "/assets/CDSP2026/burias2026/2.JPG", alt: "" },
      { src: "/assets/CDSP2026/burias2026/3.JPG", alt: "" },
      { src: "/assets/CDSP2026/burias2026/4.JPG", alt: "" },
      { src: "/assets/CDSP2026/burias2026/5.JPG", alt: "" },
      { src: "/assets/CDSP2026/burias2026/6.JPG", alt: "" },
      { src: "/assets/CDSP2026/burias2026/7.JPG", alt: "" },
      { src: "/assets/CDSP2026/burias2026/8.JPG", alt: "" },
      { src: "/assets/CDSP2026/burias2026/9.JPG", alt: "" },
    ],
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
    images: [
      { src: "/assets/CDSP2026/mabusao2026/1.JPG", alt: "" },
      { src: "/assets/CDSP2026/mabusao2026/2.JPG", alt: "" },
      { src: "/assets/CDSP2026/mabusao2026/3.JPG", alt: "" },
      { src: "/assets/CDSP2026/mabusao2026/4.JPG", alt: "" },
      { src: "/assets/CDSP2026/mabusao2026/5.JPG", alt: "" },
      { src: "/assets/CDSP2026/mabusao2026/6.JPG", alt: "" },
      { src: "/assets/CDSP2026/mabusao2026/7.JPG", alt: "" },
      { src: "/assets/CDSP2026/mabusao2026/8.JPG", alt: "" },
      { src: "/assets/CDSP2026/mabusao2026/9.JPG", alt: "" },
    ],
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
    images: [
      { src: "/assets/CDSP2026/hercor2026/1.JPG", alt: "" },
      { src: "/assets/CDSP2026/hercor2026/2.JPG", alt: "" },
      { src: "/assets/CDSP2026/hercor2026/3.JPG", alt: "" },
      { src: "/assets/CDSP2026/hercor2026/4.JPG", alt: "" },
      { src: "/assets/CDSP2026/hercor2026/5.JPG", alt: "" },
      { src: "/assets/CDSP2026/hercor2026/6.JPG", alt: "" },
      { src: "/assets/CDSP2026/hercor2026/7.JPG", alt: "" },
      { src: "/assets/CDSP2026/hercor2026/8.JPG", alt: "" },
      { src: "/assets/CDSP2026/hercor2026/9.JPG", alt: "" },
    ],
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
    images: [
      { src: "/assets/CDSP2026/commisionernhs2026/1.JPG", alt: "" },
      { src: "/assets/CDSP2026/commisionernhs2026/2.JPG", alt: "" },
      { src: "/assets/CDSP2026/commisionernhs2026/3.JPG", alt: "" },
      { src: "/assets/CDSP2026/commisionernhs2026/4.JPG", alt: "" },
      { src: "/assets/CDSP2026/commisionernhs2026/5.JPG", alt: "" },
      { src: "/assets/CDSP2026/commisionernhs2026/6.JPG", alt: "" },
      { src: "/assets/CDSP2026/commisionernhs2026/7.JPG", alt: "" },
      { src: "/assets/CDSP2026/commisionernhs2026/8.JPG", alt: "" },
      { src: "/assets/CDSP2026/commisionernhs2026/9.JPG", alt: "" },
    ],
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
    images: [
      { src: "/assets/CDSP2026/marianonhs2026/1.JPG", alt: "" },
      { src: "/assets/CDSP2026/marianonhs2026/2.JPG", alt: "" },
      { src: "/assets/CDSP2026/marianonhs2026/3.JPG", alt: "" },
      { src: "/assets/CDSP2026/marianonhs2026/4.JPG", alt: "" },
      { src: "/assets/CDSP2026/marianonhs2026/5.JPG", alt: "" },
      { src: "/assets/CDSP2026/marianonhs2026/6.JPG", alt: "" },
      { src: "/assets/CDSP2026/marianonhs2026/7.JPG", alt: "" },
      { src: "/assets/CDSP2026/marianonhs2026/8.JPG", alt: "" },
      { src: "/assets/CDSP2026/marianonhs2026/9.JPG", alt: "" },
    ],
    placeholderCount: 3,
  },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

export const MONTH_NAMES = [
  "January","February","March","April","May","June",
  "July","August","September","October","November","December",
];

export const DAY_NAMES = ["Sun","Mon","Tue","Wed","Thu","Fri","Sat"];

export const getOverallSummary = (events: CdspEvent[]) => {
  const totalActivities = events.length;
  const totalParticipants = events.reduce(
    (sum, ev) => sum + ev.participants.reduce((s, g) => s + g.female + g.male, 0),
    0
  );
  const uniqueInstitutions = new Set(events.map((ev) => ev.institution)).size;
  return { totalActivities, totalParticipants, uniqueInstitutions };
};

export const formatEventDateLabel = (dateStr: string): string => {
  if (dateStr.length === 5) {
    const [mm, dd] = dateStr.split("-").map(Number);
    return `${MONTH_NAMES[mm - 1]} ${dd} (yearly)`;
  }
  const [yy, mm, dd] = dateStr.split("-").map(Number);
  return `${MONTH_NAMES[mm - 1]} ${dd}, ${yy}`;
};

export const eventSortKey = (dateStr: string): string =>
  dateStr.length === 5 ? `9999-${dateStr}` : dateStr;

export const totalForEvent = (ev: CdspEvent): number =>
  ev.participants.reduce((sum, g) => sum + g.female + g.male, 0);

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

// ── Drive link → embeddable image URL ───────────────────────────────────────
// Admin pastes a normal Drive share link (e.g.
// "https://drive.google.com/file/d/FILE_ID/view?usp=sharing") into the
// dashboard. That form doesn't work as an <img src>, so pull the file ID out
// and rewrite it to a Drive thumbnail URL, which does. Handles the two link
// shapes Drive commonly hands out: /d/FILE_ID/ and ?id=FILE_ID.

const extractDriveFileId = (url: string): string | null => {
  const pathMatch = url.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (pathMatch) return pathMatch[1];
  const queryMatch = url.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (queryMatch) return queryMatch[1];
  return null;
};

export const driveLinkToEmbedUrl = (url: string): string => {
  const fileId = extractDriveFileId(url);
  if (!fileId) return url;
  return `https://drive.google.com/thumbnail?id=${fileId}&sz=w1000`;
};

// ── API: fetch approved schedules (from Apps Script / Sheets, not Laravel) ────

interface ApiCdspRow {
  institution: string;
  event_date: string;
  time_range: string;
  // The Sheet stores just the checked group labels (no headcounts collected
  // from teachers), e.g. ["Senior High School", "Faculty"] — plain strings,
  // NOT ParticipantGroup objects. Converted below.
  participants: string[];
  topics: string[];
  // Comma-separated Google Drive share links the admin attached from the
  // Master Dashboard. Converted to embeddable thumbnail URLs below.
  photos?: string[];
}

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
      // Convert plain group-label strings back into the ParticipantGroup
      // shape the calendar UI (DayModal, ParticipantsBreakdown, etc.) expects.
      // Headcounts are always 0 here since teachers only check off groups.
      participants: (row.participants || []).map((label) => ({
        label,
        female: 0,
        male: 0,
      })),
      topics: row.topics,
      images: (row.photos || []).map((url) => ({
        src: driveLinkToEmbedUrl(url),
        alt: "",
      })),
      placeholderCount: 3,
    }));
  } catch {
    return [];
  }
}

// ── API: OTP send/verify (Apps Script) ────────────────────────────────────────

export async function sendCdspOtp(email: string): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(CDSP_OTP_URL, {
      method: "POST",
      headers: { "Content-Type": "text/plain;charset=utf-8" },
      body: JSON.stringify({ action: "sendOtp", email, formLabel: "CDSP Schedule Submission" }),
    });
    const data = await res.json();
    return data.success ? { success: true } : { success: false, error: data.error };
  } catch (err) {
    return { success: false, error: (err as Error).message };
  }
}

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

// ── API: submit schedule (to Apps Script → Sheets, not Laravel/Render) ────────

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

// ── Root component (state + logic; rendering delegated to CdspScheduleDesign) ─

export default function CdspSchedule() {
  const navigate = useNavigate();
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

  const allEvents = [...STATIC_EVENTS, ...dbEvents];

  useEffect(() => {
    fetchApprovedCdspSchedules().then((events) => {
      setDbEvents(events);
      setLoadingEvents(false);
    });
  }, []);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 640px)");
    const update = () => setIsMobile(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  const monthEvents = getEventsForMonth(allEvents, year, month);
  const summary = getOverallSummary(allEvents);
  const firstDow = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const cells: (number | null)[] = [
    ...Array(firstDow).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];
  while (cells.length % 7 !== 0) cells.push(null);

  const prevMonth = () => {
    if (month === 1) { setMonth(12); setYear((y) => y - 1); }
    else setMonth((m) => m - 1);
    setSelectedDay(null);
  };

  const nextMonth = () => {
    if (month === 12) { setMonth(1); setYear((y) => y + 1); }
    else setMonth((m) => m + 1);
    setSelectedDay(null);
  };

  const eventsForDay = (day: number) => monthEvents.filter((e) => e.day === day);
  const isToday = (day: number) =>
    day === today.getDate() && month === today.getMonth() + 1 && year === today.getFullYear();

  const handleSubmitted = () => {
    setShowSubmissionModal(false);
    setJustSubmitted(true);
  };

  return (
    <CdspScheduleDesign
      year={year}
      month={month}
      cells={cells}
      allEvents={allEvents}
      monthEvents={monthEvents}
      summary={summary}
      selectedDay={selectedDay}
      lightbox={lightbox}
      summaryModal={summaryModal}
      isMobile={isMobile}
      loadingEvents={loadingEvents}
      showSubmissionModal={showSubmissionModal}
      justSubmitted={justSubmitted}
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
      onNavigateHome={() => navigate("/")}
    />
  );
}