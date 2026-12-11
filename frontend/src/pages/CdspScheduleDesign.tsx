import React, { useState, useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import isEmail from "validator/lib/isEmail";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import type {
  CdspEvent, CdspPhoto, SummaryModalType, SubmitFormState, UnavailableDate, DayBlockInfo,
} from "./CdspSchedulePage";
import {
  MONTH_NAMES, DAY_NAMES, formatEventDateLabel, eventSortKey, totalForEvent,
  getParticipantGroupBreakdown, getInstitutionBreakdown,
  PARTICIPANT_GROUP_OPTIONS, EMPTY_SUBMIT_FORM,
  sendCdspOtp, verifyCdspOtp, submitCdspSchedule,
  CDSP_LIMITS, CDSP_CONTACT_RE, todayYMD,
} from "./CdspSchedulePage";
import Footer from "./Footer";
import { SkeletonCards } from "../components/Skeleton";
import GoogleSignInButton, { GOOGLE_CLIENT_ID } from "../Employers/GoogleSignInButton";
import { verifyEmailWithGoogle } from "../utils/googleVerify";
import PesoNavbar from "../pesolanding/PesoNavbar";

// ── Design tokens ──────────────────────────────────────────────────────────────

const PESO_NAVY = "#1a1d5e";
const PESO_RED  = "#c0151a";
const PESO_GOLD = "#e8a800";
const PESO_GREEN = "#3fae5a";
const PESO_GREY = "#9a9ab0";

// ── Cloudflare Turnstile (same widget/site key as the Jobs form) ───────────────

const TURNSTILE_OPTIONS = { theme: "light", size: "flexible" } as const;
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
// Client-side resend cooldown; the server enforces its own limits too.
const OTP_RESEND_COOLDOWN_SECONDS = 60;

const getThStyle = (isMobile: boolean): React.CSSProperties => ({
  textAlign: "left", padding: isMobile ? "7px 10px" : "8px 12px",
  fontSize: isMobile ? "0.62rem" : "0.66rem", fontWeight: 700, letterSpacing: 0.5,
  textTransform: "uppercase", color: "#94a3b8", whiteSpace: "nowrap",
});
const getThStyleRight = (isMobile: boolean): React.CSSProperties => ({ ...getThStyle(isMobile), textAlign: "right" });
const getTdStyle = (isMobile: boolean): React.CSSProperties => ({
  padding: isMobile ? "7px 10px" : "8px 12px", color: "#5a5a7a", fontSize: isMobile ? "0.8rem" : "0.85rem",
});
const getTdStyleRight = (isMobile: boolean): React.CSSProperties => ({ ...getTdStyle(isMobile), textAlign: "right" });

const inputStyle = (isMobile: boolean): React.CSSProperties => ({
  width: "100%", padding: isMobile ? "11px 14px" : "12px 16px",
  border: "1.5px solid rgba(26,29,94,0.15)", borderRadius: 8,
  fontSize: isMobile ? "1rem" : "0.93rem", color: PESO_NAVY, background: "white",
  fontFamily: "'Source Sans 3', sans-serif", outline: "none", boxSizing: "border-box",
});
const labelStyle: React.CSSProperties = {
  display: "block", fontSize: "0.78rem", fontWeight: 700, color: PESO_NAVY,
  marginBottom: 6, letterSpacing: 0.5,
};

// ── Date helpers ────────────────────────────────────────────────────────────────
// A calendar cell's status relative to "now": past (activity already done) vs
// today-or-future (activity upcoming / ongoing). Compared at day granularity
// so "today" always counts as upcoming/ongoing, never past.

function isPastCellDate(year: number, month: number, day: number): boolean {
  const cellDate = new Date(year, month - 1, day);
  cellDate.setHours(0, 0, 0, 0);
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  return cellDate.getTime() < now.getTime();
}

// ── Shared small components ────────────────────────────────────────────────────

function ScrollableTable({ children, isMobile, minWidth }: { children: React.ReactNode; isMobile: boolean; minWidth: number }) {
  return (
    <div style={{ border: "1.5px solid rgba(26,29,94,0.08)", borderRadius: 10, overflowX: "auto", WebkitOverflowScrolling: "touch" }}>
      <table style={{ width: "100%", minWidth: isMobile ? minWidth : "100%", borderCollapse: "collapse" }}>{children}</table>
    </div>
  );
}

function ScrollHint({ isMobile }: { isMobile: boolean }) {
  if (!isMobile) return null;
  return <p style={{ fontSize: "0.68rem", color: "#94a3b8", fontStyle: "italic", margin: "0 0 6px" }}>← Swipe table to see more →</p>;
}

// ── Breakdown tables ────────────────────────────────────────────────────────────

function ActivitiesBreakdown({ isMobile, events }: { isMobile: boolean; events: CdspEvent[] }) {
  const rows = [...events].sort((a, b) => eventSortKey(b.date).localeCompare(eventSortKey(a.date)));
  const th = getThStyle(isMobile), thR = getThStyleRight(isMobile), td = getTdStyle(isMobile), tdR = getTdStyleRight(isMobile);
  return (
    <>
      <ScrollHint isMobile={isMobile} />
      <ScrollableTable isMobile={isMobile} minWidth={560}>
        <thead><tr style={{ background: "#f4f4f6" }}><th style={th}>Date</th><th style={th}>Institution</th><th style={thR}>Participants</th></tr></thead>
        <tbody>
          {rows.map((ev, i) => (
            <tr key={i} style={{ borderTop: "1px solid rgba(26,29,94,0.06)" }}>
              <td style={{ ...td, color: PESO_NAVY, fontWeight: 600, whiteSpace: "nowrap" }}>{formatEventDateLabel(ev.date)}</td>
              <td style={{ ...td, whiteSpace: isMobile ? "nowrap" : "normal" }}>{ev.institution}</td>
              <td style={{ ...tdR, fontWeight: 700, color: PESO_NAVY, whiteSpace: "nowrap" }}>{totalForEvent(ev)}</td>
            </tr>
          ))}
        </tbody>
      </ScrollableTable>
    </>
  );
}

function ParticipantsBreakdown({ isMobile, events }: { isMobile: boolean; events: CdspEvent[] }) {
  const groupRows = getParticipantGroupBreakdown(events);
  const institutionRows = [...getInstitutionBreakdown(events)].sort((a, b) => b.totalParticipants - a.totalParticipants);
  const totalFemale = groupRows.reduce((s, g) => s + g.female, 0);
  const totalMale = groupRows.reduce((s, g) => s + g.male, 0);
  const grandTotal = totalFemale + totalMale;
  const th = getThStyle(isMobile), thR = getThStyleRight(isMobile), td = getTdStyle(isMobile), tdR = getTdStyleRight(isMobile);
  return (
    <>
      <p style={{ margin: "0 0 8px", fontSize: "0.68rem", fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: PESO_RED }}>By Participant Group</p>
      <ScrollHint isMobile={isMobile} />
      <div style={{ marginBottom: 20 }}>
        <ScrollableTable isMobile={isMobile} minWidth={420}>
          <thead><tr style={{ background: "#f4f4f6" }}><th style={th}>Group</th><th style={thR}>Female</th><th style={thR}>Male</th><th style={thR}>Total</th></tr></thead>
          <tbody>
            {groupRows.map((g, i) => (
              <tr key={i} style={{ borderTop: "1px solid rgba(26,29,94,0.06)" }}>
                <td style={{ ...td, color: PESO_NAVY, fontWeight: 600, whiteSpace: "nowrap" }}>{g.label}</td>
                <td style={{ ...tdR, whiteSpace: "nowrap" }}>{g.female}</td>
                <td style={{ ...tdR, whiteSpace: "nowrap" }}>{g.male}</td>
                <td style={{ ...tdR, fontWeight: 700, color: PESO_NAVY, whiteSpace: "nowrap" }}>{g.female + g.male}</td>
              </tr>
            ))}
            <tr style={{ borderTop: "1.5px solid rgba(26,29,94,0.12)", background: "#fff1f2" }}>
              <td style={{ ...td, color: PESO_RED, fontWeight: 700, whiteSpace: "nowrap" }}>Grand Total</td>
              <td style={{ ...tdR, color: PESO_RED, fontWeight: 800, whiteSpace: "nowrap" }}>{totalFemale}</td>
              <td style={{ ...tdR, color: PESO_RED, fontWeight: 800, whiteSpace: "nowrap" }}>{totalMale}</td>
              <td style={{ ...tdR, color: PESO_RED, fontWeight: 800, whiteSpace: "nowrap" }}>{grandTotal}</td>
            </tr>
          </tbody>
        </ScrollableTable>
      </div>
      <p style={{ margin: "0 0 8px", fontSize: "0.68rem", fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: PESO_RED }}>By Institution</p>
      <ScrollHint isMobile={isMobile} />
      <ScrollableTable isMobile={isMobile} minWidth={480}>
        <thead><tr style={{ background: "#f4f4f6" }}><th style={th}>Institution</th><th style={thR}>Total Participants</th></tr></thead>
        <tbody>
          {institutionRows.map((row, i) => (
            <tr key={i} style={{ borderTop: "1px solid rgba(26,29,94,0.06)" }}>
              <td style={{ ...td, color: PESO_NAVY, fontWeight: 600, whiteSpace: isMobile ? "nowrap" : "normal" }}>{row.institution}</td>
              <td style={{ ...tdR, fontWeight: 700, color: PESO_NAVY, whiteSpace: "nowrap" }}>{row.totalParticipants}</td>
            </tr>
          ))}
        </tbody>
      </ScrollableTable>
    </>
  );
}

function InstitutionsBreakdown({ isMobile, events }: { isMobile: boolean; events: CdspEvent[] }) {
  const rows = getInstitutionBreakdown(events);
  const th = getThStyle(isMobile), thR = getThStyleRight(isMobile), td = getTdStyle(isMobile), tdR = getTdStyleRight(isMobile);
  return (
    <>
      <ScrollHint isMobile={isMobile} />
      <ScrollableTable isMobile={isMobile} minWidth={520}>
        <thead><tr style={{ background: "#f4f4f6" }}><th style={th}>Institution</th><th style={thR}>Visits</th><th style={thR}>Total Participants</th></tr></thead>
        <tbody>
          {rows.map((row, i) => (
            <tr key={i} style={{ borderTop: "1px solid rgba(26,29,94,0.06)" }}>
              <td style={{ ...td, color: PESO_NAVY, fontWeight: 600, whiteSpace: isMobile ? "nowrap" : "normal" }}>{row.institution}</td>
              <td style={{ ...tdR, whiteSpace: "nowrap" }}>{row.visits}</td>
              <td style={{ ...tdR, fontWeight: 700, color: PESO_NAVY, whiteSpace: "nowrap" }}>{row.totalParticipants}</td>
            </tr>
          ))}
        </tbody>
      </ScrollableTable>
    </>
  );
}

// ── Image Lightbox ────────────────────────────────────────────────────────────

function ImageLightbox({ photo, institution, onClose }: { photo: CdspPhoto; institution: string; onClose: () => void }) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return createPortal(
    <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 2000, background: "rgba(10,11,38,0.92)", display: "flex", alignItems: "center", justifyContent: "center", padding: "48px 24px", cursor: "zoom-out" }}>
      <button onClick={(e) => { e.stopPropagation(); onClose(); }} aria-label="Close" style={{ position: "fixed", top: 20, right: 24, width: 42, height: 42, borderRadius: "50%", border: "1.5px solid rgba(255,255,255,0.3)", background: "rgba(255,255,255,0.08)", color: "white", fontSize: "1.3rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 2001 }}>✕</button>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10 }}>
        <img src={photo.src} alt={photo.alt} onClick={(e) => e.stopPropagation()} style={{ maxWidth: "90vw", maxHeight: "82vh", objectFit: "contain", borderRadius: 10, boxShadow: "0 24px 80px rgba(0,0,0,0.5)", cursor: "default", display: "block" }} />
        <span style={{ fontSize: "0.7rem", fontWeight: 800, letterSpacing: 2, textTransform: "uppercase", color: PESO_GOLD, textAlign: "center" }}>{institution}</span>
      </div>
    </div>,
    document.body
  );
}

// ── Day Detail Modal ──────────────────────────────────────────────────────────

function DayModal({ day, month, year, events, onClose, onOpenLightbox, isMobile }: {
  day: number; month: number; year: number; events: (CdspEvent & { day: number })[];
  onClose: () => void; onOpenLightbox: (photo: CdspPhoto, institution: string) => void; isMobile: boolean;
}) {
  return (
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 1000, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(3px)" }} />
      <div style={{ position: "fixed", inset: 0, zIndex: 1001, display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? 10 : 16 }}>
        <div style={{ background: "white", borderRadius: 16, width: "100%", maxWidth: 460, boxShadow: "0 24px 64px rgba(0,0,0,0.2)", overflow: "hidden", animation: "modalIn 0.2s ease", maxHeight: "85vh", display: "flex", flexDirection: "column" }}>
          <div style={{ background: PESO_NAVY, padding: isMobile ? "14px 16px" : "18px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
            <div>
              <p style={{ color: PESO_GOLD, fontSize: "0.68rem", fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", margin: "0 0 3px" }}>CDSP Activity</p>
              <h2 style={{ fontFamily: "'Playfair Display', serif", color: "white", fontSize: "1.2rem", margin: 0 }}>{MONTH_NAMES[month - 1]} {day}, {year}</h2>
            </div>
            <button onClick={onClose} aria-label="Close" style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.3)", borderRadius: "50%", width: 32, height: 32, color: "white", cursor: "pointer", fontSize: "1rem", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>✕</button>
          </div>
          <div style={{ overflowY: "auto", flex: 1, padding: isMobile ? "16px 14px" : "20px 24px" }}>
            {events.map((ev, i) => {
              const evFemale = ev.participants.reduce((sum, g) => sum + g.female, 0);
              const evMale = ev.participants.reduce((sum, g) => sum + g.male, 0);
              return (
              <div key={i} style={{ paddingBottom: i === events.length - 1 ? 0 : 20, marginBottom: i === events.length - 1 ? 0 : 20, borderBottom: i === events.length - 1 ? "none" : "1.5px solid rgba(26,29,94,0.08)" }}>
                {ev.status === "cancelled" && (
                  <div style={{ background: "rgba(154,154,176,0.15)", border: "1.5px solid rgba(154,154,176,0.4)", borderRadius: 8, padding: "10px 14px", marginBottom: 14, color: "#5a5a7a", fontSize: "0.82rem", fontWeight: 700, lineHeight: 1.5 }}>
                    🚫 This activity has been cancelled by PESO Capiz.
                  </div>
                )}
                <h3 style={{ fontFamily: "'Playfair Display', serif", color: ev.status === "cancelled" ? PESO_GREY : PESO_NAVY, fontSize: "1.1rem", margin: "0 0 14px", lineHeight: 1.3, textDecoration: ev.status === "cancelled" ? "line-through" : "none" }}>{ev.institution}</h3>
                <div style={{ display: "flex", gap: 10, alignItems: "flex-start", marginBottom: 16 }}>
                  <span style={{ fontSize: "1rem" }}>🕐</span>
                  <div>
                    <p style={{ margin: 0, fontSize: "0.68rem", fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: PESO_RED }}>Time</p>
                    <p style={{ margin: "2px 0 0", fontSize: "0.88rem", color: "#5a5a7a" }}>{ev.time}</p>
                  </div>
                </div>
                <p style={{ margin: "0 0 8px", fontSize: "0.68rem", fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: PESO_RED }}>Participants</p>
                <ScrollHint isMobile={isMobile} />
                <div style={{ marginBottom: 16 }}>
                  <ScrollableTable isMobile={isMobile} minWidth={380}>
                    <thead><tr style={{ background: "#f4f4f6" }}><th style={getThStyle(isMobile)}>Group</th><th style={getThStyleRight(isMobile)}>Female</th><th style={getThStyleRight(isMobile)}>Male</th><th style={getThStyleRight(isMobile)}>Total</th></tr></thead>
                    <tbody>
                      {ev.participants.map((group, gi) => (
                        <tr key={gi} style={{ borderTop: "1px solid rgba(26,29,94,0.06)" }}>
                          <td style={{ ...getTdStyle(isMobile), color: PESO_NAVY, fontWeight: 600, whiteSpace: "nowrap" }}>{group.label}</td>
                          <td style={{ ...getTdStyleRight(isMobile), whiteSpace: "nowrap" }}>{group.female}</td>
                          <td style={{ ...getTdStyleRight(isMobile), whiteSpace: "nowrap" }}>{group.male}</td>
                          <td style={{ ...getTdStyleRight(isMobile), fontWeight: 700, whiteSpace: "nowrap" }}>{group.female + group.male}</td>
                        </tr>
                      ))}
                      <tr style={{ borderTop: "1.5px solid rgba(26,29,94,0.12)", background: "#fff1f2" }}>
                        <td style={{ ...getTdStyle(isMobile), color: PESO_RED, fontWeight: 700, whiteSpace: "nowrap" }}>Grand Total</td>
                        <td style={{ ...getTdStyleRight(isMobile), color: PESO_RED, fontWeight: 800, whiteSpace: "nowrap" }}>{evFemale}</td>
                        <td style={{ ...getTdStyleRight(isMobile), color: PESO_RED, fontWeight: 800, whiteSpace: "nowrap" }}>{evMale}</td>
                        <td style={{ ...getTdStyleRight(isMobile), color: PESO_RED, fontWeight: 800, whiteSpace: "nowrap" }}>{evFemale + evMale}</td>
                      </tr>
                    </tbody>
                  </ScrollableTable>
                </div>
                <p style={{ margin: "0 0 8px", fontSize: "0.68rem", fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: PESO_RED }}>Topics Requested</p>
                <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4, marginBottom: 16 }}>
                  {ev.topics.map((topic, idx) => <li key={idx} style={{ fontSize: "0.88rem", color: "#5a5a7a", lineHeight: 1.5 }}>{topic}</li>)}
                </ul>
                <p style={{ margin: "0 0 8px", fontSize: "0.68rem", fontWeight: 700, letterSpacing: 1.5, textTransform: "uppercase", color: PESO_RED }}>Photos</p>
                {ev.images.length > 0 ? (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                    {ev.images.map((photo, pi) => (
                      <div key={pi} onClick={() => onOpenLightbox(photo, ev.institution)} style={{ aspectRatio: "4/3", borderRadius: 8, overflow: "hidden", cursor: "zoom-in", border: "1px solid rgba(26,29,94,0.08)" }}>
                        <img src={photo.src} alt={photo.alt} style={{ width: "100%", height: "100%", objectFit: "cover", display: "block" }} />
                      </div>
                    ))}
                  </div>
                ) : (
                  <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 8 }}>
                    {Array.from({ length: ev.placeholderCount }).map((_, pi) => (
                      <div key={pi} style={{ aspectRatio: "4/3", borderRadius: 8, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 4, background: "rgba(26,29,94,0.03)", border: "1.5px dashed rgba(26,29,94,0.14)" }}>
                        <span style={{ fontSize: "1.1rem", opacity: 0.3 }}>🖼️</span>
                        <span style={{ fontSize: "0.55rem", fontWeight: 700, color: "#9a9ab0", letterSpacing: 0.3, textAlign: "center", padding: "0 4px" }}>Photo coming soon</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}

// ── Summary Detail Modal ───────────────────────────────────────────────────────

function SummaryModal({ type, onClose, isMobile, events }: { type: SummaryModalType; onClose: () => void; isMobile: boolean; events: CdspEvent[] }) {
  React.useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  const titles: Record<SummaryModalType, string> = { activities: "CDSP Activities Conducted", participants: "Total Participants Reached", institutions: "Institutions Visited" };
  const subtitles: Record<SummaryModalType, string> = { activities: "Every scheduled activity, most recent first.", participants: "Broken down by participant group and by institution.", institutions: "Every institution visited, with visit count and reach." };

  return createPortal(
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 1500, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(3px)" }} />
      <div style={{ position: "fixed", inset: 0, zIndex: 1501, display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? 10 : 16 }}>
        <div style={{ background: "white", borderRadius: 16, width: "100%", maxWidth: 560, boxShadow: "0 24px 64px rgba(0,0,0,0.2)", overflow: "hidden", animation: "modalIn 0.2s ease", maxHeight: "85vh", display: "flex", flexDirection: "column" }}>
          <div style={{ background: PESO_NAVY, padding: isMobile ? "14px 16px" : "18px 24px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
            <div>
              <p style={{ color: PESO_GOLD, fontSize: "0.68rem", fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", margin: "0 0 3px" }}>Summary Breakdown</p>
              <h2 style={{ fontFamily: "'Playfair Display', serif", color: "white", fontSize: isMobile ? "1.05rem" : "1.2rem", margin: 0 }}>{titles[type]}</h2>
            </div>
            <button onClick={onClose} aria-label="Close" style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.3)", borderRadius: "50%", width: 32, height: 32, color: "white", cursor: "pointer", fontSize: "1rem", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>✕</button>
          </div>
          <div style={{ overflowY: "auto", flex: 1, padding: isMobile ? "16px 14px" : "20px 24px" }}>
            <p style={{ margin: "0 0 16px", fontSize: "0.85rem", color: "#5a5a7a", lineHeight: 1.5 }}>{subtitles[type]}</p>
            {type === "activities" && <ActivitiesBreakdown isMobile={isMobile} events={events} />}
            {type === "participants" && <ParticipantsBreakdown isMobile={isMobile} events={events} />}
            {type === "institutions" && <InstitutionsBreakdown isMobile={isMobile} events={events} />}
          </div>
        </div>
      </div>
    </>,
    document.body
  );
}

// ── Teacher Submission Modal (form + OTP) ──────────────────────────────────────

function CdspSubmissionModal({ onClose, onSubmitted, isMobile, isDateUnavailable }: {
  onClose: () => void;
  onSubmitted: () => void;
  isMobile: boolean;
  // Checks a "YYYY-MM-DD" + the typed time range against the admin-blocked
  // dates fetched by CdspSchedulePage.tsx. A full-day block always applies;
  // an AM/PM block only applies if the typed time falls in that period.
  // Returns the admin's reason if blocked, else null.
  isDateUnavailable: (dateStr: string, timeRange: string) => string | null;
}) {
  const [form, setForm] = useState<SubmitFormState>(EMPTY_SUBMIT_FORM);
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState("");
  const [otpSending, setOtpSending] = useState(false);
  const [otpVerifying, setOtpVerifying] = useState(false);
  const [otpError, setOtpError] = useState<string | null>(null);
  const [verified, setVerified] = useState(false);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [byGoogle, setByGoogle] = useState(false);   // verified with "Continue with Google"
  const [gBusy, setGBusy] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Cloudflare Turnstile: the token is single-use, so it is cleared and the
  // widget reset after every send attempt (a fresh token is issued automatically).
  const [cfToken, setCfToken] = useState("");
  const tsRef = useRef<TurnstileInstance>(null);
  // Seconds left before "Resend code" is allowed again.
  const [cooldown, setCooldown] = useState(0);

  // Backend/network failure only — validation errors live in fieldErrors below.
  const [submitError, setSubmitError] = useState<string | null>(null);
  // Field-level validation errors, keyed by the field they belong to, so each
  // one renders right under the input that caused it instead of one big
  // banner the person has to cross-reference against the form.
  const [fieldErrors, setFieldErrors] = useState<{
    institution?: string; date?: string; time?: string;
    name?: string; contact?: string; email?: string;
    participants?: string; topics?: string;
  }>({});

  const update = (patch: Partial<SubmitFormState>) => setForm((prev) => ({ ...prev, ...patch }));

  // Counts the resend cooldown down once per second.
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(id);
  }, [cooldown]);

  // Recomputed on every render — it depends on both the picked date and the
  // typed time (an AM block only matters if the time is actually in the AM).
  const blockedReason = form.event_date ? isDateUnavailable(form.event_date, form.time_range) : null;

  // Participants are now just a list of selected group labels (no headcounts).
  const toggleParticipantGroup = (label: string) => {
    setForm((prev) => {
      const already = prev.participants.includes(label);
      return {
        ...prev,
        participants: already
          ? prev.participants.filter((l) => l !== label)
          : [...prev.participants, label],
      };
    });
  };

  const addTopic = () => update({ topics: [...form.topics, ""] });
  const removeTopic = (i: number) => update({ topics: form.topics.filter((_, idx) => idx !== i) });
  const updateTopic = (i: number, value: string) => update({ topics: form.topics.map((t, idx) => (idx === i ? value : t)) });

  const emailValid = isEmail(form.teacher_email.trim());
  const canSendCode = emailValid && !!cfToken && !otpSending;

  const handleSendOtp = async () => {
    if (!emailValid) { setOtpError("Please enter a valid email first."); return; }
    if (!cfToken) { setOtpError("Please wait for the security check to finish."); return; }
    if (cooldown > 0) return;

    const tokenToUse = cfToken;
    setOtpSending(true); setOtpError(null);
    // Tokens are single-use: clear it and reset the widget right away.
    setCfToken("");
    tsRef.current?.reset();

    const result = await sendCdspOtp(form.teacher_email.trim(), tokenToUse);
    setOtpSending(false);
    if (result.success) {
      setOtpSent(true);
      setCooldown(OTP_RESEND_COOLDOWN_SECONDS);
    } else {
      setOtpError(result.error || "Failed to send verification code.");
    }
  };

  const handleVerifyOtp = async () => {
    if (!otpCode.trim()) { setOtpError("Please enter the code sent to your email."); return; }
    setOtpVerifying(true); setOtpError(null);
    const result = await verifyCdspOtp(form.teacher_email.trim(), otpCode.trim());
    setOtpVerifying(false);
    if (result.success && result.token) { setVerified(true); setVerificationToken(result.token); }
    else setOtpError(result.error || "Incorrect or expired code.");
  };

  // "Continue with Google": Google proves the email; the server answers like a correct code.
  const handleGoogle = async (credential: string) => {
    setGBusy(true); setOtpError(null);
    const r = await verifyEmailWithGoogle(credential, "cdsp");
    setGBusy(false);
    if (!r.success || !r.token || !r.email) { setOtpError(r.error || "Google sign-in failed. Please try again."); return; }
    const gName = [r.firstName, r.lastName].filter(Boolean).join(" ");
    setForm(prev => ({ ...prev, teacher_email: r.email!, teacher_name: prev.teacher_name || gName }));
    setVerified(true); setVerificationToken(r.token); setByGoogle(true);
  };

  const handleChangeEmail = () => {
    // "Not you? / Change" after verifying: the previous person's details must not stay on a shared computer.
    if (verified) setForm(prev => ({ ...prev, teacher_email: "", teacher_name: "", teacher_position: "", teacher_contact: "" }));
    setOtpSent(false); setOtpCode(""); setVerified(false); setVerificationToken(null); setOtpError(null);
    setCooldown(0); setCfToken(""); setByGoogle(false);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError(null);

    const errors: typeof fieldErrors = {};
    if (!form.institution.trim()) errors.institution = "Please enter the institution.";
    if (!form.event_date) errors.date = "Please pick a date.";
    else if (form.event_date < todayYMD()) errors.date = "Please pick today or a later date.";
    else if (blockedReason) errors.date = `PESO is unavailable at this date/time — ${blockedReason}. Please choose another date or time.`;
    if (!form.time_range.trim()) errors.time = "Please enter a time range.";
    if (!form.teacher_name.trim()) errors.name = "Please enter your name.";
    if (!form.teacher_contact.trim()) errors.contact = "Please enter a contact number.";
    else if (!CDSP_CONTACT_RE.test(form.teacher_contact.trim())) errors.contact = "Please enter a valid contact number (digits, +, spaces, dashes or brackets only).";
    if (!verified || !verificationToken) errors.email = "Please verify your email before submitting.";
    if (form.participants.length === 0) errors.participants = "Please select at least one participant group.";
    if (form.topics.filter((t) => t.trim()).length === 0) errors.topics = "Please add at least one topic.";

    setFieldErrors(errors);
    if (Object.keys(errors).length > 0) return;

    setSubmitting(true);
    const result = await submitCdspSchedule(form, verificationToken!);
    setSubmitting(false);

    if (result.success) onSubmitted();
    else setSubmitError(result.error || "Something went wrong. Please try again.");
  };

  const input = inputStyle(isMobile);
  const fieldErrorStyle: React.CSSProperties = {
    margin: "6px 0 0", fontSize: "0.76rem", fontWeight: 600, color: PESO_RED, lineHeight: 1.4,
  };
  const errStyle = (hasErr: boolean): React.CSSProperties =>
    hasErr ? { border: `1.5px solid ${PESO_RED}`, background: "rgba(192,21,26,0.04)" } : {};

  return createPortal(
    <>
      <div onClick={onClose} style={{ position: "fixed", inset: 0, zIndex: 1800, background: "rgba(0,0,0,0.45)", backdropFilter: "blur(3px)" }} />
      <div style={{ position: "fixed", inset: 0, zIndex: 1801, display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? 10 : 16 }}>
        <div style={{ background: "white", borderRadius: 16, width: "100%", maxWidth: 560, boxShadow: "0 24px 64px rgba(0,0,0,0.2)", overflow: "hidden", maxHeight: "90vh", display: "flex", flexDirection: "column" }}>
          <div style={{ background: PESO_RED, padding: isMobile ? "16px 18px" : "20px 28px", display: "flex", alignItems: "center", justifyContent: "space-between", flexShrink: 0 }}>
            <div>
              <p style={{ color: PESO_GOLD, fontSize: "0.68rem", fontWeight: 700, letterSpacing: 2, textTransform: "uppercase", margin: "0 0 3px" }}>Submit a Request</p>
              <h2 style={{ fontFamily: "'Playfair Display', serif", color: "white", fontSize: "1.15rem", margin: 0 }}>Request a CDSP Activity</h2>
            </div>
            <button onClick={onClose} aria-label="Close" style={{ background: "rgba(255,255,255,0.15)", border: "1px solid rgba(255,255,255,0.3)", borderRadius: "50%", width: 32, height: 32, color: "white", cursor: "pointer", fontSize: "1rem", display: "flex", alignItems: "center", justifyContent: "center", flexShrink: 0 }}>✕</button>
          </div>

          <form onSubmit={handleSubmit} style={{ overflowY: "auto", padding: isMobile ? "18px" : "26px 28px", display: "flex", flexDirection: "column", gap: 16 }}>
            {/* Only real submit (network/backend) failures show here now. */}
            {submitError && (
              <div style={{ background: "rgba(192,21,26,0.08)", border: "1.5px solid rgba(192,21,26,0.25)", borderRadius: 8, padding: "12px 16px", color: PESO_RED, fontSize: "0.85rem", fontWeight: 600 }}>{submitError}</div>
            )}

            <div>
              <label style={labelStyle}>Institution *</label>
              <input
                type="text"
                value={form.institution}
                maxLength={CDSP_LIMITS.institution}
                onChange={(e) => update({ institution: e.target.value })}
                placeholder="e.g. Bungsuan National High School, Dumarao, Capiz"
                style={{ ...input, ...errStyle(!!fieldErrors.institution) }}
              />
              {fieldErrors.institution && <p style={fieldErrorStyle}>⚠️ {fieldErrors.institution}</p>}
            </div>

            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 160px" }}>
                <label style={labelStyle}>Date *</label>
                <input
                  type="date"
                  value={form.event_date}
                  min={todayYMD()}
                  onChange={(e) => update({ event_date: e.target.value })}
                  style={{ ...input, ...errStyle(!!blockedReason || !!fieldErrors.date) }}
                />
                {(fieldErrors.date || blockedReason) && (
                  <p style={fieldErrorStyle}>
                    ⚠️ {fieldErrors.date || `PESO is unavailable at this date/time — ${blockedReason}. Please choose another date or time.`}
                  </p>
                )}
              </div>
              <div style={{ flex: "1 1 200px" }}>
                <label style={labelStyle}>Time *</label>
                <input
                  type="text"
                  value={form.time_range}
                  maxLength={CDSP_LIMITS.time}
                  onChange={(e) => update({ time_range: e.target.value })}
                  placeholder="8:00 a.m. – 11:00 a.m."
                  style={{ ...input, ...errStyle(!!fieldErrors.time) }}
                />
                {fieldErrors.time && <p style={fieldErrorStyle}>⚠️ {fieldErrors.time}</p>}
              </div>
            </div>

            <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
              <div style={{ flex: "1 1 200px" }}>
                <label style={labelStyle}>Your Name *</label>
                <input
                  type="text"
                  value={form.teacher_name}
                  maxLength={CDSP_LIMITS.name}
                  onChange={(e) => update({ teacher_name: e.target.value })}
                  placeholder="Juan dela Cruz"
                  style={{ ...input, ...errStyle(!!fieldErrors.name) }}
                />
                {fieldErrors.name && <p style={fieldErrorStyle}>⚠️ {fieldErrors.name}</p>}
              </div>
              <div style={{ flex: "1 1 200px" }}>
                <label style={labelStyle}>Position (optional)</label>
                <input type="text" value={form.teacher_position} maxLength={CDSP_LIMITS.position} onChange={(e) => update({ teacher_position: e.target.value })} placeholder="e.g. Guidance Counselor" style={input} />
              </div>
            </div>

            <div>
              <label style={labelStyle}>Contact Number *</label>
              <input
                type="text"
                value={form.teacher_contact}
                maxLength={CDSP_LIMITS.contact}
                onChange={(e) => update({ teacher_contact: e.target.value })}
                placeholder="09XXXXXXXXX"
                style={{ ...input, ...errStyle(!!fieldErrors.contact) }}
              />
              {fieldErrors.contact && <p style={fieldErrorStyle}>⚠️ {fieldErrors.contact}</p>}
            </div>

            {/* Email + Turnstile + OTP */}
            <div>
              <label style={labelStyle}>Email Address *</label>
              {verified ? (
                <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, padding: "10px 14px", borderRadius: 8, border: "1.5px solid rgba(63,174,90,0.35)", background: "rgba(63,174,90,0.06)" }}>
                  <span style={{ minWidth: 0, overflow: "hidden" }}>
                    {byGoogle && <span style={{ display: "block", color: "#9a9ab0", fontSize: "0.72rem", fontWeight: 700 }}>Registering as (verified by Google)</span>}
                    <span style={{ display: "block", color: "#2f8a48", fontWeight: 700, fontSize: "0.92rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>✓ {form.teacher_email.trim()}</span>
                  </span>
                  <button type="button" onClick={handleChangeEmail} style={{ background: "transparent", border: "none", color: PESO_RED, fontWeight: 700, fontSize: "0.82rem", cursor: "pointer", flexShrink: 0 }}>{byGoogle ? "Not you? Use a different email" : "Change"}</button>
                </div>
              ) : (
                <>
                  {GOOGLE_CLIENT_ID && !otpSent && (
                    <div style={{ marginBottom: 12 }}>
                      <GoogleSignInButton text="continue_with" disabled={gBusy || otpSending} onCredential={c => void handleGoogle(c)} />
                      <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#9a9ab0", fontSize: "0.76rem", margin: "12px 0 0" }}>
                        <span style={{ flex: 1, height: 1, background: "rgba(26,29,94,0.12)" }} />
                        or verify with an email code
                        <span style={{ flex: 1, height: 1, background: "rgba(26,29,94,0.12)" }} />
                      </div>
                    </div>
                  )}
                  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                    <input
                      type="email"
                      value={form.teacher_email}
                      onChange={(e) => update({ teacher_email: e.target.value })}
                      placeholder="juandelacruz@gmail.com"
                      disabled={otpSent}
                      style={{ ...input, flex: "1 1 180px", opacity: otpSent ? 0.7 : 1, ...errStyle(!!fieldErrors.email && !otpSent) }}
                    />
                    {!otpSent && (
                      <button type="button" onClick={handleSendOtp} disabled={!canSendCode}
                        style={{ flex: "0 0 auto", background: !canSendCode ? "#ccc" : PESO_RED, color: "white", border: "none", padding: "0 18px", borderRadius: 8, fontWeight: 700, fontSize: "0.85rem", cursor: !canSendCode ? "not-allowed" : "pointer" }}>
                        {otpSending ? "Sending…" : "Send Code"}
                      </button>
                    )}
                  </div>

                  {/* Cloudflare Turnstile security check (needed for Send Code and Resend). */}
                  <div style={{ marginTop: 10, maxWidth: "100%", overflow: "hidden" }}>
                    {TURNSTILE_SITE_KEY ? (
                      <Turnstile
                        ref={tsRef}
                        siteKey={TURNSTILE_SITE_KEY}
                        options={TURNSTILE_OPTIONS}
                        onSuccess={setCfToken}
                        onExpire={() => setCfToken("")}
                        onError={() => setCfToken("")}
                      />
                    ) : (
                      <p style={{ color: PESO_RED, fontSize: "0.78rem", margin: 0 }}>
                        ⚠️ Security check is not configured. Please contact PESO Capiz.
                      </p>
                    )}
                    {TURNSTILE_SITE_KEY && emailValid && !cfToken && !otpSending && (
                      <p style={{ color: PESO_GREY, fontSize: "0.76rem", margin: "6px 0 0" }}>
                        Running security check…
                      </p>
                    )}
                  </div>

                  {otpSent && (
                    <div style={{ marginTop: 10 }}>
                      <p style={{ color: "#9a9ab0", fontSize: "0.8rem", margin: "0 0 8px" }}>Code sent to <strong style={{ color: PESO_NAVY }}>{form.teacher_email.trim()}</strong>. Check your inbox and spam folder.</p>
                      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                        <input value={otpCode} onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code" style={{ ...input, flex: "1 1 140px", letterSpacing: 4, fontWeight: 700, textAlign: "center" }} />
                        <button type="button" onClick={handleVerifyOtp} disabled={otpCode.length !== 6 || otpVerifying}
                          style={{ flex: "0 0 auto", background: otpCode.length !== 6 ? "#ccc" : PESO_NAVY, color: "white", border: "none", padding: "0 18px", borderRadius: 8, fontWeight: 700, fontSize: "0.85rem", cursor: otpCode.length !== 6 ? "not-allowed" : "pointer" }}>
                          {otpVerifying ? "Verifying…" : "Verify"}
                        </button>
                      </div>
                      <button type="button" onClick={handleSendOtp} disabled={cooldown > 0 || !cfToken || otpSending || otpVerifying}
                        style={{ background: "transparent", border: "none", color: cooldown > 0 || !cfToken ? PESO_GREY : PESO_RED, fontSize: "0.78rem", fontWeight: 700, cursor: cooldown > 0 || !cfToken ? "default" : "pointer", padding: "6px 0 0" }}>
                        {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
                      </button>
                    </div>
                  )}
                  {/* OTP-specific errors (send/verify failures) stay right here, next to the OTP controls. */}
                  {otpError && <p style={fieldErrorStyle}>⚠️ {otpError}</p>}
                  {!otpError && fieldErrors.email && <p style={fieldErrorStyle}>⚠️ {fieldErrors.email}</p>}
                </>
              )}
            </div>

            {/* Participant groups */}
            <div>
              <label style={labelStyle}>Participants *</label>
              <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                {PARTICIPANT_GROUP_OPTIONS.map((opt) => {
                  const checked = form.participants.includes(opt);
                  return (
                    <label
                      key={opt}
                      style={{
                        display: "flex", alignItems: "center", gap: 10,
                        padding: "10px 14px", borderRadius: 8, cursor: "pointer",
                        border: `1.5px solid ${
                          fieldErrors.participants ? PESO_RED : checked ? PESO_NAVY : "rgba(26,29,94,0.15)"
                        }`,
                        background: checked ? "rgba(26,29,94,0.05)" : "white",
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleParticipantGroup(opt)}
                        style={{ width: 16, height: 16, accentColor: PESO_NAVY, cursor: "pointer" }}
                      />
                      <span style={{ fontSize: "0.9rem", fontWeight: 600, color: PESO_NAVY }}>{opt}</span>
                    </label>
                  );
                })}
              </div>
              {fieldErrors.participants && <p style={fieldErrorStyle}>⚠️ {fieldErrors.participants}</p>}
            </div>

            {/* Topics */}
            <div>
              <label style={labelStyle}>Topics Requested *</label>
              {form.topics.map((topic, i) => (
                <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
                  <input
                    type="text"
                    value={topic}
                    maxLength={CDSP_LIMITS.topic}
                    onChange={(e) => updateTopic(i, e.target.value)}
                    placeholder="e.g. Programs and Core Services of PESO"
                    style={{ ...input, ...errStyle(!!fieldErrors.topics) }}
                  />
                  {form.topics.length > 1 && (
                    <button type="button" onClick={() => removeTopic(i)} style={{ background: "transparent", border: "none", color: PESO_RED, cursor: "pointer", fontSize: "1.1rem", padding: "0 6px" }}>✕</button>
                  )}
                </div>
              ))}
              {form.topics.length < CDSP_LIMITS.topics && <button type="button" onClick={addTopic} style={{ background: "transparent", border: `1.5px dashed ${PESO_NAVY}`, color: PESO_NAVY, borderRadius: 8, padding: "8px 14px", fontSize: "0.82rem", fontWeight: 700, cursor: "pointer" }}>+ Add another topic</button>}
              {fieldErrors.topics && <p style={fieldErrorStyle}>⚠️ {fieldErrors.topics}</p>}
            </div>

            <button type="submit" disabled={submitting || !!blockedReason}
              style={{ background: submitting || blockedReason ? "#aaa" : PESO_RED, color: "white", border: "none", borderRadius: 8, padding: "13px 24px", fontSize: "0.95rem", fontWeight: 700, cursor: submitting || blockedReason ? "not-allowed" : "pointer" }}>
              {submitting ? "Submitting…" : blockedReason ? "Unavailable at this date/time" : "Submit for Approval"}
            </button>
          </form>
        </div>
      </div>
    </>,
    document.body
  );
}

// ── Success toast for after submission ────────────────────────────────────────

function SubmittedNotice({ onDismiss }: { onDismiss: () => void }) {
  return (
    <div style={{ background: "rgba(63,174,90,0.08)", border: "1.5px solid rgba(63,174,90,0.3)", borderRadius: 10, padding: "14px 18px", marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
      <p style={{ margin: 0, color: "#2f8a48", fontWeight: 600, fontSize: "0.88rem" }}>
        ✓ Submitted! Your CDSP schedule is now awaiting admin approval. You'll be notified by email.
      </p>
      <button onClick={onDismiss} style={{ background: "transparent", border: "none", color: "#2f8a48", cursor: "pointer", fontSize: "1rem" }}>✕</button>
    </div>
  );
}

// ── Calendar legend ─────────────────────────────────────────────────────────────
// Explains what the colored dots/badges on the calendar mean: red = the
// activity's date has already passed (completed), green = today or a future
// date (upcoming / ongoing), grey = PESO has blocked that date — either the
// whole day or half of it (a split-color cell shows which half).

function CalendarLegend({ isMobile }: { isMobile: boolean }) {
  const itemStyle: React.CSSProperties = {
    display: "inline-flex", alignItems: "center", gap: 6,
    fontSize: isMobile ? "0.68rem" : "0.72rem", fontWeight: 600, color: "#5a5a7a",
  };
  const dotStyle = (color: string): React.CSSProperties => ({
    display: "inline-block", width: isMobile ? 7 : 8, height: isMobile ? 7 : 8,
    borderRadius: "50%", background: color, flexShrink: 0,
  });
  return (
    <div style={{ display: "flex", gap: isMobile ? 14 : 20, flexWrap: "wrap", padding: isMobile ? "8px 10px" : "10px 12px", background: "#f4f4f6", borderBottom: "1px solid #e2e8f0" }}>
      <span style={itemStyle}><span style={dotStyle(PESO_RED)} /> Completed</span>
      <span style={itemStyle}><span style={dotStyle(PESO_GREEN)} /> Upcoming / Today</span>
      <span style={itemStyle}><span style={dotStyle(PESO_GREY)} /> Unavailable / Cancelled</span>
    </div>
  );
}

// ── Root design ────────────────────────────────────────────────────────────────

interface CdspScheduleDesignProps {
  year: number;
  month: number;
  cells: (number | null)[];
  allEvents: CdspEvent[];
  monthEvents: (CdspEvent & { day: number })[];
  summary: { totalActivities: number; totalParticipants: number; uniqueInstitutions: number };
  selectedDay: number | null;
  lightbox: { photo: CdspPhoto; institution: string } | null;
  summaryModal: SummaryModalType | null;
  isMobile: boolean;
  loadingEvents: boolean;
  loadError: boolean;
  onRetryLoad: () => void;
  showSubmissionModal: boolean;
  justSubmitted: boolean;
  // Admin-blocked ("unavailable") dates — now AM/PM aware.
  unavailableDates: UnavailableDate[];
  monthUnavailableDates: (UnavailableDate & { day: number })[];
  loadingUnavailableDates: boolean;
  isDayUnavailable: (day: number) => DayBlockInfo;
  isDateStringUnavailable: (dateStr: string, timeRange: string) => string | null;
  onPrevMonth: () => void;
  onNextMonth: () => void;
  onSelectDay: (day: number | null) => void;
  onOpenLightbox: (photo: CdspPhoto, institution: string) => void;
  onCloseLightbox: () => void;
  onOpenSummaryModal: (type: SummaryModalType) => void;
  onCloseSummaryModal: () => void;
  onOpenSubmissionModal: () => void;
  onCloseSubmissionModal: () => void;
  onSubmitted: () => void;
  onDismissJustSubmitted: () => void;
  eventsForDay: (day: number) => (CdspEvent & { day: number })[];
  isToday: (day: number) => boolean;
}

export default function CdspScheduleDesign({
  year, month, cells, allEvents, summary, selectedDay, lightbox, summaryModal,
  isMobile, loadingEvents, loadError, onRetryLoad, showSubmissionModal, justSubmitted,
  isDayUnavailable, isDateStringUnavailable,
  onPrevMonth, onNextMonth, onSelectDay, onOpenLightbox, onCloseLightbox,
  onOpenSummaryModal, onCloseSummaryModal, onOpenSubmissionModal, onCloseSubmissionModal,
  onSubmitted, onDismissJustSubmitted, eventsForDay, isToday,
}: CdspScheduleDesignProps) {

  const summaryCardStyle: React.CSSProperties = {
    background: "white", borderRadius: 12, border: "1.5px solid rgba(26,29,94,0.08)",
    boxShadow: "0 2px 10px rgba(0,0,0,0.04)", padding: isMobile ? "14px 14px" : "18px 20px",
    cursor: "pointer", textAlign: "left", width: "100%", transition: "box-shadow 0.15s, transform 0.15s, border-color 0.15s",
  };
  const onSummaryHoverEnter = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.boxShadow = "0 6px 18px rgba(26,29,94,0.12)";
    e.currentTarget.style.transform = "translateY(-2px)";
  };
  const onSummaryHoverLeave = (e: React.MouseEvent<HTMLButtonElement>) => {
    e.currentTarget.style.boxShadow = "0 2px 10px rgba(0,0,0,0.04)";
    e.currentTarget.style.transform = "translateY(0)";
  };

  return (
    <>
      <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Source+Sans+3:wght@300;400;600;700&display=swap" rel="stylesheet" />
      <style>{`@keyframes modalIn { from { opacity: 0; transform: scale(0.96) translateY(8px); } to { opacity: 1; transform: scale(1) translateY(0); } }`}</style>

      <div style={{ minHeight: "100vh", background: "#f4f4f6", fontFamily: "'Source Sans 3', sans-serif" }}>
        {/* Shared site navbar (position: fixed, 58px tall — hero below is padded to clear it). */}
        <PesoNavbar />

        {/* Hero top padding includes +58px to clear the fixed navbar. */}
        <div style={{ background: PESO_NAVY, padding: isMobile ? "90px 20px 28px" : "106px 32px 40px", borderBottom: `4px solid ${PESO_GOLD}` }}>
          <div style={{ maxWidth: 1100, margin: "0 auto" }}>
            <p style={{ color: PESO_GOLD, fontSize: "0.72rem", fontWeight: 700, letterSpacing: 3, textTransform: "uppercase", margin: "0 0 8px" }}>Career Development Support Program</p>
            <h1 style={{ fontFamily: "'Playfair Display', serif", color: "white", fontSize: isMobile ? "1.8rem" : "clamp(1.8rem, 3.5vw, 2.8rem)", margin: "0 0 10px", lineHeight: 1.2 }}>CDSP Schedule</h1>
            <p style={{ color: "rgba(255,255,255,0.65)", fontSize: "0.95rem", fontWeight: 300, margin: 0, maxWidth: isMobile ? "100%" : 520 }}>
              Scheduled CDSP activities — click any highlighted date to view the institution, time, participants, and topics requested.
            </p>
          </div>
        </div>

        <div style={{ maxWidth: 1100, margin: "0 auto", padding: isMobile ? "20px 12px 0" : "32px 24px 0" }}>
          {justSubmitted && <SubmittedNotice onDismiss={onDismissJustSubmitted} />}
          {loadError && (
            <div style={{ background: "rgba(192,21,26,0.08)", border: "1.5px solid rgba(192,21,26,0.25)", borderRadius: 10, padding: "12px 16px", marginBottom: 16, display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <p style={{ margin: 0, color: PESO_RED, fontWeight: 600, fontSize: "0.85rem" }}>
                ⚠️ We couldn't load the CDSP calendar right now. The activities shown may be incomplete.
              </p>
              <button onClick={onRetryLoad} style={{ background: PESO_RED, color: "white", border: "none", borderRadius: 8, padding: "7px 16px", fontSize: "0.82rem", fontWeight: 700, cursor: "pointer" }}>Try again</button>
            </div>
          )}
          <div style={{ background: "white", borderRadius: 12, border: "1.5px solid rgba(26,29,94,0.08)", boxShadow: "0 2px 10px rgba(0,0,0,0.04)", padding: isMobile ? "18px 16px" : "22px 28px", marginBottom: isMobile ? 10 : 16, display: "flex", flexDirection: "column", alignItems: "center", textAlign: "center", gap: 14 }}>
            <p style={{ margin: 0, maxWidth: 640, fontSize: isMobile ? "0.85rem" : "0.9rem", color: "#5a5a7a", lineHeight: 1.6 }}>
              Want PESO Capiz to visit your school or institution? Submit a request for a CDSP activity: choose your preferred date and time, the participant groups, and the topics you need, then verify your email. The admin will review your request and you'll be notified by email once it's approved.
            </p>
            <button onClick={onOpenSubmissionModal} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: PESO_RED, border: "none", borderRadius: 8, padding: "10px 22px", color: "white", fontSize: "0.88rem", fontWeight: 700, cursor: "pointer" }}>+ Submit a Request</button>
          </div>
          <div style={{ display: "grid", gridTemplateColumns: isMobile ? "1fr 1fr" : "repeat(3, 1fr)", gap: isMobile ? 10 : 16 }}>
            <button onClick={() => onOpenSummaryModal("activities")} style={summaryCardStyle} onMouseEnter={onSummaryHoverEnter} onMouseLeave={onSummaryHoverLeave}>
              <p style={{ fontSize: isMobile ? "1.5rem" : "1.9rem", fontWeight: 800, color: PESO_NAVY, margin: "0 0 2px", fontFamily: "'Playfair Display', serif" }}>{summary.totalActivities}</p>
              <p style={{ fontSize: "0.72rem", fontWeight: 700, letterSpacing: 0.5, color: "#94a3b8", margin: 0, textTransform: "uppercase" }}>CDSP Activities Conducted</p>
            </button>
            <button onClick={() => onOpenSummaryModal("participants")} style={summaryCardStyle} onMouseEnter={onSummaryHoverEnter} onMouseLeave={onSummaryHoverLeave}>
              <p style={{ fontSize: isMobile ? "1.5rem" : "1.9rem", fontWeight: 800, color: PESO_RED, margin: "0 0 2px", fontFamily: "'Playfair Display', serif" }}>{summary.totalParticipants}</p>
              <p style={{ fontSize: "0.72rem", fontWeight: 700, letterSpacing: 0.5, color: "#94a3b8", margin: 0, textTransform: "uppercase" }}>Total Participants Reached</p>
            </button>
            <button onClick={() => onOpenSummaryModal("institutions")} style={{ ...summaryCardStyle, gridColumn: isMobile ? "span 2" : undefined }} onMouseEnter={onSummaryHoverEnter} onMouseLeave={onSummaryHoverLeave}>
              <p style={{ fontSize: isMobile ? "1.5rem" : "1.9rem", fontWeight: 800, color: "#e8a800", margin: "0 0 2px", fontFamily: "'Playfair Display', serif" }}>{summary.uniqueInstitutions}</p>
              <p style={{ fontSize: "0.72rem", fontWeight: 700, letterSpacing: 0.5, color: "#94a3b8", margin: 0, textTransform: "uppercase" }}>Institutions Visited</p>
            </button>
          </div>
        </div>

        <div style={{ maxWidth: 1100, margin: "0 auto", padding: isMobile ? "24px 12px" : "40px 24px" }}>
          <div style={{ background: "white", borderRadius: isMobile ? 12 : 16, boxShadow: "0 4px 24px rgba(0,0,0,0.07)", overflow: "hidden" }}>
            <div style={{ background: PESO_NAVY, padding: "16px 24px", display: "flex", alignItems: "center", justifyContent: "space-between" }}>
              <button onClick={onPrevMonth} aria-label="Previous month" style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 8, width: 36, height: 36, color: "white", fontSize: "1.2rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>‹</button>
              <h3 style={{ fontFamily: "'Playfair Display', serif", color: "white", fontSize: isMobile ? "1rem" : "1.2rem", margin: 0 }}>{MONTH_NAMES[month - 1]} {year}</h3>
              <button onClick={onNextMonth} aria-label="Next month" style={{ background: "rgba(255,255,255,0.12)", border: "1px solid rgba(255,255,255,0.25)", borderRadius: 8, width: 36, height: 36, color: "white", fontSize: "1.2rem", cursor: "pointer", display: "flex", alignItems: "center", justifyContent: "center" }}>›</button>
            </div>

            <CalendarLegend isMobile={isMobile} />

            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, 1fr)", background: "#f4f4f6", borderBottom: "1px solid #e2e8f0" }}>
              {DAY_NAMES.map((d) => (
                <div key={d} style={{ padding: isMobile ? "8px 0" : "10px 0", textAlign: "center", fontSize: isMobile ? "0.62rem" : "0.7rem", fontWeight: 700, color: "#94a3b8", letterSpacing: 1, textTransform: "uppercase" }}>{isMobile ? d.charAt(0) : d}</div>
              ))}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", borderLeft: "1px solid #f0f0f4" }}>
              {cells.map((day, i) => {
                if (day === null) return <div key={`empty-${i}`} style={{ minHeight: isMobile ? 52 : 80, minWidth: 0, background: "#fafafa", borderRight: "1px solid #f0f0f4", borderBottom: "1px solid #f0f0f4", boxSizing: "border-box" }} />;

                const dayEvs = eventsForDay(day);
                const hasEvs = dayEvs.length > 0;
                const allCancelled = hasEvs && dayEvs.every((e) => e.status === "cancelled");
                const dayEvsOrdered = [...dayEvs].sort(
                  (a, b) => (a.status === "cancelled" ? 1 : 0) - (b.status === "cancelled" ? 1 : 0)
                );
                const isSelected = selectedDay === day;
                const isTod = isToday(day);
                const isPast = isPastCellDate(year, month, day);
                const dayBlock = isDayUnavailable(day);
                const isFullyBlocked = !!dayBlock.full;
                const isHalfBlocked = !isFullyBlocked && (!!dayBlock.am || !!dayBlock.pm);
                const dotColor = allCancelled ? PESO_GREY : isPast ? PESO_RED : PESO_GREEN;
                const badgeBg = isPast ? "#fff1f2" : "rgba(63,174,90,0.1)";
                const badgeColor = isPast ? PESO_RED : "#2f8a48";

                const blockTitle = isFullyBlocked
                  ? `Unavailable: ${dayBlock.full}`
                  : isHalfBlocked
                    ? [
                        dayBlock.am ? `Morning: ${dayBlock.am}` : null,
                        dayBlock.pm ? `Afternoon: ${dayBlock.pm}` : null,
                      ].filter(Boolean).join(" · ")
                    : undefined;

                // Half-day blocks tint just the blocked half of the cell — the
                // grey half sits on top (AM) or bottom (PM) — rather than
                // striping the whole cell like a full-day block does.
                const halfBlockBackground = dayBlock.am
                  ? "linear-gradient(to bottom, #e6e6ea 0%, #e6e6ea 50%, white 50%, white 100%)"
                  : "linear-gradient(to bottom, white 0%, white 50%, #e6e6ea 50%, #e6e6ea 100%)";
                const halfBlockLabel = dayBlock.am ? "Unavailable (Morning)" : "Unavailable (Afternoon)";

                return (
                  <div
                    key={day}
                    onClick={() => (hasEvs ? onSelectDay(isSelected ? null : day) : undefined)}
                    title={blockTitle}
                    style={{
                      minHeight: isMobile ? 52 : 80, minWidth: 0, padding: isMobile ? "4px 4px" : "6px 8px",
                      borderRight: "1px solid #f0f0f4", borderBottom: "1px solid #f0f0f4",
                      background: isFullyBlocked
                        ? "repeating-linear-gradient(45deg, #f0f0f4, #f0f0f4 6px, #e6e6ea 6px, #e6e6ea 12px)"
                        : isHalfBlocked
                          ? halfBlockBackground
                          : isSelected ? "rgba(26,29,94,0.06)" : isTod ? "rgba(232,168,0,0.06)" : "white",
                      cursor: hasEvs ? "pointer" : "default", overflow: "hidden", boxSizing: "border-box",
                    }}
                  >
                    <div style={{ width: isMobile ? 22 : 26, height: isMobile ? 22 : 26, borderRadius: "50%", display: "flex", alignItems: "center", justifyContent: "center", background: isTod ? PESO_RED : isSelected ? PESO_NAVY : "transparent", color: isFullyBlocked || isHalfBlocked ? PESO_GREY : isTod || isSelected ? "white" : "#1e293b", fontSize: isMobile ? "0.7rem" : "0.8rem", fontWeight: isTod || isSelected ? 700 : 400, marginBottom: 3, flexShrink: 0 }}>{day}</div>
                    {isFullyBlocked ? (
                      <span style={{ display: "block", fontSize: isMobile ? "0.58rem" : "0.62rem", fontWeight: 700, color: PESO_GREY, lineHeight: 1.2 }}>🚫{!isMobile && " Unavailable"}</span>
                    ) : isHalfBlocked ? (
                      <span style={{ display: "block", fontSize: isMobile ? "0.54rem" : "0.6rem", fontWeight: 700, color: PESO_GREY, lineHeight: 1.2 }}>
                        {isMobile ? "🚫" : halfBlockLabel}
                      </span>
                    ) : (
                      <>
                        {hasEvs && <span style={{ display: "block", width: isMobile ? 5 : 6, height: isMobile ? 5 : 6, borderRadius: "50%", background: dotColor }} />}
                        {hasEvs && !isMobile && (
                          <div style={{ marginTop: 4, width: "100%", overflow: "hidden" }}>
                            {dayEvsOrdered.slice(0, 1).map((ev, idx) => {
                              const cancelled = ev.status === "cancelled";
                              return (
                                <div
                                  key={idx}
                                  title={cancelled ? `Cancelled: ${ev.institution}` : ev.institution}
                                  style={{
                                    background: cancelled ? "#ececf1" : badgeBg,
                                    color: cancelled ? PESO_GREY : badgeColor,
                                    fontSize: "0.6rem",
                                    fontWeight: 600,
                                    borderRadius: 3,
                                    padding: "1px 4px",
                                    whiteSpace: "nowrap",
                                    overflow: "hidden",
                                    textOverflow: "ellipsis",
                                    width: "100%",
                                    boxSizing: "border-box",
                                    textDecoration: cancelled ? "line-through" : "none",
                                  }}
                                >
                                  {cancelled ? "Cancelled · " : ""}{ev.institution}
                                </div>
                              );
                            })}
                            {dayEvs.length > 1 && <div style={{ fontSize: "0.6rem", color: "#94a3b8", fontWeight: 600, paddingLeft: 2, marginTop: 2 }}>+{dayEvs.length - 1} more</div>}
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
              })}
            </div>

            {loadingEvents && (
              <div style={{ borderTop: "1px solid #f0f0f4", padding: "14px 18px" }}><SkeletonCards count={2} lines={2} /></div>
            )}

            {!loadingEvents && !loadError && allEvents.length === 0 && (
              <div style={{ borderTop: "1px solid #f0f0f4", padding: "32px 24px", textAlign: "center", color: "#94a3b8" }}>
                <div style={{ fontSize: "2rem", marginBottom: 8 }}>📭</div>
                <p style={{ fontSize: "0.88rem", margin: 0 }}>No CDSP activities scheduled for this month.</p>
              </div>
            )}
          </div>

          {isMobile && <p style={{ fontSize: "0.75rem", color: "#94a3b8", fontStyle: "italic", marginTop: 12, textAlign: "center" }}>Tap a highlighted date to view details</p>}
        </div>

        {/* Shared site footer. */}
        <Footer />
      </div>

      {selectedDay && eventsForDay(selectedDay).length > 0 && (
        <DayModal day={selectedDay} month={month} year={year} events={eventsForDay(selectedDay)} onClose={() => onSelectDay(null)} onOpenLightbox={onOpenLightbox} isMobile={isMobile} />
      )}

      {summaryModal && <SummaryModal type={summaryModal} isMobile={isMobile} onClose={onCloseSummaryModal} events={allEvents} />}

      {lightbox && <ImageLightbox photo={lightbox.photo} institution={lightbox.institution} onClose={onCloseLightbox} />}

      {showSubmissionModal && (
        <CdspSubmissionModal
          onClose={onCloseSubmissionModal}
          onSubmitted={onSubmitted}
          isMobile={isMobile}
          isDateUnavailable={isDateStringUnavailable}
        />
      )}
    </>
  );
}