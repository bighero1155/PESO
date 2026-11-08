import { useState, useEffect, useMemo, useRef } from "react";
import pesoLogo from "/assets/peso-logo.png";
import isEmail from "validator/lib/isEmail";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import { useEmailVerification } from "../../email/Emailverification";
import PesoNavbar from "../pesolanding/PesoNavbar";
import {
  SRA_EDUCATION_LEVELS,
  SRA_DEGREE_OPTIONS,
  SRA_GENDER_OPTIONS,
  SRA_CIVIL_OPTIONS,
  SRA_DISABILITY_OPTIONS,
  SRA_EMPLOYMENT_OPTIONS,
  SRA_EMPLOYED_TYPE_OPTIONS,
  SRA_EMPLOYED_NEEDS_DETAIL,
  SRA_UNEMPLOYED_REASON_OPTIONS,
  SRA_UNEMPLOYED_ABROAD,
  SRA_UNEMPLOYED_NEEDS_DETAIL,
  SRA_MAX_FREE_TEXT_WORDS,
  SRA_MAX_FREE_TEXT_CHARS,
  SRA_MAX_MONTHS_LOOKING,
  sraCountWords,
  SRA_OFW_OPTIONS,
  SRA_FOURPS_OPTIONS,
  SRA_LANGUAGE_OPTIONS,
  SRA_SUBMIT_URL,
  SRA_LIMITS,
  SRA_MIN_AGE,
  SRA_MAX_AGE,
  getBirthdayIssue,
  isValidContact,
  isDeadlinePassed,
  formatDeadline,
  getTimeRemaining,
  groupPositionsByCompany,
  type SraFormState,
  type SraEvent,
  type SraPosition,
  type SraEventsStatus,
  type SraReturningApplicant,
} from "./SraSchedules";
import Footer from "./Footer";

export interface SraSchedulesDesignProps {
  form: SraFormState;
  events: SraEvent[];
  eventsStatus: SraEventsStatus;
  issues: string[];
  attempted: boolean;
  submitting: boolean;
  submitError: string | null;
  submitSuccess: boolean;
  isMobile: boolean;
  formTopRef: React.RefObject<HTMLDivElement | null>;
  emailVerified: boolean;
  returningApplicant: SraReturningApplicant | null;
  onUpdateForm: (patch: Partial<SraFormState>) => void;
  onToggleLanguage: (lang: string) => void;
  onSelectSra: (event: SraEvent) => void;
  onBackToEvents: () => void;
  onReloadEvents: () => void;
  onEmailVerified: (email: string, token: string, returningApplicant: SraReturningApplicant | null) => void;
  onChangeEmail: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onNavigateHome: () => void;
  onRegisterAnother: () => void;
  onSubmitReturning: () => void;
  onUpdateDetails: (patch: { contact?: string; address?: string }) => Promise<{ success: boolean; error?: string }>;
}

// ── Design tokens ─────────────────────────────────────────────────────────────

const COLORS = {
  red:       "#c0151a",
  redHover:  "#a01015",
  navy:      "#1a1d5e",
  gold:      "#f5c842",
  green:     "#3fae5a",
  greenText: "#2f8a48",
  bodyText:  "#5a5a7a",
  mutedText: "#9a9ab0",
};

// Banner colors for events that have no image (cycled by card position).
const PLACEHOLDER_PALETTE = [
  { bg: "#1a1d5e", accent: "#f5c842" },
  { bg: "#c0151a", accent: "#ffffff" },
  { bg: "#2f8a48", accent: "#ffffff" },
];

const inputBorder = "1.5px solid rgba(26,29,94,0.15)";

const inputStyle: React.CSSProperties = {
  width:        "100%",
  padding:      "10px 14px",
  borderRadius: 8,
  border:       inputBorder,
  fontSize:     "0.92rem",
  fontFamily:   "'Source Sans 3', sans-serif",
  color:        COLORS.navy,
  outline:      "none",
  background:   "white",
};

const labelCaps: React.CSSProperties = {
  display:       "inline-block",
  fontSize:      "0.72rem",
  fontWeight:    700,
  letterSpacing: 4,
  textTransform: "uppercase",
  color:         COLORS.red,
  marginBottom:  10,
};

const pageHeading: React.CSSProperties = {
  fontFamily:   "'Playfair Display', serif",
  fontSize:     "clamp(1.6rem, 4vw, 2.2rem)",
  color:        COLORS.navy,
  marginBottom: 8,
};

const pageSubtext: React.CSSProperties = {
  color:        COLORS.bodyText,
  fontSize:     "0.95rem",
  lineHeight:   1.65,
  marginBottom: 28,
  maxWidth:     520,
};

const microLabel: React.CSSProperties = {
  color:         COLORS.navy,
  fontSize:      "0.7rem",
  letterSpacing: 1.5,
  textTransform: "uppercase",
  fontWeight:    800,
  marginBottom:  10,
};

const primaryBtn = (disabled: boolean): React.CSSProperties => ({
  marginTop:     8,
  alignSelf:     "flex-start",
  display:       "flex",
  alignItems:    "center",
  gap:           10,
  background:    disabled ? "#ccc" : COLORS.red,
  color:         "white",
  border:        "none",
  padding:       "13px 32px",
  borderRadius:  8,
  fontWeight:    700,
  fontSize:      "0.95rem",
  cursor:        disabled ? "not-allowed" : "pointer",
  boxShadow:     disabled ? "none" : "0 4px 16px rgba(192,21,26,0.3)",
  transition:    "background 0.2s",
  letterSpacing: 0.3,
  fontFamily:    "'Source Sans 3', sans-serif",
});

// ── Responsive CSS ────────────────────────────────────────────────────────────
// Inline styles can't use media queries, so the small-screen tweaks live here
// and attach through className hooks (peso-*). Same rules as the Jobs, Job Fair
// and LRA forms so all pages behave the same on phones.

const RESPONSIVE_CSS = `
  html, body { -webkit-text-size-adjust: 100%; }
  .peso-root img { max-width: 100%; }
  .peso-deadline { max-width: 100%; white-space: normal !important; line-height: 1.4; }

  /* Tablets / large phones */
  @media (max-width: 900px) {
    .peso-root input:not([type="checkbox"]),
    .peso-root select,
    .peso-root textarea {
      font-size: 16px !important; /* stops iOS Safari zooming into fields */
    }
  }

  /* Phones */
  @media (max-width: 600px) {
    body { overflow-x: hidden; }
    .peso-header { padding: 10px 14px !important; }
    .peso-deadline { font-size: 0.74rem !important; border-radius: 14px !important; padding: 6px 12px !important; }

    .peso-card { padding: 20px 16px !important; }
    .peso-field { flex: 1 1 100% !important; min-width: 0 !important; }

    .peso-root input:not([type="checkbox"]),
    .peso-root select { min-height: 44px; }
    .peso-root input[type="date"] { min-width: 0; max-width: 100%; display: block; }

    .peso-btn-row { flex-direction: column !important; align-items: stretch !important; }
    .peso-btn-row > button { width: 100%; justify-content: center; align-self: stretch !important; min-height: 46px; }
  }
`;

// ── Helpers ───────────────────────────────────────────────────────────────────

function fieldInputStyle(hasError: boolean): React.CSSProperties {
  return { ...inputStyle, border: hasError ? "1.5px solid #c0151a" : inputBorder };
}

/**
 * Earliest and latest birthday the date picker offers: the oldest and youngest
 * ages the server accepts (SRA_MAX_AGE / SRA_MIN_AGE). The picker only guides
 * the applicant; the real check is getBirthdayIssue and the server.
 */
function birthdayPickerBounds(): { min: string; max: string } {
  const iso = (d: Date) => d.toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
  const now = new Date();
  const youngest = new Date(now);
  youngest.setFullYear(now.getFullYear() - SRA_MIN_AGE);
  const oldest = new Date(now);
  oldest.setFullYear(now.getFullYear() - SRA_MAX_AGE);
  return { min: iso(oldest), max: iso(youngest) };
}

/** Same rules as the server, for the returning applicant's contact editor. */
function contactProblem(value: string): string | null {
  const v = value.trim();
  if (v.length > SRA_LIMITS.contact || !isValidContact(v)) return "Please enter a valid contact number.";
  return null;
}

/** Same rules as the server, for the returning applicant's address editor. */
function addressProblem(value: string): string | null {
  const v = value.trim();
  if (v.length > SRA_LIMITS.address) return `Address is too long (${SRA_LIMITS.address} characters max).`;
  if (/[<>]/.test(v)) return "Address contains characters that are not allowed.";
  return null;
}

function Field({
  label, required, hint, style, error, children,
}: {
  label: string; required?: boolean; hint?: string;
  style?: React.CSSProperties; error?: string; children: React.ReactNode;
}) {
  return (
    // "peso-field" is only attached when the Field sits in a flex row (i.e. it
    // has its own flex style), so on phones those rows collapse to one column.
    <div className={style ? "peso-field" : undefined} style={{ minWidth: 0, ...style }}>
      <label style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between", flexWrap: "wrap", columnGap: 10, marginBottom: 6 }}>
        <span style={{ color: COLORS.navy, fontSize: "0.85rem", fontWeight: 700 }}>
          {label}{required && <span style={{ color: COLORS.red }}> *</span>}
        </span>
        {hint && <span style={{ color: COLORS.mutedText, fontSize: "0.74rem" }}>{hint}</span>}
      </label>
      {children}
      {error && <p style={{ color: COLORS.red, fontSize: "0.78rem", marginTop: 5, marginBottom: 0 }}>{error}</p>}
    </div>
  );
}

function SectionDivider({ title }: { title: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "6px 0 -4px" }}>
      <span style={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: 2.5, textTransform: "uppercase", color: COLORS.red, whiteSpace: "nowrap" }}>{title}</span>
      <div style={{ flex: 1, height: 1, background: "rgba(26,29,94,0.1)" }} />
    </div>
  );
}

// Shows how many words were typed out of the allowed maximum, in red when over the limit.
function WordCountHint({ value }: { value: string }) {
  const words = sraCountWords(value);
  const over  = words > SRA_MAX_FREE_TEXT_WORDS || value.length > SRA_MAX_FREE_TEXT_CHARS;
  return (
    <p style={{ margin: "5px 0 0", fontSize: "0.74rem", textAlign: "right", color: over ? COLORS.red : COLORS.mutedText, fontWeight: over ? 700 : 400 }}>
      {words} / {SRA_MAX_FREE_TEXT_WORDS} words
    </p>
  );
}

function ConsentBox({ checked, onChange, highlightError }: {
  checked: boolean; onChange: (v: boolean) => void; highlightError: boolean;
}) {
  return (
    <div style={{ background: "rgba(26,29,94,0.03)", border: `1.5px solid ${highlightError ? COLORS.red : "rgba(26,29,94,0.12)"}`, borderRadius: 10, padding: "16px 18px", transition: "border-color 0.2s" }}>
      <label style={{ display: "flex", alignItems: "flex-start", gap: 12, cursor: "pointer" }}>
        <input
          type="checkbox"
          checked={checked}
          onChange={e => onChange(e.target.checked)}
          style={{ width: 20, height: 20, accentColor: COLORS.red, cursor: "pointer", marginTop: 2, flexShrink: 0 }}
        />
        <span style={{ color: COLORS.navy, fontSize: "0.85rem", lineHeight: 1.65 }}>
          This is to certify that all data/information that I have provided in this form are true
          to the best of my knowledge. This is also to authorize PESO to include my profile in the
          PESO Employment Information System and use my personal information for employment
          facilitation in accordance with R.A. No. 10173 of 2012.
          {" "}I am also aware that PESO is not obliged to seek employment on my behalf.
          <span style={{ color: COLORS.red }}> *</span>
        </span>
      </label>
      {highlightError && (
        <p style={{ color: COLORS.red, fontSize: "0.8rem", marginTop: 8, marginBottom: 0, marginLeft: 32 }}>
          Please check this box to continue.
        </p>
      )}
    </div>
  );
}

// ── ScrollSelect ──────────────────────────────────────────────────────────────

interface ScrollSelectProps {
  value: string;
  placeholder: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  hasError?: boolean;
  visibleRows?: number;
}

function ScrollSelect({ value, placeholder, options, onChange, hasError = false, visibleRows = 6 }: ScrollSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const selectedLabel = options.find(o => o.value === value)?.label ?? "";
  const ROW_HEIGHT = 44;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const idx  = options.findIndex(o => o.value === value);
        const next = e.key === "ArrowDown" ? Math.min(idx + 1, options.length - 1) : Math.max(idx - 1, 0);
        if (options[next]) onChange(options[next].value);
      }
      if (e.key === "Enter") setOpen(false);
    };
    document.addEventListener("mousedown",  onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown",    onKey);
    return () => {
      document.removeEventListener("mousedown",  onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown",    onKey);
    };
  }, [open, options, value, onChange]);

  const triggerStyle: React.CSSProperties = {
    ...inputStyle,
    border:         hasError ? "1.5px solid #c0151a" : open ? `1.5px solid ${COLORS.navy}` : inputBorder,
    cursor:         "pointer",
    display:        "flex",
    alignItems:     "center",
    justifyContent: "space-between",
    userSelect:     "none",
    transition:     "border-color 0.15s",
    boxSizing:      "border-box",
    minHeight:      44,
  };

  const panelStyle: React.CSSProperties = {
    position:     "absolute",
    top:          "calc(100% + 4px)",
    left:         0,
    right:        0,
    background:   "white",
    border:       `1.5px solid ${COLORS.navy}`,
    borderRadius: 8,
    boxShadow:    "0 8px 24px rgba(26,29,94,0.13)",
    zIndex:       999,
    overflowY:    "auto",
    WebkitOverflowScrolling: "touch",
    overscrollBehavior: "contain",
    maxHeight:    `min(${ROW_HEIGHT * visibleRows}px, 50vh)`,
    animation:    "expandDown 0.15s ease both",
  };

  const optionStyle = (isSel: boolean, isHov: boolean): React.CSSProperties => ({
    padding:      "0 14px",
    minHeight:    ROW_HEIGHT,
    display:      "flex",
    alignItems:   "center",
    fontSize:     "0.92rem",
    fontFamily:   "'Source Sans 3', sans-serif",
    color:        isSel ? COLORS.red : COLORS.navy,
    fontWeight:   isSel ? 700 : 400,
    background:   isSel ? "rgba(192,21,26,0.05)" : isHov ? "rgba(26,29,94,0.04)" : "transparent",
    cursor:       "pointer",
    transition:   "background 0.1s",
    boxSizing:    "border-box",
    borderBottom: "1px solid rgba(26,29,94,0.05)",
  });

  return (
    <div ref={containerRef} style={{ position: "relative", width: "100%" }}>
      <div
        style={triggerStyle}
        onClick={() => setOpen(v => !v)}
        tabIndex={0}
        onKeyDown={e => { if (e.key === " " || e.key === "Enter") { e.preventDefault(); setOpen(v => !v); } }}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span style={{ color: selectedLabel ? COLORS.navy : COLORS.mutedText, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {selectedLabel || placeholder}
        </span>
        <span style={{ marginLeft: 8, fontSize: "0.7rem", color: COLORS.mutedText, flexShrink: 0, transition: "transform 0.15s", transform: open ? "rotate(180deg)" : "none", display: "inline-block" }}>▼</span>
      </div>
      {open && (
        <div style={panelStyle} role="listbox">
          {options.map(opt => (
            <HoverOption key={opt.value} label={opt.label} isSelected={opt.value === value} style={optionStyle} onClick={() => { onChange(opt.value); setOpen(false); }} />
          ))}
        </div>
      )}
    </div>
  );
}

// ── DegreeCombobox ────────────────────────────────────────────────────────────

interface DegreeComboboxProps {
  value: string;
  onChange: (value: string) => void;
  hasError?: boolean;
}

function DegreeCombobox({ value, onChange, hasError = false }: DegreeComboboxProps) {
  const [open, setOpen]       = useState(false);
  const [query, setQuery]     = useState("");
  const [ownMode, setOwnMode] = useState(false);
  const [ownText, setOwnText] = useState("");
  const containerRef          = useRef<HTMLDivElement>(null);
  const searchRef             = useRef<HTMLInputElement>(null);
  const ownInputRef           = useRef<HTMLInputElement>(null);

  const ROW_HEIGHT = 44;
  const VISIBLE    = 6;

  useEffect(() => {
    if (value && !SRA_DEGREE_OPTIONS.includes(value)) {
      setOwnMode(true);
      setOwnText(value);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = query.trim()
    ? SRA_DEGREE_OPTIONS.filter(d => d.toLowerCase().includes(query.toLowerCase()))
    : SRA_DEGREE_OPTIONS;

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        if (ownMode && ownText.trim()) onChange(ownText.trim());
        setOpen(false);
      }
    };
    document.addEventListener("mousedown",  handler);
    document.addEventListener("touchstart", handler);
    return () => {
      document.removeEventListener("mousedown",  handler);
      document.removeEventListener("touchstart", handler);
    };
  }, [open, ownMode, ownText, onChange]);

  const openPanel = () => {
    setOpen(true);
    setQuery("");
    setTimeout(() => searchRef.current?.focus(), 50);
  };

  const pick = (val: string) => {
    onChange(val);
    setOwnMode(false);
    setOwnText("");
    setOpen(false);
  };

  const commitOwn = () => {
    if (ownText.trim()) {
      onChange(ownText.trim());
      setOpen(false);
    }
  };

  const clearValue = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange("");
    setOwnText("");
    setOwnMode(false);
  };

  const triggerStyle: React.CSSProperties = {
    ...inputStyle,
    border: hasError
      ? "1.5px solid #c0151a"
      : open
        ? `1.5px solid ${COLORS.navy}`
        : inputBorder,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    userSelect: "none",
    boxSizing: "border-box",
    transition: "border-color 0.15s",
    minHeight: 44,
  };

  const panelStyle: React.CSSProperties = {
    position:     "absolute",
    top:          "calc(100% + 4px)",
    left:         0,
    right:        0,
    background:   "white",
    border:       `1.5px solid ${COLORS.navy}`,
    borderRadius: 8,
    boxShadow:    "0 8px 24px rgba(26,29,94,0.13)",
    zIndex:       999,
    overflow:     "hidden",
    animation:    "expandDown 0.15s ease both",
  };

  const optStyle = (sel: boolean, hov: boolean): React.CSSProperties => ({
    padding:      "0 14px",
    minHeight:    ROW_HEIGHT,
    display:      "flex",
    alignItems:   "center",
    fontSize:     "0.92rem",
    fontFamily:   "'Source Sans 3', sans-serif",
    color:        sel ? COLORS.red : COLORS.navy,
    fontWeight:   sel ? 700 : 400,
    background:   sel ? "rgba(192,21,26,0.05)" : hov ? "rgba(26,29,94,0.04)" : "transparent",
    cursor:       "pointer",
    borderBottom: "1px solid rgba(26,29,94,0.05)",
    boxSizing:    "border-box",
  });

  const isPreset = SRA_DEGREE_OPTIONS.includes(value);
  const hasValue = !!value.trim();

  return (
    <div ref={containerRef} style={{ position: "relative", width: "100%" }}>
      {/* Trigger */}
      <div
        style={triggerStyle}
        onClick={() => { if (open) { setOpen(false); } else { openPanel(); } }}
        tabIndex={0}
        onKeyDown={e => {
          if (e.key === " " || e.key === "Enter") { e.preventDefault(); if (open) { setOpen(false); } else { openPanel(); } }
        }}
        role="combobox"
        aria-expanded={open}
        aria-haspopup="listbox"
      >
        <span style={{ color: hasValue ? COLORS.navy : COLORS.mutedText, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
          {hasValue ? value : "e.g. BS Information Technology"}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {hasValue && (
            <span onClick={clearValue} title="Clear" style={{ fontSize: "0.82rem", color: COLORS.mutedText, cursor: "pointer", lineHeight: 1, padding: "8px 8px" }}>✕</span>
          )}
          <span style={{ fontSize: "0.7rem", color: COLORS.mutedText, display: "inline-block", transition: "transform 0.15s", transform: open ? "rotate(180deg)" : "none" }}>▼</span>
        </span>
      </div>

      {/* Confirmation badge */}
      {hasValue && (
        <p style={{ fontSize: "0.76rem", color: COLORS.greenText, fontWeight: 600, margin: "5px 0 0", display: "flex", alignItems: "center", gap: 5, wordBreak: "break-word" }}>
          <span style={{ width: 7, height: 7, background: COLORS.green, borderRadius: "50%", display: "inline-block", flexShrink: 0 }} />
          {isPreset ? value : `Custom: ${value}`}
        </p>
      )}

      {/* Dropdown panel */}
      {open && (
        <div style={panelStyle}>
          {/* Search */}
          <div style={{ padding: "8px 10px", borderBottom: "1px solid rgba(26,29,94,0.08)" }}>
            <input
              ref={searchRef}
              style={{ ...inputStyle, background: "#f8f7fc", fontSize: "0.88rem", padding: "7px 10px" }}
              placeholder="Search courses…"
              value={query}
              maxLength={100}
              onChange={e => setQuery(e.target.value)}
              autoComplete="off"
            />
          </div>

          {/* Options list */}
          <div style={{ maxHeight: `min(${ROW_HEIGHT * VISIBLE}px, 40vh)`, overflowY: "auto", overscrollBehavior: "contain", WebkitOverflowScrolling: "touch" }}>
            {filtered.length > 0
              ? filtered.map(d => (
                  <HoverOption key={d} label={d} isSelected={d === value} style={optStyle} onClick={() => pick(d)} />
                ))
              : <p style={{ padding: "12px 14px", color: COLORS.mutedText, fontSize: "0.84rem", margin: 0 }}>No matches — use "Others" below.</p>
            }
          </div>

          {/* Others / type your own */}
          <div style={{ borderTop: "1.5px dashed rgba(26,29,94,0.12)" }}>
            <button
              type="button"
              onClick={() => { setOwnMode(v => !v); if (!ownMode) setTimeout(() => ownInputRef.current?.focus(), 50); }}
              style={{ width: "100%", padding: "12px 14px", display: "flex", alignItems: "center", gap: 9, background: "transparent", border: "none", cursor: "pointer", fontFamily: "'Source Sans 3', sans-serif", textAlign: "left", transition: "background 0.12s" }}
              onMouseEnter={e => { e.currentTarget.style.background = "rgba(26,29,94,0.04)"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
            >
              <span style={{ width: 22, height: 22, borderRadius: "50%", background: "rgba(192,21,26,0.1)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.78rem", flexShrink: 0 }}>✏️</span>
              <span style={{ color: COLORS.navy, fontWeight: 700, fontSize: "0.88rem" }}>Others</span>
              <span style={{ color: COLORS.mutedText, fontSize: "0.78rem", marginLeft: 2 }}>Not in the list?</span>
            </button>
            {ownMode && (
              <div style={{ padding: "0 10px 10px", animation: "expandDown 0.14s ease both" }}>
                <input
                  ref={ownInputRef}
                  style={{ ...inputStyle, border: "1.5px solid rgba(192,21,26,0.4)", background: "rgba(192,21,26,0.03)", fontSize: "0.9rem" }}
                  placeholder="e.g. BS Geodetic Engineering"
                  value={ownText}
                  maxLength={SRA_LIMITS.degree}
                  onChange={e => { const val = e.target.value.toUpperCase(); setOwnText(val); onChange(val); }}
                  onKeyDown={e => { if (e.key === "Enter") commitOwn(); }}
                />
                <p style={{ fontSize: "0.74rem", color: COLORS.mutedText, marginTop: 4, marginBottom: 0 }}>Press Enter or tap outside to confirm.</p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── HoverOption ───────────────────────────────────────────────────────────────

function HoverOption({ label, isSelected, style, onClick }: {
  label: string;
  isSelected: boolean;
  style: (isSel: boolean, isHov: boolean) => React.CSSProperties;
  onClick: () => void;
}) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      style={style(isSelected, hovered)}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      onMouseDown={e => e.preventDefault()}
      onClick={onClick}
      role="option"
      aria-selected={isSelected}
    >
      {isSelected && <span style={{ marginRight: 8, fontSize: "0.75rem" }}>✓</span>}
      {label}
    </div>
  );
}

// ── Inline email verification widget ──────────────────────────────────────────
// Cloudflare Turnstile: "Send Code" and "Resend code" need a fresh token. Tokens
// are single-use, so the widget is reset after every send. When the code is
// verified, the server may also send back a summary of the applicant's earlier
// registrations (returningApplicant); it is passed up together with the token.

// Kept outside the component so the widget doesn't re-render on every keystroke.
const TURNSTILE_OPTIONS = { theme: "light", size: "flexible" } as const;
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;

interface InlineEmailVerificationProps {
  formLabel: string;
  otpUrl: string;
  onVerified: (email: string, token: string, returningApplicant: SraReturningApplicant | null) => void;
  onChangeEmail: () => void;
}

function InlineEmailVerification({
  formLabel, otpUrl, onVerified, onChangeEmail,
}: InlineEmailVerificationProps) {
  const [email, setEmail]     = useState("");
  const [code, setCode]       = useState("");
  const [cfToken, setCfToken] = useState("");
  const tsRef = useRef<TurnstileInstance>(null);
  const { status, error, token, returningApplicant, cooldown, sendCode, verifyCode } =
    useEmailVerification<SraReturningApplicant>(otpUrl);

  const emailValid    = isEmail(email.trim());
  const editingEmail  = status === "idle" || status === "sending" || status === "error";
  const showCodeEntry = status === "sent" || status === "verifying";

  // Send/Resend need a valid email AND a fresh Turnstile token.
  const canSend = emailValid && !!cfToken && status !== "sending";

  useEffect(() => {
    if (status === "verified" && token) {
      onVerified(email.trim(), token, returningApplicant ?? null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, token]);

  const handleSend = () => {
    if (!canSend) return;
    sendCode(email.trim(), formLabel, cfToken);
    // Turnstile tokens are single-use: clear it and ask for a new one.
    setCfToken("");
    tsRef.current?.reset();
  };

  const handleVerify = () => {
    if (code.length === 6 && status !== "verifying") verifyCode(email.trim(), code.trim());
  };

  // Verified: compact pill
  if (status === "verified") {
    return (
      <div
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          padding: "10px 14px",
          borderRadius: 8,
          border: "1.5px solid rgba(63,174,90,0.35)",
          background: "rgba(63,174,90,0.06)",
          boxSizing: "border-box",
          minHeight: 44,
        }}
      >
        <span style={{ color: COLORS.greenText, fontWeight: 700, fontSize: "0.92rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>
          ✓ {email.trim()}
        </span>
        <button
          type="button"
          onClick={onChangeEmail}
          style={{ background: "transparent", border: "none", color: COLORS.red, fontWeight: 700, fontSize: "0.82rem", cursor: "pointer", flexShrink: 0, fontFamily: "'Source Sans 3', sans-serif", padding: "8px 4px" }}
        >
          Change
        </button>
      </div>
    );
  }

  // Idle / sending / sent / verifying / error: input + inline send/verify
  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          type="email"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          value={email}
          maxLength={SRA_LIMITS.email}
          onChange={e => setEmail(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && editingEmail) handleSend(); }}
          placeholder="juandelacruz@gmail.com"
          disabled={!editingEmail}
          style={{ ...inputStyle, flex: "1 1 180px", minWidth: 0, opacity: editingEmail ? 1 : 0.7, boxSizing: "border-box" }}
        />
        {editingEmail && (
          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            style={{
              flex: "1 1 auto",
              minHeight: 44,
              background: !canSend ? "#ccc" : COLORS.red,
              color: "white",
              border: "none",
              padding: "0 18px",
              borderRadius: 8,
              fontWeight: 700,
              fontSize: "0.85rem",
              cursor: !canSend ? "not-allowed" : "pointer",
              fontFamily: "'Source Sans 3', sans-serif",
              transition: "background 0.15s",
            }}
          >
            {status === "sending" ? "Sending…" : "Send Code"}
          </button>
        )}
      </div>

      {/* Turnstile stays mounted in every non-verified state so Resend can get a fresh token too. */}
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
          <p style={{ color: COLORS.red, fontSize: "0.78rem", margin: 0 }}>
            ⚠️ Security check is not configured. Please contact PESO Capiz.
          </p>
        )}
        {TURNSTILE_SITE_KEY && emailValid && !cfToken && editingEmail && (
          <p style={{ color: COLORS.mutedText, fontSize: "0.76rem", margin: "6px 0 0" }}>
            Running security check…
          </p>
        )}
      </div>

      {showCodeEntry && (
        <div style={{ marginTop: 10, animation: "expandDown 0.15s ease both" }}>
          <p style={{ color: COLORS.mutedText, fontSize: "0.8rem", margin: "0 0 8px", wordBreak: "break-word" }}>
            Code sent to <strong style={{ color: COLORS.navy }}>{email.trim()}</strong>. Check your inbox (and spam folder).
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              value={code}
              inputMode="numeric"
              autoComplete="one-time-code"
              onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              onKeyDown={e => { if (e.key === "Enter") handleVerify(); }}
              placeholder="6-digit code"
              autoFocus
              style={{ ...inputStyle, flex: "1 1 140px", minWidth: 0, letterSpacing: 4, fontWeight: 700, textAlign: "center", boxSizing: "border-box" }}
            />
            <button
              type="button"
              onClick={handleVerify}
              disabled={code.length !== 6 || status === "verifying"}
              style={{
                flex: "1 1 auto",
                minHeight: 44,
                background: code.length !== 6 ? "#ccc" : COLORS.navy,
                color: "white",
                border: "none",
                padding: "0 18px",
                borderRadius: 8,
                fontWeight: 700,
                fontSize: "0.85rem",
                cursor: code.length !== 6 ? "not-allowed" : "pointer",
                fontFamily: "'Source Sans 3', sans-serif",
                transition: "background 0.15s",
              }}
            >
              {status === "verifying" ? "Verifying…" : "Verify"}
            </button>
          </div>
          <button
            type="button"
            onClick={handleSend}
            disabled={cooldown > 0 || status === "verifying" || !cfToken}
            style={{
              background: "transparent",
              border: "none",
              color: cooldown > 0 || !cfToken ? COLORS.mutedText : COLORS.red,
              fontSize: "0.82rem",
              fontWeight: 700,
              cursor: cooldown > 0 || !cfToken ? "default" : "pointer",
              fontFamily: "'Source Sans 3', sans-serif",
              padding: "10px 0 4px",
            }}
          >
            {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
          </button>
        </div>
      )}

      {error && (
        <p style={{ color: COLORS.red, fontSize: "0.78rem", marginTop: 8, marginBottom: 0, lineHeight: 1.5 }}>
          ⚠️ {error}
        </p>
      )}
    </div>
  );
}

// ── Image Lightbox ────────────────────────────────────────────────────────────

function ImageLightbox({ src, alt, onClose }: { src: string; alt: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [onClose]);

  return (
    <div
      onClick={onClose}
      style={{
        position:       "fixed",
        inset:           0,
        background:     "rgba(10,11,38,0.88)",
        display:        "flex",
        alignItems:     "center",
        justifyContent: "center",
        zIndex:         2000,
        padding:        16,
        animation:      "fadeIn 0.18s ease both",
        cursor:         "zoom-out",
      }}
    >
      <button
        onClick={e => { e.stopPropagation(); onClose(); }}
        aria-label="Close"
        style={{
          position:     "absolute",
          top:          16,
          right:        16,
          width:        44,
          height:       44,
          borderRadius: "50%",
          border:       "1.5px solid rgba(255,255,255,0.3)",
          background:   "rgba(255,255,255,0.08)",
          color:        "white",
          fontSize:     "1.3rem",
          cursor:       "pointer",
          display:      "flex",
          alignItems:   "center",
          justifyContent: "center",
          transition:   "background 0.15s",
          zIndex:       1,
        }}
        onMouseEnter={e => { e.currentTarget.style.background = "rgba(255,255,255,0.18)"; }}
        onMouseLeave={e => { e.currentTarget.style.background = "rgba(255,255,255,0.08)"; }}
      >
        ✕
      </button>
      <img
        src={src}
        alt={alt}
        onClick={e => e.stopPropagation()}
        style={{
          maxWidth:     "94vw",
          maxHeight:    "84vh",
          objectFit:    "contain",
          borderRadius: 10,
          boxShadow:    "0 24px 80px rgba(0,0,0,0.5)",
          cursor:       "default",
          animation:    "popIn 0.2s ease both",
        }}
      />
    </div>
  );
}

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

// ── Positions panel (read-only, used on the event cards) ──────────────────────
// Collapsible list of the employers and positions the admin entered for an
// event, grouped by company. Renders nothing when the event has no positions.

function PositionRow({ position }: { position: SraPosition }) {
  const [expanded, setExpanded] = useState(false);
  const hasDetails =
    position.requiredSkills.length > 0 || !!position.description || !!position.minEducation;

  return (
    <div style={{ borderTop: "1px solid rgba(26,29,94,0.07)" }}>
      <button
        type="button"
        onClick={() => { if (hasDetails) setExpanded(v => !v); }}
        style={{
          width:          "100%",
          display:        "flex",
          alignItems:     "center",
          justifyContent: "space-between",
          gap:            10,
          padding:        "11px 2px",
          minHeight:      44,
          background:     "transparent",
          border:         "none",
          cursor:         hasDetails ? "pointer" : "default",
          textAlign:      "left",
          fontFamily:     "'Source Sans 3', sans-serif",
        }}
      >
        <span style={{ color: COLORS.navy, fontWeight: 600, fontSize: "0.88rem", minWidth: 0, wordBreak: "break-word" }}>{position.position}</span>
        {hasDetails && (
          <span style={{ color: COLORS.mutedText, fontSize: "0.65rem", flexShrink: 0, display: "inline-block", transition: "transform 0.15s", transform: expanded ? "rotate(180deg)" : "none" }}>▼</span>
        )}
      </button>

      {expanded && hasDetails && (
        <div style={{ padding: "0 2px 12px", animation: "expandDown 0.18s ease both" }}>
          {position.minEducation && (
            <p style={{ color: COLORS.bodyText, fontSize: "0.82rem", lineHeight: 1.6, margin: "0 0 8px" }}>
              <strong style={{ color: COLORS.navy }}>Education:</strong> {position.minEducation}
            </p>
          )}
          {position.description && (
            <p style={{ color: COLORS.bodyText, fontSize: "0.82rem", lineHeight: 1.6, margin: "0 0 8px" }}>{position.description}</p>
          )}
          {position.requiredSkills.length > 0 && (
            <>
              <p style={{ color: COLORS.navy, fontSize: "0.66rem", fontWeight: 800, letterSpacing: 1.5, textTransform: "uppercase", margin: "0 0 6px" }}>Requirements</p>
              <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 3 }}>
                {position.requiredSkills.map((s, i) => (
                  <li key={i} style={{ color: COLORS.bodyText, fontSize: "0.82rem", lineHeight: 1.5 }}>{s}</li>
                ))}
              </ul>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function EventPositionsPanel({ positions, isMobile, defaultOpen = false }: {
  positions: SraPosition[];
  isMobile: boolean;
  defaultOpen?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  if (positions.length === 0) return null;

  const groups = groupPositionsByCompany(positions);
  const companyLabel = `${groups.length} employer${groups.length !== 1 ? "s" : ""}`;
  const positionLabel = `${positions.length} position${positions.length !== 1 ? "s" : ""}`;

  return (
    <div style={{ marginBottom: 12, border: "1.5px solid rgba(26,29,94,0.1)", borderRadius: 10, background: "rgba(26,29,94,0.02)", overflow: "hidden" }}>
      <button
        type="button"
        onClick={() => setOpen(v => !v)}
        aria-expanded={open}
        style={{
          width:          "100%",
          display:        "flex",
          alignItems:     "center",
          justifyContent: "space-between",
          gap:            10,
          padding:        "10px 14px",
          minHeight:      44,
          background:     "transparent",
          border:         "none",
          cursor:         "pointer",
          textAlign:      "left",
          fontFamily:     "'Source Sans 3', sans-serif",
        }}
      >
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ display: "block", color: COLORS.navy, fontWeight: 800, fontSize: isMobile ? "0.84rem" : "0.86rem" }}>
            💼 Participating employers &amp; positions
          </span>
          <span style={{ display: "block", color: COLORS.mutedText, fontSize: "0.74rem", marginTop: 2 }}>
            {companyLabel} · {positionLabel}
          </span>
        </span>
        <span style={{ color: COLORS.mutedText, fontSize: "0.7rem", flexShrink: 0, display: "inline-block", transition: "transform 0.15s", transform: open ? "rotate(180deg)" : "none" }}>▼</span>
      </button>

      {open && (
        <div style={{ padding: "0 14px 12px", animation: "expandDown 0.18s ease both", maxHeight: isMobile ? "50vh" : 320, overflowY: "auto", overscrollBehavior: "contain", WebkitOverflowScrolling: "touch" }}>
          {groups.map((g, gi) => (
            <div key={`${g.company}-${gi}`} style={{ marginTop: gi === 0 ? 2 : 14 }}>
              <p style={{ color: COLORS.red, fontWeight: 800, fontSize: "0.72rem", letterSpacing: 1.5, textTransform: "uppercase", margin: "0 0 2px" }}>
                {g.company || "Employer"}
              </p>
              {g.positions.map((p, pi) => (
                <PositionRow key={`${p.position}-${pi}`} position={p} />
              ))}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── Available Positions card (blue, read-only) ────────────────────────────────
// Same look as the blue card on the Jobs and Job Fair pages. It only LISTS the
// positions at the selected event (applicants don't pick any). On desktop it
// sits beside the form (sticky). On phones it sits above the form and can be
// collapsed.

function PositionInfoRow({ position, venue }: { position: SraPosition; venue: string }) {
  const [expanded, setExpanded] = useState(false);
  const hasDetails =
    position.requiredSkills.length > 0 || !!position.description || !!position.minEducation;
  const subline = [position.company, venue].filter(Boolean).join(" • ");

  const detailRow = (label: string, children: React.ReactNode) => (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 16, padding: "5px 0" }}>
      <span style={{ color: "rgba(255,255,255,0.5)", fontSize: "0.82rem", flexShrink: 0 }}>{label}</span>
      <span style={{ color: "rgba(255,255,255,0.95)", fontWeight: 700, fontSize: "0.82rem", textAlign: "right", minWidth: 0, wordBreak: "break-word", lineHeight: 1.5 }}>
        {children}
      </span>
    </div>
  );

  return (
    <div style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
      <button
        type="button"
        onClick={() => { if (hasDetails) setExpanded(v => !v); }}
        aria-expanded={hasDetails ? expanded : undefined}
        style={{
          width:          "100%",
          display:        "flex",
          alignItems:     "center",
          justifyContent: "space-between",
          gap:            10,
          padding:        "14px 20px",
          minHeight:      56,
          background:     "transparent",
          border:         "none",
          cursor:         hasDetails ? "pointer" : "default",
          textAlign:      "left",
          fontFamily:     "'Source Sans 3', sans-serif",
        }}
      >
        <span style={{ minWidth: 0 }}>
          <span style={{ display: "block", color: "white", fontWeight: 800, fontSize: "1rem", wordBreak: "break-word" }}>
            {position.position}
          </span>
          {subline && (
            <span style={{ display: "block", color: "rgba(255,255,255,0.6)", fontSize: "0.8rem", marginTop: 3, wordBreak: "break-word" }}>
              {subline}
            </span>
          )}
        </span>
        {hasDetails && (
          <span style={{ color: "rgba(255,255,255,0.55)", fontSize: "0.7rem", flexShrink: 0, display: "inline-block", transition: "transform 0.15s", transform: expanded ? "rotate(180deg)" : "none" }}>▼</span>
        )}
      </button>

      {expanded && hasDetails && (
        <div style={{ padding: "0 24px 16px 20px", animation: "expandDown 0.18s ease both" }}>
          {position.minEducation && detailRow("Education", position.minEducation)}
          {position.description && detailRow("Description", position.description)}
          {position.requiredSkills.length > 0 && detailRow(
            "Skills",
            <>
              {position.requiredSkills.map((s, i) => (
                <span key={i} style={{ display: "block" }}>{s}</span>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function AvailablePositionsCard({ positions, venue, isMobile }: {
  positions: SraPosition[];
  venue: string;
  isMobile: boolean;
}) {
  const [search, setSearch] = useState("");
  const [open, setOpen]     = useState(true);

  const showBody = !isMobile || open;
  const count    = positions.length;

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return positions;
    return positions.filter(p =>
      p.position.toLowerCase().includes(q) ||
      p.company.toLowerCase().includes(q) ||
      p.requiredSkills.some(s => s.toLowerCase().includes(q))
    );
  }, [positions, search]);

  const toggleOpen = () => { if (isMobile) setOpen(v => !v); };

  const filterInputStyle: React.CSSProperties = {
    width:        "100%",
    padding:      "10px 14px",
    borderRadius: 8,
    border:       "1.5px solid rgba(255,255,255,0.18)",
    background:   "rgba(255,255,255,0.08)",
    color:        "white",
    fontSize:     "0.85rem",
    fontFamily:   "'Source Sans 3', sans-serif",
    outline:      "none",
    boxSizing:    "border-box",
  };

  return (
    <div style={{ flex: isMobile ? "none" : "0 0 38%", order: isMobile ? 1 : 2, minWidth: 0 }}>
      {/* top: 82 keeps the sticky card clear of the fixed 58px navbar. */}
      <div style={{ position: isMobile ? "static" : "sticky", top: 82 }}>
        <div style={{ background: COLORS.navy, borderRadius: 14, overflow: "hidden", boxShadow: "0 8px 32px rgba(26,29,94,0.18)" }}>
          <div style={{ padding: isMobile && !showBody ? "16px 20px" : isMobile ? "18px 20px 16px" : "24px 24px 20px" }}>
            <div
              onClick={toggleOpen}
              onKeyDown={e => { if (isMobile && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggleOpen(); } }}
              role={isMobile ? "button" : undefined}
              tabIndex={isMobile ? 0 : undefined}
              aria-expanded={isMobile ? open : undefined}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, cursor: isMobile ? "pointer" : "default", marginBottom: showBody ? 14 : 0 }}
            >
              <div style={{ minWidth: 0 }}>
                <span style={{ display: "inline-block", fontSize: "0.68rem", fontWeight: 700, letterSpacing: 3, textTransform: "uppercase", color: COLORS.gold, marginBottom: 8 }}>
                  Job Openings
                </span>
                <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: "1.5rem", color: "white", lineHeight: 1.2, margin: 0 }}>
                  Available Positions
                </h2>
                {isMobile && !showBody && (
                  <p style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.8rem", fontWeight: 700, margin: "6px 0 0" }}>
                    {count} position{count !== 1 ? "s" : ""} — tap to view
                  </p>
                )}
              </div>
              {isMobile && (
                <span style={{ color: COLORS.gold, fontSize: "0.8rem", flexShrink: 0, transition: "transform 0.15s", transform: open ? "rotate(180deg)" : "none", display: "inline-block" }}>▼</span>
              )}
            </div>

            {showBody && (
              <>
                <p style={{ color: "rgba(255,255,255,0.65)", fontSize: "0.82rem", lineHeight: 1.6, margin: "0 0 14px" }}>
                  These are the positions offered at this recruitment activity. Tap a position to see its requirements.
                </p>
                <input
                  type="text"
                  value={search}
                  onChange={e => setSearch(e.target.value)}
                  placeholder="Search position, company, skill…"
                  style={filterInputStyle}
                />
              </>
            )}
          </div>

          {showBody && (
            <>
              <div style={{ maxHeight: isMobile ? "55vh" : "60vh", overflowY: "auto", overscrollBehavior: "contain", WebkitOverflowScrolling: "touch", borderTop: "1px solid rgba(255,255,255,0.08)" }}>
                {filtered.length === 0 ? (
                  <p style={{ color: "rgba(255,255,255,0.55)", fontSize: "0.85rem", padding: "16px 24px", margin: 0 }}>No positions match your search.</p>
                ) : (
                  filtered.map((p, i) => (
                    <PositionInfoRow key={`${p.company}-${p.position}-${i}`} position={p} venue={venue} />
                  ))
                )}
              </div>

              <div style={{ padding: "12px 20px 16px", borderTop: "1px solid rgba(255,255,255,0.1)" }}>
                <p style={{ margin: 0, fontSize: "0.8rem", fontWeight: 800, color: "rgba(255,255,255,0.55)" }}>
                  {count} position{count !== 1 ? "s" : ""} available
                </p>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Deadline badge (header, shown once an event is selected) ──────────────────

function DeadlineBadge({ deadline }: { deadline: string }) {
  const [time, setTime] = useState(() => getTimeRemaining(deadline));

  useEffect(() => {
    setTime(getTimeRemaining(deadline));
    const id = setInterval(() => setTime(getTimeRemaining(deadline)), 1000);
    return () => clearInterval(id);
  }, [deadline]);

  if (time.expired) {
    return (
      <span
        className="peso-deadline"
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: 6,
          background: "rgba(255,255,255,0.12)",
          border: "1px solid rgba(255,255,255,0.25)",
          borderRadius: 999,
          padding: "5px 14px",
          fontSize: "0.8rem",
          fontWeight: 700,
          color: COLORS.gold,
          width: "fit-content",
        }}
      >
        ⏰ Registration closed
      </span>
    );
  }

  const urgent = time.totalMs < 1000 * 60 * 60 * 24; // under 24h left

  const countdownStr = `${time.days > 0 ? `${time.days}d ` : ""}${pad2(time.hours)}:${pad2(time.minutes)}:${pad2(time.seconds)}`;

  return (
    <span
      className="peso-deadline"
      style={{
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        background: urgent ? "rgba(192,21,26,0.35)" : "rgba(255,255,255,0.12)",
        border: `1px solid ${urgent ? "rgba(245,200,66,0.6)" : "rgba(255,255,255,0.25)"}`,
        borderRadius: 999,
        padding: "5px 14px",
        fontSize: "0.8rem",
        fontWeight: 700,
        color: COLORS.gold,
        width: "fit-content",
      }}
    >
      ⏰ Registration closes {formatDeadline(deadline)} — {countdownStr} remaining
    </span>
  );
}

// ── SRA Event Selection Screen ────────────────────────────────────────────────

function SraSelectionScreen({
  events,
  eventsStatus,
  isMobile,
  onSelectSra,
  onReloadEvents,
}: {
  events: SraEvent[];
  eventsStatus: SraEventsStatus;
  isMobile: boolean;
  onSelectSra: (event: SraEvent) => void;
  onReloadEvents: () => void;
}) {
  const [lightboxEvent, setLightboxEvent] = useState<SraEvent | null>(null);

  const messageBox = (children: React.ReactNode) => (
    <div style={{ maxWidth: 560, margin: "0 auto", background: "white", borderRadius: 14, boxShadow: "0 8px 32px rgba(26,29,94,0.08)", padding: isMobile ? "32px 22px" : "44px 40px", textAlign: "center" }}>
      {children}
    </div>
  );

  return (
    <div style={{ maxWidth: 1200, margin: "0 auto", padding: isMobile ? "28px 14px" : "40px 24px" }}>

      {eventsStatus === "loading" && messageBox(
        <>
          <span style={{ display: "inline-block", width: 28, height: 28, border: "3px solid rgba(26,29,94,0.12)", borderTopColor: COLORS.navy, borderRadius: "50%", animation: "spin 0.7s linear infinite", marginBottom: 14 }} />
          <p style={{ color: COLORS.bodyText, fontSize: "0.95rem", margin: 0 }}>Loading recruitment activities…</p>
        </>
      )}

      {eventsStatus === "error" && messageBox(
        <>
          <p style={{ color: COLORS.navy, fontWeight: 700, fontSize: "1.05rem", margin: "0 0 8px" }}>We couldn't load the recruitment activities.</p>
          <p style={{ color: COLORS.bodyText, fontSize: "0.9rem", lineHeight: 1.6, margin: "0 0 20px" }}>
            Please check your internet connection and try again.
          </p>
          <button
            onClick={onReloadEvents}
            style={{ background: COLORS.red, color: "white", border: "none", padding: "12px 28px", minHeight: 44, borderRadius: 8, fontWeight: 700, fontSize: "0.92rem", cursor: "pointer", fontFamily: "'Source Sans 3', sans-serif" }}
          >
            Try again
          </button>
        </>
      )}

      {eventsStatus === "ready" && events.length === 0 && messageBox(
        <>
          <img src={pesoLogo} alt="PESO Capiz" style={{ width: 64, height: 64, objectFit: "contain", marginBottom: 16, opacity: 0.85 }} />
          <p style={{ color: COLORS.navy, fontWeight: 700, fontSize: "1.1rem", margin: "0 0 8px" }}>No recruitment activities are open for pre-registration right now.</p>
          <p style={{ color: COLORS.bodyText, fontSize: "0.9rem", lineHeight: 1.6, margin: 0 }}>
            Please check back soon or follow the PESO Capiz Facebook page for announcements.
          </p>
        </>
      )}

      {/* Cards grid: fixed ~340px cards, centered, as many per row as fit */}
      {eventsStatus === "ready" && events.length > 0 && (
        <div style={{
          display:             "grid",
          gridTemplateColumns: isMobile
            ? "minmax(0, 1fr)"
            : `repeat(auto-fit, minmax(min(300px, 100%), ${events.length === 1 ? 420 : 340}px))`,
          justifyContent:      "center",
          gap:                 isMobile ? 18 : 24,
          maxWidth:            1160,
          margin:              "0 auto",
          alignItems:          "start",
        }}>
          {events.map((event, i) => (
            <SraEventCard
              key={event.id}
              event={event}
              index={i}
              isMobile={isMobile}
              single={events.length === 1}
              onSelect={onSelectSra}
              onViewImage={() => setLightboxEvent(event)}
            />
          ))}
        </div>
      )}

      {/* Full-image lightbox */}
      {lightboxEvent?.image && (
        <ImageLightbox
          src={lightboxEvent.image}
          alt={lightboxEvent.name}
          onClose={() => setLightboxEvent(null)}
        />
      )}
    </div>
  );
}

function SraEventCard({ event, index, isMobile, single = false, onSelect, onViewImage }: {
  event: SraEvent;
  index: number;
  isMobile: boolean;
  single?: boolean;
  onSelect: (event: SraEvent) => void;
  onViewImage: () => void;
}) {
  const [hovered, setHovered]         = useState(false);
  const [imageOk, setImageOk]         = useState(true);
  const [imageLoaded, setImageLoaded] = useState(false);
  const placeholder = PLACEHOLDER_PALETTE[index % PLACEHOLDER_PALETTE.length];

  const showImage = !!event.image && imageOk;
  const canExpand = showImage && imageLoaded;
  const closed    = isDeadlinePassed(event.deadline);

  return (
    <div
      style={{
        background:            "white",
        borderRadius:          14,
        boxShadow:             hovered ? "0 16px 44px rgba(26,29,94,0.18)" : "0 4px 20px rgba(26,29,94,0.1)",
        overflow:              "hidden",
        transition:            "box-shadow 0.2s, transform 0.2s",
        transform:             hovered && !isMobile ? "translateY(-4px)" : "none",
        animation:             `fadeUp 0.35s ease both`,
        animationDelay:        `${index * 0.08}s`,
        opacity:               0,
        animationFillMode:     "forwards",
        minWidth:              0,
      }}
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
    >
      {/* Image / Placeholder banner */}
      <div
        style={{ position: "relative", height: isMobile ? 170 : single ? 240 : 190, overflow: "hidden", background: "rgba(26,29,94,0.04)", cursor: canExpand ? "zoom-in" : "default" }}
        onClick={() => { if (canExpand) onViewImage(); }}
        role={canExpand ? "button" : undefined}
        aria-label={canExpand ? `View full image of ${event.name}` : undefined}
      >
        {showImage && (
          <img
            src={event.image!}
            alt={event.name}
            onLoad={e => {
              const img = e.currentTarget;
              if (img.naturalWidth === 0 || img.naturalHeight === 0) {
                setImageOk(false);
              } else {
                setImageLoaded(true);
              }
            }}
            onError={() => setImageOk(false)}
            style={{
              width:      "100%",
              height:     "100%",
              objectFit:  "cover",
              display:    "block",
              opacity:    imageLoaded ? 1 : 0,
              transition: "opacity 0.25s, transform 0.3s",
              transform:  hovered && !isMobile ? "scale(1.04)" : "scale(1)",
              filter:     closed ? "grayscale(0.6)" : "none",
            }}
          />
        )}

        {/* Placeholder shows by default until the real image finishes loading, or permanently if it fails/doesn't exist */}
        {(!showImage || !imageLoaded) && (
          <div style={{ position: "absolute", inset: 0, width: "100%", height: "100%", background: placeholder.bg, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column", gap: 10 }}>
            <img src={pesoLogo} alt="PESO" style={{ width: 54, height: 54, objectFit: "contain", opacity: 0.7, filter: "brightness(0) invert(1)" }} />
            <span style={{ color: placeholder.accent, fontWeight: 800, fontSize: "0.8rem", letterSpacing: 3, textTransform: "uppercase" }}>P.E.S.O. Capiz</span>
          </div>
        )}

        {/* Gradient overlay, only once the real image is actually showing */}
        {canExpand && (
          <div style={{ position: "absolute", bottom: 0, left: 0, right: 0, height: 70, background: "linear-gradient(to top, rgba(0,0,0,0.45), transparent)", pointerEvents: "none" }} />
        )}

        {/* Closed ribbon */}
        {closed && (
          <div style={{ position: "absolute", top: 12, left: 12, background: COLORS.red, color: "white", fontWeight: 800, fontSize: "0.68rem", letterSpacing: 2, textTransform: "uppercase", padding: "5px 10px", borderRadius: 6, pointerEvents: "none" }}>
            Registration Closed
          </div>
        )}

        {/* Expand hint */}
        {canExpand && (
          <div
            style={{
              position:     "absolute",
              top:          12,
              right:        12,
              width:        34,
              height:       34,
              borderRadius: "50%",
              background:   "rgba(10,11,38,0.5)",
              color:        "white",
              display:      "flex",
              alignItems:   "center",
              justifyContent: "center",
              fontSize:     "0.95rem",
              opacity:      hovered || isMobile ? 1 : 0,
              transition:   "opacity 0.18s",
              pointerEvents: "none",
            }}
          >
            🔍
          </div>
        )}
      </div>

      {/* Card body */}
      <div style={{ padding: isMobile ? "18px 16px 20px" : single ? "22px 26px 24px" : "18px 20px 20px" }}>
        <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: single && !isMobile ? "1.35rem" : "1.15rem", color: COLORS.navy, margin: "0 0 8px", lineHeight: 1.3, wordBreak: "break-word" }}>
          {event.name}
        </h3>

        {/* Date / Time / Venue info */}
        <div style={{ display: "flex", flexDirection: "column", gap: 5, marginBottom: 10 }}>
          <span style={{ fontSize: "0.84rem", color: COLORS.bodyText }}>
            📅 {event.date} &nbsp;·&nbsp; 🕗 {event.time}
          </span>
          <span style={{ fontSize: "0.84rem", color: COLORS.bodyText, wordBreak: "break-word" }}>
            📍 {event.venue}
          </span>
        </div>

        {/* This event's own registration deadline */}
        {event.deadline && (
          <p style={{ margin: "0 0 12px", fontSize: "0.78rem", fontWeight: 700, color: closed ? COLORS.red : "#8a6a00" }}>
            ⏰ {closed ? `Registration closed on ${formatDeadline(event.deadline)}` : `Registration closes ${formatDeadline(event.deadline)}`}
          </p>
        )}
        {!event.deadline && <div style={{ height: 4 }} />}

        {/* Employers & positions the admin listed for this event */}
        <EventPositionsPanel positions={event.positions} isMobile={isMobile} />

        <button
          onClick={() => onSelect(event)}
          disabled={closed}
          style={{ width: "100%", background: closed ? "#ccc" : COLORS.red, color: "white", border: "none", padding: "10px 0", minHeight: 42, borderRadius: 10, fontWeight: 700, fontSize: "0.92rem", cursor: closed ? "not-allowed" : "pointer", fontFamily: "'Source Sans 3', sans-serif", boxShadow: closed ? "none" : "0 3px 14px rgba(192,21,26,0.25)", transition: "background 0.18s", letterSpacing: 0.3 }}
          onMouseEnter={e => { if (!closed) e.currentTarget.style.background = COLORS.redHover; }}
          onMouseLeave={e => { if (!closed) e.currentTarget.style.background = COLORS.red; }}
        >
          {closed ? "Registration Closed" : "Register →"}
        </button>
      </div>
    </div>
  );
}

// ── Success page ──────────────────────────────────────────────────────────────
// Used for both new and returning applicants. A returning applicant also gets
// a "Register for another recruitment activity" button.

function SuccessPage({ form, firstName, isMobile, canRegisterAnother, onRegisterAnother }: {
  form: SraFormState;
  firstName: string;
  isMobile: boolean;
  canRegisterAnother: boolean;
  onRegisterAnother: () => void;
}) {

  return (
    <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? "24px 14px" : "72px 24px" }}>
      <div style={{ background: "white", borderRadius: isMobile ? 16 : 20, boxShadow: "0 20px 64px rgba(26,29,94,0.14)", padding: isMobile ? "28px 18px" : "64px 76px", maxWidth: 1280, width: "100%", animation: "fadeUp 0.4s ease both" }}>
        <div style={{ display: "flex", gap: isMobile ? 28 : 64, flexWrap: "wrap", flexDirection: isMobile ? "column" : "row", alignItems: isMobile ? "center" : "flex-start" }}>

          {/* Left: logo + greeting */}
          <div style={{ flex: isMobile ? "none" : "0 0 360px", textAlign: isMobile ? "center" : "left", display: "flex", flexDirection: "column", alignItems: isMobile ? "center" : "flex-start", maxWidth: "100%" }}>
            <img src={pesoLogo} alt="PESO" style={{ width: isMobile ? 120 : 300, height: isMobile ? 120 : 300, objectFit: "contain", marginBottom: isMobile ? 16 : 24 }} />
            <h1 style={{ ...pageHeading, fontSize: isMobile ? "1.6rem" : "2.4rem", marginBottom: 16, wordBreak: "break-word" }}>You're registered, {firstName}!</h1>
            <p style={{ color: COLORS.bodyText, fontSize: isMobile ? "0.92rem" : "1.05rem", lineHeight: 1.7, margin: 0, wordBreak: "break-word" }}>
              Confirmation sent to <strong style={{ color: COLORS.navy }}>{form.email.trim()}</strong>.
            </p>
          </div>

          {/* Right: summary + reminders.
              In the stacked (mobile) layout the flex-basis would act as a MIN HEIGHT,
              so it's only applied on desktop. */}
          <div style={{ flex: isMobile ? "none" : "1 1 440px", width: "100%", minWidth: 0, display: "flex", flexDirection: "column", gap: isMobile ? 18 : 26 }}>

            {/* Registration summary */}
            <div style={{ background: "rgba(26,29,94,0.03)", border: "1.5px solid rgba(26,29,94,0.09)", borderRadius: 14, padding: isMobile ? "18px 16px" : "26px 30px", textAlign: "left" }}>
              <p style={{ fontSize: "0.78rem", fontWeight: 800, letterSpacing: 2, textTransform: "uppercase", color: COLORS.navy, marginBottom: 18 }}>Event Details:</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 13 }}>
                {([
                  ["Recruitment Activity", form.sraName],
                  ["Date",                 form.sraDate],
                  ["Time",                 form.sraTime],
                  ["Venue",                form.sraVenue],
                ] as [string, string][]).map(([label, value]) => (
                  <div key={label} style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "2px 12px", fontSize: isMobile ? "0.9rem" : "1rem" }}>
                    <span style={{ color: COLORS.mutedText, flexShrink: 0 }}>{label}</span>
                    <span style={{ color: COLORS.navy, fontWeight: 600, textAlign: "right", minWidth: 0, wordBreak: "break-word" }}>{value || "—"}</span>
                  </div>
                ))}
              </div>
            </div>

            {/* Reminder box */}
            <div style={{ background: "rgba(245,200,66,0.10)", border: "1.5px solid rgba(245,200,66,0.35)", borderRadius: 14, padding: isMobile ? "16px 16px" : "24px 30px", textAlign: "left" }}>
              <p style={{ fontSize: "0.78rem", fontWeight: 800, letterSpacing: 2, textTransform: "uppercase", color: "#8a6a00", marginBottom: 14 }}>Important Reminder:</p>
              <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 8 }}>
                {[
                  "Please take a screenshot of this confirmation and present it at the registration area on the day of the recruitment activity as proof of your pre-registration.",
                ].map(r => (
                  <li key={r} style={{ color: COLORS.bodyText, fontSize: isMobile ? "0.86rem" : "0.94rem", lineHeight: 1.6 }}>{r}</li>
                ))}
              </ul>
            </div>

            {canRegisterAnother && (
              <div className="peso-btn-row" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={onRegisterAnother}
                  style={{ background: "transparent", border: "1.5px solid rgba(26,29,94,0.15)", color: COLORS.navy, cursor: "pointer", padding: "12px 22px", minHeight: 46, borderRadius: 8, fontWeight: 700, fontSize: "0.9rem", fontFamily: "'Source Sans 3', sans-serif" }}
                >
                  Register for another recruitment activity
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Event header block (shared by the new-applicant form and the returning view) ──
// Back button, "Registering for" badge, event details strip, and the "closed" notice.

function EventHeader({ isMobile, form, closedDeadline, onBackToEvents }: {
  isMobile: boolean;
  form: SraFormState;
  closedDeadline: string | null;
  onBackToEvents: () => void;
}) {
  return (
    <>
      <button
        onClick={onBackToEvents}
        style={{ background: "transparent", border: "1.5px solid rgba(26,29,94,0.15)", color: COLORS.navy, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6, padding: "10px 14px", minHeight: 40, borderRadius: 7, fontWeight: 700, fontSize: "0.82rem", fontFamily: "'Source Sans 3', sans-serif", transition: "all 0.15s", marginBottom: 20 }}
        onMouseEnter={e => { e.currentTarget.style.background = "rgba(26,29,94,0.04)"; e.currentTarget.style.borderColor = "rgba(26,29,94,0.3)"; }}
        onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.borderColor = "rgba(26,29,94,0.15)"; }}
      >
        ← Change Activity
      </button>

      <div style={{ display: "flex", alignItems: "center", gap: 8, background: "rgba(26,29,94,0.05)", border: "1.5px solid rgba(26,29,94,0.12)", borderRadius: 99, padding: "5px 14px", marginBottom: 18, maxWidth: "100%", width: "fit-content" }}>
        <span style={{ fontSize: "0.68rem", fontWeight: 800, letterSpacing: 2, textTransform: "uppercase", color: COLORS.red, flexShrink: 0 }}>Registering for</span>
        <span style={{ fontSize: "0.88rem", fontWeight: 700, color: COLORS.navy, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", minWidth: 0 }}>{form.sraName}</span>
      </div>

      <div style={{ display: "flex", gap: isMobile ? "6px 14px" : 20, flexWrap: "wrap", marginBottom: 14, padding: isMobile ? "10px 14px" : "12px 16px", background: "rgba(26,29,94,0.03)", border: "1.5px solid rgba(26,29,94,0.08)", borderRadius: 10 }}>
        <span style={{ fontSize: isMobile ? "0.78rem" : "0.83rem", color: COLORS.bodyText }}>📅 <strong style={{ color: COLORS.navy }}>{form.sraDate}</strong></span>
        <span style={{ fontSize: isMobile ? "0.78rem" : "0.83rem", color: COLORS.bodyText }}>🕗 <strong style={{ color: COLORS.navy }}>{form.sraTime}</strong></span>
        <span style={{ fontSize: isMobile ? "0.78rem" : "0.83rem", color: COLORS.bodyText, minWidth: 0, wordBreak: "break-word" }}>📍 <strong style={{ color: COLORS.navy }}>{form.sraVenue}</strong></span>
      </div>

      {closedDeadline && (
        <div style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "12px 16px", marginBottom: 20 }}>
          <p style={{ color: COLORS.red, fontSize: "0.88rem", fontWeight: 700, margin: 0 }}>
            Registration for this recruitment activity closed on {formatDeadline(closedDeadline)}.
          </p>
        </div>
      )}
    </>
  );
}

// ── Returning applicant: "Welcome back" view ─────────────────────────────────
// Shown instead of the personal-information form once the server says the
// verified email already has a registration. Cards: the event header, the
// summary (with editable contact number and address), the list of events
// already registered for, and the action for the event currently selected.

interface ReturningApplicantViewProps {
  applicant: SraReturningApplicant;
  email: string;
  isMobile: boolean;
  form: SraFormState;
  closedDeadline: string | null;
  selectedClosed: boolean;
  submitting: boolean;
  submitError: string | null;
  onUpdateForm: (patch: Partial<SraFormState>) => void;
  onBackToEvents: () => void;
  onChangeEmail: () => void;
  onUpdateDetails: (patch: { contact?: string; address?: string }) => Promise<{ success: boolean; error?: string }>;
  onSubmitReturning: () => void;
}

function ReturningApplicantView({
  applicant, email, isMobile, form, closedDeadline, selectedClosed, submitting, submitError,
  onUpdateForm, onBackToEvents, onChangeEmail, onUpdateDetails, onSubmitReturning,
}: ReturningApplicantViewProps) {

  const alreadyRegistered = applicant.registeredEventIds.includes(form.sraId);
  const submitDisabled    = submitting || !form.consentGiven || selectedClosed || alreadyRegistered;

  const cardStyle: React.CSSProperties = {
    background:   "white",
    borderRadius: isMobile ? 12 : 14,
    boxShadow:    "0 8px 32px rgba(26,29,94,0.08)",
    padding:      isMobile ? "18px 16px" : "32px 36px",
    animation:    "slideIn 0.3s ease both",
  };

  const subHeading: React.CSSProperties = { ...pageHeading, fontSize: "clamp(1.3rem, 3.5vw, 1.7rem)" };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 18 : 24 }}>

      <div className="peso-card" style={cardStyle}>
        <EventHeader isMobile={isMobile} form={form} closedDeadline={closedDeadline} onBackToEvents={onBackToEvents} />
      </div>

      <ApplicantSummaryCard
        applicant={applicant}
        email={email}
        isMobile={isMobile}
        onChangeEmail={onChangeEmail}
        onUpdateDetails={onUpdateDetails}
      />

      <div className="peso-card" style={cardStyle}>
        <span style={labelCaps}>Your Registrations</span>
        <h2 style={subHeading}>Recruitment activities you've registered for</h2>
        {applicant.registrations.length === 0 ? (
          <p style={{ color: COLORS.mutedText, fontSize: "0.88rem", margin: 0 }}>No registrations recorded yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
            {applicant.registrations.map((r, i) => (
              <RegistrationRow key={`${r.eventName}-${i}`} eventName={r.eventName} date={r.date} time={r.time} venue={r.venue} />
            ))}
          </div>
        )}
      </div>

      <div className="peso-card" style={cardStyle}>
        <span style={labelCaps}>{alreadyRegistered ? "Registration Status" : "Register Now"}</span>
        <h2 style={subHeading}>{form.sraName}</h2>

        {alreadyRegistered ? (
          <div style={{ marginTop: 12 }}>
            <div style={{ background: "rgba(63,174,90,0.07)", border: "1.5px solid rgba(63,174,90,0.3)", borderRadius: 10, padding: "16px 18px", animation: "fadeUp 0.25s ease both" }}>
              <p style={{ color: COLORS.greenText, fontWeight: 800, fontSize: "0.95rem", margin: "0 0 6px" }}>
                ✅ You're already registered for this recruitment activity.
              </p>
              <p style={{ color: COLORS.bodyText, fontSize: "0.88rem", lineHeight: 1.6, margin: 0 }}>
                Your confirmation was sent to your email. Please take a screenshot of it and present it at the
                registration area on the day of the recruitment activity.
              </p>
            </div>
            <div className="peso-btn-row" style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 16 }}>
              <button
                type="button"
                onClick={onBackToEvents}
                style={{ background: "transparent", border: "1.5px solid rgba(26,29,94,0.15)", color: COLORS.navy, cursor: "pointer", padding: "12px 22px", minHeight: 46, borderRadius: 8, fontWeight: 700, fontSize: "0.9rem", fontFamily: "'Source Sans 3', sans-serif" }}
              >
                ← Choose another activity
              </button>
            </div>
          </div>
        ) : (
          <>
            <p style={{ ...pageSubtext, marginBottom: 20 }}>
              You don't need to fill out the form again. We'll use the details already on file.
              Review your contact number and address above, then confirm below.
            </p>

            <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
              <SectionDivider title="Data Privacy Consent" />

              <ConsentBox
                checked={form.consentGiven}
                onChange={checked => onUpdateForm({ consentGiven: checked })}
                highlightError={false}
              />

              {submitError && (
                <div style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "12px 16px", animation: "fadeUp 0.25s ease both" }}>
                  <p style={{ color: COLORS.red, fontSize: "0.85rem", margin: 0, wordBreak: "break-word" }}>⚠️ {submitError}</p>
                </div>
              )}

              <div className="peso-btn-row" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  onClick={onSubmitReturning}
                  disabled={submitDisabled}
                  style={{ ...primaryBtn(submitDisabled), justifyContent: "center" }}
                  onMouseEnter={e => { if (!submitDisabled) e.currentTarget.style.background = COLORS.redHover; }}
                  onMouseLeave={e => { if (!submitDisabled) e.currentTarget.style.background = COLORS.red; }}
                >
                  {submitting && <span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid rgba(255,255,255,0.4)", borderTopColor: "white", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />}
                  {submitting ? "Registering…" : "Register for this activity"}
                </button>
              </div>

              {!form.consentGiven && !selectedClosed && (
                <p style={{ color: COLORS.mutedText, fontSize: "0.8rem", marginTop: -4, marginBottom: 0 }}>
                  Please agree to the Data Privacy Consent above to enable registration.
                </p>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// ── Returning applicant: summary card with inline contact/address editor ──────

function ApplicantSummaryCard({
  applicant, email, isMobile, onChangeEmail, onUpdateDetails,
}: {
  applicant: SraReturningApplicant;
  email: string;
  isMobile: boolean;
  onChangeEmail: () => void;
  onUpdateDetails: (patch: { contact?: string; address?: string }) => Promise<{ success: boolean; error?: string }>;
}) {
  const [editing, setEditing]     = useState(false);
  const [contact, setContact]     = useState("");
  const [address, setAddress]     = useState("");
  const [saving, setSaving]       = useState(false);
  const [err, setErr]             = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState(false);

  const contactTrimmed = contact.trim();
  const addressTrimmed = address.trim();
  const contactBad = contactTrimmed ? contactProblem(contactTrimmed) : null;
  const addressBad = addressTrimmed ? addressProblem(addressTrimmed) : null;

  const startEdit = () => {
    setEditing(true);
    setErr(null);
    setSavedNote(false);
  };

  const cancelEdit = () => {
    setEditing(false);
    setContact("");
    setAddress("");
    setErr(null);
  };

  const save = async () => {
    if (saving) return;
    if (!contactTrimmed && !addressTrimmed) {
      setErr("Enter a new contact number or address to update.");
      return;
    }
    if (contactBad) { setErr(contactBad); return; }
    if (addressBad) { setErr(addressBad); return; }

    setSaving(true);
    setErr(null);
    try {
      const patch: { contact?: string; address?: string } = {};
      if (contactTrimmed) patch.contact = contactTrimmed;
      if (addressTrimmed) patch.address = addressTrimmed;
      const res = await onUpdateDetails(patch);
      if (res.success) {
        setEditing(false);
        setContact("");
        setAddress("");
        setSavedNote(true);
      } else {
        setErr(res.error || "We couldn't update your details. Please try again.");
      }
    } catch {
      setErr("We couldn't update your details. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const smallBtn = (primary: boolean, disabled = false): React.CSSProperties => ({
    background:   disabled ? "#ccc" : primary ? COLORS.red : "transparent",
    color:        primary ? "white" : COLORS.navy,
    border:       primary ? "none" : "1.5px solid rgba(26,29,94,0.15)",
    padding:      "0 18px",
    minHeight:    40,
    borderRadius: 7,
    fontWeight:   700,
    fontSize:     "0.82rem",
    cursor:       disabled ? "not-allowed" : "pointer",
    fontFamily:   "'Source Sans 3', sans-serif",
  });

  return (
    <div style={{ background: "white", borderRadius: isMobile ? 12 : 14, boxShadow: "0 8px 32px rgba(26,29,94,0.08)", overflow: "hidden", animation: "slideIn 0.3s ease both" }}>
      <div style={{ background: COLORS.navy, padding: isMobile ? "20px 20px 18px" : "26px 36px 22px" }}>
        <span style={{ display: "inline-block", fontSize: "0.7rem", fontWeight: 700, letterSpacing: 3, textTransform: "uppercase", color: COLORS.gold, marginBottom: 6 }}>
          Welcome Back
        </span>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.4rem, 4vw, 1.9rem)", color: "white", lineHeight: 1.2, margin: "0 0 10px", wordBreak: "break-word" }}>
          {applicant.name || "Applicant"}
        </h1>
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <span style={{ color: "rgba(255,255,255,0.85)", fontSize: "0.85rem", fontWeight: 600, wordBreak: "break-all", minWidth: 0 }}>
            ✓ {email}
          </span>
          <button
            type="button"
            onClick={onChangeEmail}
            style={{ background: "transparent", border: "none", color: COLORS.gold, fontWeight: 700, fontSize: "0.8rem", cursor: "pointer", padding: "6px 2px", fontFamily: "'Source Sans 3', sans-serif" }}
          >
            Use a different email
          </button>
        </div>
      </div>

      <div style={{ padding: isMobile ? "20px 20px 24px" : "26px 36px 30px" }}>
        <p style={{ color: COLORS.bodyText, fontSize: "0.9rem", lineHeight: 1.65, margin: "0 0 20px" }}>
          We found your earlier registration. Here's what we have on file.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "16px 24px" }}>
          <SummaryItem label="Preferred occupation" value={applicant.preferredOccupation || "—"} />
          <SummaryItem label="Highest education" value={applicant.education || "—"} />
          <SummaryItem label="Contact number" value={applicant.contactMasked || "—"} />
          <div style={{ minWidth: 0, gridColumn: "1 / -1" }}>
            <SummaryItem label="Address" value={applicant.address || "—"} />
          </div>
        </div>

        <div style={{ borderTop: "1px solid rgba(26,29,94,0.08)", marginTop: 22, paddingTop: 18 }}>
          {!editing ? (
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <button type="button" onClick={startEdit} style={{ ...smallBtn(false), display: "flex", alignItems: "center", gap: 6 }}>
                ✏️ Update contact number or address
              </button>
              {savedNote && (
                <span style={{ color: COLORS.greenText, fontSize: "0.82rem", fontWeight: 700 }}>
                  ✓ Details updated. Future registrations will use the new details.
                </span>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 14, animation: "expandDown 0.18s ease both" }}>
              <p style={{ color: COLORS.bodyText, fontSize: "0.82rem", margin: 0, lineHeight: 1.55 }}>
                Fill in only what you want to change.
              </p>
              <Field label="New contact number" hint="Leave blank to keep the current one" error={contactBad ?? undefined}>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={SRA_LIMITS.contact}
                  style={fieldInputStyle(!!contactBad)}
                  value={contact}
                  onChange={e => setContact(e.target.value)}
                  placeholder="09XXXXXXXXX"
                />
              </Field>
              <Field
                label="New address"
                hint="Leave blank to keep the current one"
                error={addressBad ?? undefined}
              >
                <input
                  autoComplete="street-address"
                  maxLength={SRA_LIMITS.address}
                  style={fieldInputStyle(!!addressBad)}
                  value={address}
                  onChange={e => setAddress(e.target.value.toUpperCase())}
                  placeholder="HOUSE NO./STREET, DISTRICT/BRGY, MUNICIPALITY/CITY, PROVINCE"
                />
              </Field>

              {err && <p style={{ color: COLORS.red, fontSize: "0.82rem", fontWeight: 600, margin: 0 }}>⚠️ {err}</p>}

              <div className="peso-btn-row" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
                <button type="button" onClick={save} disabled={saving} style={smallBtn(true, saving)}>
                  {saving ? "Saving…" : "Save changes"}
                </button>
                <button type="button" onClick={cancelEdit} disabled={saving} style={smallBtn(false)}>
                  Cancel
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ minWidth: 0 }}>
      <p style={{ ...microLabel, color: COLORS.mutedText, marginBottom: 4 }}>{label}</p>
      <p style={{ color: COLORS.navy, fontWeight: 700, fontSize: "0.92rem", margin: 0, wordBreak: "break-word" }}>{value}</p>
    </div>
  );
}

function RegistrationRow({ eventName, date, time, venue }: { eventName: string; date: string; time: string; venue: string }) {
  const subline = [date, time, venue].filter(Boolean).join(" • ");

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", border: "1.5px solid rgba(26,29,94,0.1)", borderRadius: 8, padding: "12px 14px", background: "rgba(26,29,94,0.02)" }}>
      <span style={{ flex: "1 1 200px", minWidth: 0 }}>
        <span style={{ display: "block", color: COLORS.navy, fontWeight: 700, fontSize: "0.9rem", wordBreak: "break-word" }}>{eventName}</span>
        {subline && (
          <span style={{ display: "block", color: COLORS.bodyText, fontSize: "0.8rem", marginTop: 2, wordBreak: "break-word" }}>{subline}</span>
        )}
      </span>
      <span style={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: 0.8, textTransform: "uppercase", padding: "3px 10px", borderRadius: 99, color: COLORS.greenText, background: "rgba(63,174,90,0.12)", flexShrink: 0 }}>
        ✓ Registered
      </span>
    </div>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function SraSchedulesDesign({
  form, events, eventsStatus, issues, attempted, submitting, submitError, submitSuccess,
  isMobile, formTopRef, emailVerified, returningApplicant, onUpdateForm, onToggleLanguage,
  onSelectSra, onBackToEvents, onReloadEvents, onEmailVerified, onChangeEmail, onSubmit,
  onRegisterAnother, onSubmitReturning, onUpdateDetails,
}: SraSchedulesDesignProps) {

  // Bumped whenever "Change email" is clicked, to force a fresh
  // InlineEmailVerification instance back at idle (the hook has no reset here).
  const [emailWidgetKey, setEmailWidgetKey] = useState(0);

  const handleEmailChangeClick = () => {
    onChangeEmail();
    setEmailWidgetKey(k => k + 1);
  };

  // Checks for EXACT issue messages returned by getSraIssues.
  const hasIssue = (...exactMessages: string[]) =>
    exactMessages.some(msg => issues.includes(msg));

  // Employment sub-question messages start with fixed text (see getEmploymentIssues
  // in SraSchedules.tsx), so they are found by prefix and shown under the right field.
  const firstIssue = (...prefixes: string[]) =>
    issues.find(i => prefixes.some(p => i.startsWith(p)));

  const employmentTypeIssue   = firstIssue("Please select your type of employment");
  const employmentDetailIssue = firstIssue("Employment details");
  const monthsIssue           = firstIssue("Months looking for work");
  const unempReasonIssue      = firstIssue("Please select your reason for unemployment");
  const unempDetailIssue      = firstIssue("Country", "Reason details");

  const isEmployed   = form.employmentStatus === "Employed";
  const isUnemployed = form.employmentStatus === "Unemployed";

  const employedNeedsDetail   = SRA_EMPLOYED_NEEDS_DETAIL.includes(form.employmentType);
  const unemployedNeedsDetail = SRA_UNEMPLOYED_NEEDS_DETAIL.includes(form.unemployedReason);
  const isAbroad              = form.unemployedReason === SRA_UNEMPLOYED_ABROAD;

  // Switching Employed / Unemployed clears the other status's answers.
  const handleEmploymentStatusChange = (value: string) => {
    onUpdateForm({
      employmentStatus: value,
      employmentType: "",
      employmentTypeDetail: "",
      monthsLookingForWork: "",
      unemployedReason: "",
      unemployedReasonDetail: "",
    });
  };

  // Typed boxes are upper-cased like the rest of the form and never keep < or >.
  const cleanDetail = (value: string) => value.toUpperCase().replace(/[<>]/g, "");

  const detailTextareaStyle = (hasError: boolean): React.CSSProperties => ({
    ...fieldInputStyle(hasError),
    minHeight: 78,
    resize: "vertical",
    lineHeight: 1.5,
  });

  const employmentPanelStyle: React.CSSProperties = {
    display: "flex",
    flexDirection: "column",
    gap: 16,
    padding: "16px 18px",
    borderRadius: 10,
    background: "rgba(26,29,94,0.03)",
    border: "1.5px solid rgba(26,29,94,0.08)",
    animation: "expandDown 0.18s ease both",
  };

  // Birthday and contact can fail in more than one way, so show whichever message applies.
  const birthdayIssue = attempted ? getBirthdayIssue(form.birthday) : null;
  const contactIssue  = issues.find(i =>
    i === "Contact number is required." || i === "Please enter a valid contact number."
  );
  const bounds = birthdayPickerBounds();

  const sraSelected    = !!form.sraId;
  const selectedEvent  = events.find(e => e.id === form.sraId);
  const selectedClosed = !!selectedEvent && isDeadlinePassed(selectedEvent.deadline);
  const eventHasPositions = !!selectedEvent && selectedEvent.positions.length > 0;
  const closedDeadline = selectedClosed && selectedEvent?.deadline ? selectedEvent.deadline : null;

  const submitDisabled = submitting || !form.consentGiven || !emailVerified || selectedClosed;
  const consentError   = attempted && !form.consentGiven;

  const educationOptions = SRA_EDUCATION_LEVELS.map(lvl => ({
    value: lvl.label,
    label: lvl.label,
  }));

  const successFirstName = returningApplicant
    ? (returningApplicant.name.trim().split(/\s+/)[0] || "Applicant")
    : form.firstName.trim();

  return (
    <>
      <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Source+Sans+3:wght@300;400;600;700&display=swap" rel="stylesheet" />
      <style>{`
        @keyframes fadeUp     { from { opacity:0; transform:translateY(12px); } to { opacity:1; transform:translateY(0); } }
        @keyframes slideIn    { from { opacity:0; transform:translateY(16px); } to { opacity:1; transform:translateY(0); } }
        @keyframes spin       { to { transform:rotate(360deg); } }
        @keyframes expandDown { from { opacity:0; transform:translateY(-6px); } to { opacity:1; transform:translateY(0); } }
        @keyframes fadeIn     { from { opacity:0; } to { opacity:1; } }
        @keyframes popIn      { from { opacity:0; transform:scale(0.96); } to { opacity:1; transform:scale(1); } }
        * { box-sizing:border-box; }
        body { font-family:'Source Sans 3',sans-serif; background:#fdf8f0; }
        ${RESPONSIVE_CSS}
      `}</style>

      {/* Shared site navbar (fixed, 58px tall). The root div below adds 58px
          of top padding so nothing hides behind it. */}
      <PesoNavbar />

      <div className="peso-root" style={{ minHeight: "100vh", background: "#fdf8f0", padding: "58px 0 80px" }}>

        {/* Sub-bar: page title, selected activity, returning badge and deadline countdown. */}
        <header className="peso-header" style={{ background: COLORS.navy, padding: isMobile ? "10px 14px" : "10px 24px" }}>
          <div style={{ maxWidth: 1180, margin: "0 auto", display: "flex", alignItems: "center", gap: isMobile ? 8 : 12, minHeight: 34, flexWrap: "wrap" }}>
            {!isMobile ? (
              <>
                <span style={{ color: "white", fontSize: "0.9rem", fontWeight: 700, letterSpacing: 0.5 }}>SRA Pre-Registration</span>
                {sraSelected && (
                  <>
                    <span style={{ color: "rgba(255,255,255,0.5)" }}>/</span>
                    <span style={{ color: "rgba(255,255,255,0.75)", fontSize: "0.82rem", fontWeight: 600, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 320 }}>{form.sraName}</span>
                  </>
                )}
              </>
            ) : (
              <span style={{ color: "white", fontSize: "0.8rem", fontWeight: 600, display: "block", minWidth: 0, maxWidth: "100%", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                SRA Pre-Registration{sraSelected ? ` · ${form.sraName}` : ""}
              </span>
            )}
            {sraSelected && returningApplicant && !submitSuccess && (
              <span style={{ marginLeft: isMobile ? 0 : "auto", fontSize: "0.75rem", fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: COLORS.navy, background: COLORS.gold, padding: "4px 12px", borderRadius: 99, whiteSpace: "nowrap" }}>
                Returning Applicant
              </span>
            )}
          </div>
          {/* Each event has its own deadline, so the countdown only shows once one is picked */}
          {sraSelected && !submitSuccess && selectedEvent?.deadline && (
            <div style={{ maxWidth: 1180, margin: "0 auto", marginTop: 8 }}>
              <DeadlineBadge deadline={selectedEvent.deadline} />
            </div>
          )}
        </header>

        {/* ── Body ── */}
        {submitSuccess ? (
          <SuccessPage
            form={form}
            firstName={successFirstName}
            isMobile={isMobile}
            canRegisterAnother={!!returningApplicant}
            onRegisterAnother={onRegisterAnother}
          />
        ) : !sraSelected ? (
          <SraSelectionScreen
            events={events}
            eventsStatus={eventsStatus}
            isMobile={isMobile}
            onSelectSra={onSelectSra}
            onReloadEvents={onReloadEvents}
          />
        ) : (
          <div style={{ maxWidth: eventHasPositions ? 1180 : 860, margin: "0 auto", padding: isMobile ? "20px 14px 0" : "40px 24px 0" }}>

            {/* Form (new applicant) or Welcome-back view (returning applicant) */}
            <div
              ref={formTopRef}
              style={{ display: "flex", gap: isMobile ? 18 : 28, flexDirection: isMobile ? "column" : "row", alignItems: isMobile ? "stretch" : "flex-start", scrollMarginTop: 80 }}
            >
              <div style={{ flex: isMobile ? "none" : "1 1 0%", order: isMobile ? 2 : 1, minWidth: 0 }}>
              {returningApplicant ? (
                <ReturningApplicantView
                  applicant={returningApplicant}
                  email={form.email}
                  isMobile={isMobile}
                  form={form}
                  closedDeadline={closedDeadline}
                  selectedClosed={selectedClosed}
                  submitting={submitting}
                  submitError={submitError}
                  onUpdateForm={onUpdateForm}
                  onBackToEvents={onBackToEvents}
                  onChangeEmail={handleEmailChangeClick}
                  onUpdateDetails={onUpdateDetails}
                  onSubmitReturning={onSubmitReturning}
                />
              ) : (
              <div className="peso-card" style={{ background: "white", borderRadius: isMobile ? 12 : 14, boxShadow: "0 8px 32px rgba(26,29,94,0.08)", padding: isMobile ? "18px 16px" : "32px 36px", animation: "slideIn 0.3s ease both" }}>

                <EventHeader isMobile={isMobile} form={form} closedDeadline={closedDeadline} onBackToEvents={onBackToEvents} />

                <span style={labelCaps}>SRA Pre-Registration</span>
                <h1 style={pageHeading}>Personal Information</h1>
                <p style={pageSubtext}>
                  Please fill out the required details and information. Indicate “N/A” if not applicable.
                </p>

                <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>

                  {/* Name */}
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <Field label="First Name" required style={{ flex: isMobile ? "1 1 100%" : "1 1 200px" }} error={hasIssue("First name is required.") ? "First name is required." : undefined}>
                      <input style={fieldInputStyle(hasIssue("First name is required."))} value={form.firstName} maxLength={SRA_LIMITS.name} autoComplete="given-name" onChange={e => onUpdateForm({ firstName: e.target.value.toUpperCase() })} placeholder="JUAN" />
                    </Field>
                    <Field label="Middle Name" required style={{ flex: isMobile ? "1 1 100%" : "1 1 160px" }} error={hasIssue("Middle name is required.") ? "Middle name is required." : undefined}>
                      <input style={fieldInputStyle(hasIssue("Middle name is required."))} value={form.middleName} maxLength={SRA_LIMITS.name} autoComplete="additional-name" onChange={e => onUpdateForm({ middleName: e.target.value.toUpperCase() })} placeholder="SANTOS" />
                    </Field>
                    <Field label="Last Name" required style={{ flex: isMobile ? "1 1 100%" : "1 1 200px" }} error={hasIssue("Last name is required.") ? "Last name is required." : undefined}>
                      <input style={fieldInputStyle(hasIssue("Last name is required."))} value={form.lastName} maxLength={SRA_LIMITS.name} autoComplete="family-name" onChange={e => onUpdateForm({ lastName: e.target.value.toUpperCase() })} placeholder="DELA CRUZ" />
                    </Field>
                  </div>

                  {/* Email (inline verification widget) + Contact */}
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <Field
                      label="Email Address"
                      required
                      style={{ flex: isMobile ? "1 1 100%" : "1 1 240px" }}
                      error={hasIssue("Please verify your email before continuing.") ? "Please verify your email before continuing." : undefined}
                    >
                      <InlineEmailVerification
                        key={emailWidgetKey}
                        formLabel={form.sraName || "SRA Registration"}
                        otpUrl={SRA_SUBMIT_URL}
                        onVerified={onEmailVerified}
                        onChangeEmail={handleEmailChangeClick}
                      />
                    </Field>
                    <Field label="Contact Number" required style={{ flex: isMobile ? "1 1 100%" : "1 1 180px" }} error={contactIssue}>
                      <input type="tel" inputMode="tel" autoComplete="tel" style={fieldInputStyle(!!contactIssue)} value={form.contact} maxLength={SRA_LIMITS.contact} onChange={e => onUpdateForm({ contact: e.target.value.toUpperCase() })} placeholder="09XXXXXXXXX" />
                    </Field>
                  </div>

                  {/* Address */}
                  <Field label="Address ( House No./street, District/Brgy, Municipality/City, Province )" required error={hasIssue("Address is required.") ? "Address is required." : undefined}>
                    <input
                      style={fieldInputStyle(hasIssue("Address is required."))}
                      value={form.address}
                      maxLength={SRA_LIMITS.address}
                      autoComplete="street-address"
                      onChange={e => onUpdateForm({ address: e.target.value.toUpperCase() })}
                      placeholder="HOUSE NO./STREET, DISTRICT/BRGY, MUNICIPALITY/CITY, PROVINCE"
                    />
                  </Field>

                  <SectionDivider title="Personal Profile" />

                  {/* Birthday + Sex + Civil Status */}
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <Field label="Birthday" required style={{ flex: isMobile ? "1 1 100%" : "1 1 180px" }} error={birthdayIssue ?? undefined}>
                      <input type="date" min={bounds.min} max={bounds.max} style={fieldInputStyle(!!birthdayIssue)} value={form.birthday} onChange={e => onUpdateForm({ birthday: e.target.value })} />
                    </Field>
                    {/* getSraIssues words this one "Gender is required." */}
                    <Field label="Sex" required style={{ flex: isMobile ? "1 1 100%" : "1 1 180px" }} error={hasIssue("Gender is required.") ? "Sex is required." : undefined}>
                      <select style={fieldInputStyle(hasIssue("Gender is required."))} value={form.gender} onChange={e => onUpdateForm({ gender: e.target.value })}>
                        <option value="">Select Sex</option>
                        {SRA_GENDER_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
                      </select>
                    </Field>
                    <Field label="Civil Status" required style={{ flex: isMobile ? "1 1 100%" : "1 1 180px" }} error={hasIssue("Civil status is required.") ? "Civil status is required." : undefined}>
                      <select style={fieldInputStyle(hasIssue("Civil status is required."))} value={form.civilStatus} onChange={e => onUpdateForm({ civilStatus: e.target.value })}>
                        <option value="">Select civil status</option>
                        {SRA_CIVIL_OPTIONS.map(c => <option key={c} value={c}>{c}</option>)}
                      </select>
                    </Field>
                  </div>

                  {/* Disability */}
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <Field label="Disability" required style={{ flex: isMobile ? "1 1 100%" : "1 1 180px" }} error={hasIssue("Please indicate if you have a disability.") ? "Please indicate if you have a disability." : undefined}>
                      <select style={fieldInputStyle(hasIssue("Please indicate if you have a disability."))} value={form.hasDisability} onChange={e => onUpdateForm({ hasDisability: e.target.value, ...(e.target.value !== "Yes" ? { disabilityDetails: "" } : {}) })}>
                        <option value="">Select an option</option>
                        {SRA_DISABILITY_OPTIONS.map(d => <option key={d} value={d}>{d}</option>)}
                      </select>
                    </Field>
                    {form.hasDisability === "Yes" && (
                      <Field label="Please specify (optional)" style={{ flex: isMobile ? "1 1 100%" : "2 1 240px" }}>
                        <input style={inputStyle} value={form.disabilityDetails} maxLength={SRA_LIMITS.disabilityDetails} onChange={e => onUpdateForm({ disabilityDetails: e.target.value.toUpperCase() })} placeholder="E.G. VISUAL IMPAIRMENT, MOBILITY IMPAIRMENT, ETC." />
                      </Field>
                    )}
                  </div>

                  {/* Employment + OFW + 4Ps */}
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <Field label="Employment Status" required style={{ flex: isMobile ? "1 1 100%" : "1 1 180px" }} error={hasIssue("Employment status is required.") ? "Employment status is required." : undefined}>
                      <select style={fieldInputStyle(hasIssue("Employment status is required."))} value={form.employmentStatus} onChange={e => handleEmploymentStatusChange(e.target.value)}>
                        <option value="">Select status</option>
                        {SRA_EMPLOYMENT_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </Field>
                    <Field label="Are you an OFW?" required style={{ flex: isMobile ? "1 1 100%" : "1 1 180px" }} error={hasIssue("OFW status is required.") ? "OFW status is required." : undefined}>
                      <select style={fieldInputStyle(hasIssue("OFW status is required."))} value={form.ofwStatus} onChange={e => onUpdateForm({ ofwStatus: e.target.value })}>
                        <option value="">Select status</option>
                        {SRA_OFW_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </Field>
                    <Field label="4Ps Beneficiary" required hint="Pantawid Pamilyang Pilipino Program" style={{ flex: isMobile ? "1 1 100%" : "1 1 180px" }} error={hasIssue("Please indicate if you are a 4Ps beneficiary.") ? "Please indicate if you are a 4Ps beneficiary." : undefined}>
                      <select style={fieldInputStyle(hasIssue("Please indicate if you are a 4Ps beneficiary."))} value={form.fourPsBeneficiary} onChange={e => onUpdateForm({ fourPsBeneficiary: e.target.value })}>
                        <option value="">Select an option</option>
                        {SRA_FOURPS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                      </select>
                    </Field>
                  </div>

                  {/* Employed: type of employment (+ details for Self-employed / Other) */}
                  {isEmployed && (
                    <div style={employmentPanelStyle}>
                      <Field label="Type of Employment" required error={employmentTypeIssue}>
                        <select
                          style={fieldInputStyle(!!employmentTypeIssue)}
                          value={form.employmentType}
                          onChange={e => {
                            const v = e.target.value;
                            onUpdateForm({
                              employmentType: v,
                              ...(SRA_EMPLOYED_NEEDS_DETAIL.includes(v) ? {} : { employmentTypeDetail: "" }),
                            });
                          }}
                        >
                          <option value="">Select type of employment</option>
                          {SRA_EMPLOYED_TYPE_OPTIONS.map(t => (
                            <option key={t} value={t}>
                              {SRA_EMPLOYED_NEEDS_DETAIL.includes(t) ? `${t} (please specify)` : t}
                            </option>
                          ))}
                        </select>
                      </Field>

                      {employedNeedsDetail && (
                        <Field label="Please specify" required error={employmentDetailIssue}>
                          <textarea
                            style={detailTextareaStyle(!!employmentDetailIssue)}
                            value={form.employmentTypeDetail}
                            maxLength={SRA_MAX_FREE_TEXT_CHARS}
                            onChange={e => onUpdateForm({ employmentTypeDetail: cleanDetail(e.target.value) })}
                            placeholder={form.employmentType === "Self-employed" ? "E.G. SARI-SARI STORE OWNER" : "PLEASE SPECIFY YOUR TYPE OF EMPLOYMENT"}
                          />
                          <WordCountHint value={form.employmentTypeDetail} />
                        </Field>
                      )}
                    </div>
                  )}

                  {/* Unemployed: months looking for work + reason (+ details for Abroad / Others) */}
                  {isUnemployed && (
                    <div style={employmentPanelStyle}>
                      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                        <Field
                          label="How long have you been looking for work? (months)"
                          required
                          hint={`0 to ${SRA_MAX_MONTHS_LOOKING}`}
                          style={{ flex: isMobile ? "1 1 100%" : "1 1 240px" }}
                          error={monthsIssue}
                        >
                          <input
                            type="text"
                            inputMode="numeric"
                            autoComplete="off"
                            maxLength={3}
                            style={fieldInputStyle(!!monthsIssue)}
                            value={form.monthsLookingForWork}
                            onChange={e => onUpdateForm({ monthsLookingForWork: e.target.value.replace(/\D/g, "").slice(0, 3) })}
                            placeholder="e.g. 6"
                          />
                        </Field>

                        <Field label="Reason for Unemployment" required style={{ flex: isMobile ? "1 1 100%" : "1 1 240px" }} error={unempReasonIssue}>
                          <select
                            style={fieldInputStyle(!!unempReasonIssue)}
                            value={form.unemployedReason}
                            onChange={e => onUpdateForm({ unemployedReason: e.target.value, unemployedReasonDetail: "" })}
                          >
                            <option value="">Select a reason</option>
                            {SRA_UNEMPLOYED_REASON_OPTIONS.map(r => (
                              <option key={r} value={r}>
                                {r === SRA_UNEMPLOYED_ABROAD
                                  ? `${r} \u2014 specify country`
                                  : SRA_UNEMPLOYED_NEEDS_DETAIL.includes(r)
                                    ? `${r}, please specify`
                                    : r}
                              </option>
                            ))}
                          </select>
                        </Field>
                      </div>

                      {unemployedNeedsDetail && (
                        isAbroad ? (
                          <Field label="Specify country" required error={unempDetailIssue}>
                            <input
                              style={fieldInputStyle(!!unempDetailIssue)}
                              value={form.unemployedReasonDetail}
                              maxLength={SRA_MAX_FREE_TEXT_CHARS}
                              onChange={e => onUpdateForm({ unemployedReasonDetail: cleanDetail(e.target.value) })}
                              placeholder="E.G. SAUDI ARABIA"
                            />
                            <WordCountHint value={form.unemployedReasonDetail} />
                          </Field>
                        ) : (
                          <Field label="Please specify" required error={unempDetailIssue}>
                            <textarea
                              style={detailTextareaStyle(!!unempDetailIssue)}
                              value={form.unemployedReasonDetail}
                              maxLength={SRA_MAX_FREE_TEXT_CHARS}
                              onChange={e => onUpdateForm({ unemployedReasonDetail: cleanDetail(e.target.value) })}
                              placeholder="PLEASE SPECIFY YOUR REASON"
                            />
                            <WordCountHint value={form.unemployedReasonDetail} />
                          </Field>
                        )
                      )}
                    </div>
                  )}

                  <SectionDivider title="Educational Background" />

                  {/* Educational Attainment */}
                  <Field label="Educational Attainment" required error={hasIssue("Educational attainment is required.") ? "Educational attainment is required." : undefined}>
                    <ScrollSelect
                      value={form.educationalAttainment}
                      placeholder="Select your highest attainment"
                      options={educationOptions}
                      onChange={v => onUpdateForm({ educationalAttainment: v })}
                      hasError={hasIssue("Educational attainment is required.")}
                      visibleRows={6}
                    />
                  </Field>

                  {/* School + Degree */}
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <Field label="School" required style={{ flex: isMobile ? "1 1 100%" : "1 1 240px" }} error={hasIssue("School name is required.") ? "School name is required." : undefined}>
                      <input
                        style={fieldInputStyle(hasIssue("School name is required."))}
                        value={form.school}
                        maxLength={SRA_LIMITS.school}
                        onChange={e => onUpdateForm({ school: e.target.value.toUpperCase() })}
                        placeholder="E.G. FILAMER CHRISTIAN UNIVERSITY"
                      />
                    </Field>
                    <Field label="Degree / Course" required hint="Pick from list or type your own" style={{ flex: isMobile ? "1 1 100%" : "1 1 240px" }} error={hasIssue("Degree/Course is required.") ? "Degree/Course is required." : undefined}>
                      <DegreeCombobox
                        value={form.degree}
                        onChange={v => onUpdateForm({ degree: v })}
                        hasError={hasIssue("Degree/Course is required.")}
                      />
                    </Field>
                  </div>

                  <SectionDivider title="Job Preferences" />

                  {/* Preferred Occupation + Location */}
                  <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
                    <Field label="Preferred Occupation" required style={{ flex: isMobile ? "1 1 100%" : "1 1 240px" }} error={hasIssue("Preferred occupation is required.") ? "Preferred occupation is required." : undefined}>
                      <input style={fieldInputStyle(hasIssue("Preferred occupation is required."))} value={form.preferredOccupation} maxLength={SRA_LIMITS.occupation} onChange={e => onUpdateForm({ preferredOccupation: e.target.value.toUpperCase() })} placeholder="E.G. CASHIER, OFFICE STAFF, DRIVER" />
                    </Field>
                    <Field label="Preferred Work Location" required style={{ flex: isMobile ? "1 1 100%" : "1 1 240px" }} error={hasIssue("Preferred work location is required.") ? "Preferred work location is required." : undefined}>
                      <input style={fieldInputStyle(hasIssue("Preferred work location is required."))} value={form.preferredWorkLocation} maxLength={SRA_LIMITS.location} onChange={e => onUpdateForm({ preferredWorkLocation: e.target.value.toUpperCase() })} placeholder="E.G. ROXAS CITY, CAPIZ" />
                    </Field>
                  </div>

                  {/* Language Proficiency */}
                  <Field label="Language Proficiency" required error={hasIssue("Please select at least one language you're proficient in.") ? "Please select at least one language you're proficient in." : undefined}>
                    <p style={{ color: COLORS.bodyText, fontSize: "0.85rem", marginBottom: 10, marginTop: -4 }}>
                      Select all languages you can speak/write proficiently.
                    </p>
                    <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
                      {SRA_LANGUAGE_OPTIONS.map(lang => {
                        const checked     = form.languages.includes(lang);
                        const errorBorder = hasIssue("Please select at least one language you're proficient in.") && !checked;
                        return (
                          <label key={lang} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", fontSize: "0.88rem", color: COLORS.navy, fontWeight: 600, border: `1.5px solid ${checked ? "rgba(26,29,94,0.3)" : errorBorder ? "rgba(192,21,26,0.3)" : "rgba(26,29,94,0.12)"}`, background: checked ? "rgba(26,29,94,0.05)" : "transparent", borderRadius: 999, padding: "9px 16px", minHeight: 42, transition: "all 0.15s" }}>
                            <input type="checkbox" checked={checked} onChange={() => onToggleLanguage(lang)} style={{ width: 18, height: 18, accentColor: COLORS.navy, cursor: "pointer" }} />
                            {lang}
                          </label>
                        );
                      })}
                    </div>
                    {form.languages.includes("Others") && (
                      <input style={{ ...inputStyle, marginTop: 10, border: hasIssue("Please specify your other language(s).") ? "1.5px solid #c0151a" : inputBorder }} value={form.otherLanguage} maxLength={SRA_LIMITS.otherLanguage} onChange={e => onUpdateForm({ otherLanguage: e.target.value.toUpperCase() })} placeholder="PLEASE SPECIFY OTHER LANGUAGE(S)" />
                    )}
                  </Field>

                  <SectionDivider title="Data Privacy Consent" />

                  <ConsentBox
                    checked={form.consentGiven}
                    onChange={checked => onUpdateForm({ consentGiven: checked })}
                    highlightError={consentError}
                  />

                  {/* Validation summary */}
                  {attempted && issues.length > 0 && (
                    <div style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "14px 18px", animation: "fadeUp 0.25s ease both" }}>
                      <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.85rem", marginBottom: 6 }}>Please fix the following before submitting:</p>
                      <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4 }}>
                        {issues.map((issue, i) => <li key={i} style={{ color: COLORS.bodyText, fontSize: "0.83rem", lineHeight: 1.5 }}>{issue}</li>)}
                      </ul>
                    </div>
                  )}

                  {/* Submit error */}
                  {submitError && (
                    <div style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "12px 16px" }}>
                      <p style={{ color: COLORS.red, fontSize: "0.85rem", margin: 0, wordBreak: "break-word" }}>⚠️ Submission failed: {submitError}</p>
                    </div>
                  )}

                  {/* Submit button */}
                  <div className="peso-btn-row" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: isMobile ? "stretch" : "center", flexDirection: isMobile ? "column-reverse" : "row" }}>
                    <button
                      type="button"
                      onClick={onSubmit}
                      disabled={submitDisabled}
                      style={{ ...primaryBtn(submitDisabled), width: isMobile ? "100%" : "auto", justifyContent: "center", alignSelf: isMobile ? "stretch" : "flex-start" }}
                      onMouseEnter={e => { if (!submitDisabled) e.currentTarget.style.background = COLORS.redHover; }}
                      onMouseLeave={e => { if (!submitDisabled) e.currentTarget.style.background = COLORS.red; }}
                    >
                      {submitting && <span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid rgba(255,255,255,0.4)", borderTopColor: "white", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />}
                      {submitting ? "Registering…" : "Submit"}
                    </button>
                  </div>

                </div>
              </div>
              )}
              </div>

              {/* Blue card: lists the positions offered at this event (read-only) */}
              {selectedEvent && eventHasPositions && (
                <AvailablePositionsCard
                  positions={selectedEvent.positions}
                  venue={selectedEvent.venue}
                  isMobile={isMobile}
                />
              )}
            </div>

          </div>
        )}
      </div>
      <Footer />
    </>
  );
}