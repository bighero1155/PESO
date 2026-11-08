/* eslint-disable react-refresh/only-export-components */
import { useState, useEffect, useMemo, useRef } from "react";
import pesoLogo from "/assets/peso-logo.png";
import isEmail from "validator/lib/isEmail";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import PesoNavbar from "./PesoNavbar";
import {
  EDUCATION_LEVELS,
  GENDER_OPTIONS,
  CIVIL_STATUS_OPTIONS,
  DISABILITY_OPTIONS,
  EMPLOYMENT_STATUS_OPTIONS,
  EMPLOYED_TYPE_OPTIONS,
  EMPLOYED_NEEDS_DETAIL,
  UNEMPLOYED_REASON_OPTIONS,
  UNEMPLOYED_ABROAD,
  UNEMPLOYED_NEEDS_DETAIL,
  MAX_FREE_TEXT_WORDS,
  MAX_FREE_TEXT_CHARS,
  MAX_MONTHS_LOOKING,
  countWords,
  OFW_STATUS_OPTIONS,
  FOUR_PS_OPTIONS,
  LANGUAGE_OPTIONS,
  DEGREE_OPTIONS,
  JOBS_SUBMIT_URL,
  LIMITS,
  isValidGDriveLink,
  getStep1Issues,
  getMatchPercent,
  expiryLabel,
  daysUntilExpiry,
  type JobListing,
  type FormState,
  type JobResult,
  type ReturningApplicant,
} from "./Jobs";
import { useEmailVerification } from "../../email/Emailverification";
import Footer from "../pages/Footer";

// ── Props ─────────────────────────────────────────────────────────────────────

export interface JobsDesignProps {
  step: 1 | 2;
  isMobile: boolean;
  form: FormState;
  jobs: JobListing[];
  jobsLoading: boolean;
  jobsError: string | null;
  chosenJobIds: string[];
  jobResults: JobResult[];
  submitted: boolean;
  submitting: boolean;
  submitError: string | null;
  submitSuccess: boolean;
  qualifiedResults: JobResult[];
  notQualifiedResults: JobResult[];
  formTopRef: React.RefObject<HTMLDivElement | null>;
  appliedJobIds: string[];
  step1Attempted: boolean;
  emailVerified: boolean;
  // Returning applicant (email already in the sheet). null = new applicant.
  returningApplicant: ReturningApplicant | null;
  onUpdateForm: (patch: Partial<FormState>) => void;
  onToggleSkill: (skill: string) => void;
  onToggleLanguage: (lang: string) => void;
  onToggleChosenJob: (id: string) => void;
  onRetryJobs: () => void;
  onEmailVerified: (email: string, token: string, returningApplicant: ReturningApplicant | null) => void;
  onChangeEmail: () => void;
  onNext: () => void;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onNavigateHome: () => void;
  // Returning applicant actions
  onSubmitReturning: () => void;
  onUpdateDetails: (patch: { contact?: string; resumeLink?: string }) => Promise<{ success: boolean; error?: string }>;
}

// ── Shared design tokens ───────────────────────────────────────────────────────

const COLORS = {
  red: "#c0151a",
  redHover: "#a01015",
  navy: "#1a1d5e",
  gold: "#f5c842",
  green: "#3fae5a",
  greenText: "#2f8a48",
  amberText: "#b8860b",
  bodyText: "#5a5a7a",
  mutedText: "#9a9ab0",
};

const inputBorder = "1.5px solid rgba(26,29,94,0.15)";

export const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 14px",
  borderRadius: 8,
  border: inputBorder,
  fontSize: "0.92rem",
  fontFamily: "'Source Sans 3', sans-serif",
  color: COLORS.navy,
  outline: "none",
  background: "white",
};

const labelCaps: React.CSSProperties = {
  display: "inline-block",
  fontSize: "0.72rem",
  fontWeight: 700,
  letterSpacing: 4,
  textTransform: "uppercase",
  color: COLORS.red,
  marginBottom: 10,
};

const pageHeading: React.CSSProperties = {
  fontFamily: "'Playfair Display', serif",
  fontSize: "clamp(1.6rem, 4vw, 2.2rem)",
  color: COLORS.navy,
  marginBottom: 8,
};

const pageSubtext: React.CSSProperties = {
  color: COLORS.bodyText,
  fontSize: "0.95rem",
  lineHeight: 1.65,
  marginBottom: 28,
  maxWidth: 520,
};

const primaryButtonStyle = (disabled: boolean): React.CSSProperties => ({
  marginTop: 8,
  alignSelf: "flex-start",
  display: "flex",
  alignItems: "center",
  gap: 10,
  background: disabled ? "#ccc" : COLORS.red,
  color: "white",
  border: "none",
  padding: "13px 32px",
  borderRadius: 8,
  fontWeight: 700,
  fontSize: "0.95rem",
  cursor: disabled ? "not-allowed" : "pointer",
  boxShadow: disabled ? "none" : "0 4px 16px rgba(192,21,26,0.3)",
  transition: "background 0.2s",
  letterSpacing: 0.3,
});

const microLabel: React.CSSProperties = {
  color: COLORS.navy,
  fontSize: "0.7rem",
  letterSpacing: 1.5,
  textTransform: "uppercase",
  fontWeight: 800,
  marginBottom: 10,
};

// Same rule the server uses for contact numbers (Jobs.gs PHONE_RE).
const PHONE_RE = /^[+0-9][0-9 ()+-]{6,19}$/;

// ── Responsive CSS ─────────────────────────────────────────────────────────────
// Inline styles can't use media queries, so the layout tweaks for small screens
// live here and are attached through className hooks (peso-*).

const RESPONSIVE_CSS = `
  html, body { -webkit-text-size-adjust: 100%; }
  .peso-root img { max-width: 100%; }
  .peso-header-inner { flex-wrap: wrap; row-gap: 10px; }
  .peso-steps { margin-left: auto; display: flex; align-items: center; gap: 8px; }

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
    .peso-header { padding: 12px 16px !important; }
    .peso-steps { margin-left: 0; width: 100%; }
    .peso-steps .peso-step-connector { flex: 1 1 auto !important; width: auto !important; }

    .peso-card { padding: 20px 16px !important; }
    .peso-field { flex: 1 1 100% !important; min-width: 0 !important; }

    .peso-root input:not([type="checkbox"]),
    .peso-root select { min-height: 44px; }
    .peso-root input[type="date"] { min-width: 0; max-width: 100%; display: block; }

    .peso-btn-row { flex-direction: column !important; align-items: stretch !important; }
    .peso-btn-row > button { width: 100%; justify-content: center; align-self: stretch !important; min-height: 46px; }
    .peso-primary-btn { width: 100%; justify-content: center; min-height: 46px; }

    .peso-job-details { padding-left: 14px !important; }
    .peso-banner { padding: 16px 14px !important; }
    .peso-closed-card { padding: 32px 20px 28px !important; }
  }
`;

// ── Custom scrollable dropdown: plain select (no typing) ──────────────────────

interface ScrollSelectProps {
  value: string;
  placeholder: string;
  options: { value: string; label: string }[];
  onChange: (value: string) => void;
  hasError?: boolean;
  visibleRows?: number;
}

function ScrollSelect({
  value,
  placeholder,
  options,
  onChange,
  hasError = false,
  visibleRows = 6,
}: ScrollSelectProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedLabel = options.find(o => o.value === value)?.label ?? "";
  const ROW_HEIGHT = 44;

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const idx = options.findIndex(o => o.value === value);
        const next = e.key === "ArrowDown"
          ? Math.min(idx + 1, options.length - 1)
          : Math.max(idx - 1, 0);
        if (options[next]) onChange(options[next].value);
      }
      if (e.key === "Enter") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("touchstart", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, options, value, onChange]);

  const triggerStyle: React.CSSProperties = {
    ...inputStyle,
    border: hasError ? "1.5px solid #c0151a" : open ? `1.5px solid ${COLORS.navy}` : inputBorder,
    cursor: "pointer",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    userSelect: "none",
    transition: "border-color 0.15s",
    boxSizing: "border-box",
    minHeight: 44,
  };

  const panelStyle: React.CSSProperties = {
    position: "absolute",
    top: "calc(100% + 4px)",
    left: 0,
    right: 0,
    background: "white",
    border: `1.5px solid ${COLORS.navy}`,
    borderRadius: 8,
    boxShadow: "0 8px 24px rgba(26,29,94,0.13)",
    zIndex: 999,
    overflowY: "auto",
    WebkitOverflowScrolling: "touch",
    overscrollBehavior: "contain",
    maxHeight: `min(${ROW_HEIGHT * visibleRows}px, 50vh)`,
    animation: "expandDown 0.15s ease both",
  };

  const optionStyle = (isSelected: boolean, isHovered: boolean): React.CSSProperties => ({
    padding: "0 14px",
    minHeight: ROW_HEIGHT,
    display: "flex",
    alignItems: "center",
    fontSize: "0.92rem",
    fontFamily: "'Source Sans 3', sans-serif",
    color: isSelected ? COLORS.red : COLORS.navy,
    fontWeight: isSelected ? 700 : 400,
    background: isSelected ? "rgba(192,21,26,0.05)" : isHovered ? "rgba(26,29,94,0.04)" : "transparent",
    cursor: "pointer",
    transition: "background 0.1s",
    boxSizing: "border-box",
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
            <HoverOption
              key={opt.value}
              label={opt.label}
              isSelected={opt.value === value}
              style={optionStyle}
              onClick={() => { onChange(opt.value); setOpen(false); }}
            />
          ))}
        </div>
      )}
    </div>
  );
}

// ── Degree / Course combobox with search + "Type my own" ──────────────────────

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
    if (value && !DEGREE_OPTIONS.includes(value)) {
      setOwnMode(true);
      setOwnText(value);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const filtered = query.trim()
    ? DEGREE_OPTIONS.filter(d => d.toLowerCase().includes(query.toLowerCase()))
    : DEGREE_OPTIONS;

  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent | TouchEvent) => {
      if (!containerRef.current?.contains(e.target as Node)) {
        if (ownMode && ownText.trim()) onChange(ownText.trim());
        setOpen(false);
      }
    };
    document.addEventListener("mousedown", handler);
    document.addEventListener("touchstart", handler);
    return () => {
      document.removeEventListener("mousedown", handler);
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
    position: "absolute",
    top: "calc(100% + 4px)",
    left: 0,
    right: 0,
    background: "white",
    border: `1.5px solid ${COLORS.navy}`,
    borderRadius: 8,
    boxShadow: "0 8px 24px rgba(26,29,94,0.13)",
    zIndex: 999,
    overflow: "hidden",
    animation: "expandDown 0.15s ease both",
  };

  const optStyle = (sel: boolean, hov: boolean): React.CSSProperties => ({
    padding: "0 14px",
    minHeight: ROW_HEIGHT,
    display: "flex",
    alignItems: "center",
    fontSize: "0.92rem",
    fontFamily: "'Source Sans 3', sans-serif",
    color: sel ? COLORS.red : COLORS.navy,
    fontWeight: sel ? 700 : 400,
    background: sel ? "rgba(192,21,26,0.05)" : hov ? "rgba(26,29,94,0.04)" : "transparent",
    cursor: "pointer",
    borderBottom: "1px solid rgba(26,29,94,0.05)",
    boxSizing: "border-box",
  });

  const isPreset   = DEGREE_OPTIONS.includes(value);
  const hasValue   = !!value.trim();

  return (
    <div ref={containerRef} style={{ position: "relative", width: "100%" }}>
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
        <span style={{
          color: hasValue ? COLORS.navy : COLORS.mutedText,
          flex: 1,
          overflow: "hidden",
          textOverflow: "ellipsis",
          whiteSpace: "nowrap",
        }}>
          {hasValue ? value : "e.g. BS Information Technology"}
        </span>
        <span style={{ display: "flex", alignItems: "center", gap: 6, flexShrink: 0 }}>
          {hasValue && (
            <span
              onClick={clearValue}
              title="Clear"
              style={{ fontSize: "0.82rem", color: COLORS.mutedText, cursor: "pointer", lineHeight: 1, padding: "8px 8px" }}
            >
              ✕
            </span>
          )}
          <span style={{
            fontSize: "0.7rem",
            color: COLORS.mutedText,
            display: "inline-block",
            transition: "transform 0.15s",
            transform: open ? "rotate(180deg)" : "none",
          }}>
            ▼
          </span>
        </span>
      </div>

      {hasValue && (
        <p style={{
          fontSize: "0.76rem",
          color: COLORS.greenText,
          fontWeight: 600,
          margin: "5px 0 0",
          display: "flex",
          alignItems: "center",
          gap: 5,
          wordBreak: "break-word",
        }}>
          <span style={{
            width: 7,
            height: 7,
            background: COLORS.green,
            borderRadius: "50%",
            display: "inline-block",
            flexShrink: 0,
          }} />
          {isPreset ? value : `Custom: ${value}`}
        </p>
      )}

      {open && (
        <div style={panelStyle}>
          <div style={{ padding: "8px 10px", borderBottom: "1px solid rgba(26,29,94,0.08)" }}>
            <input
              ref={searchRef}
              style={{
                ...inputStyle,
                background: "#f8f7fc",
                fontSize: "0.88rem",
                padding: "7px 10px",
              }}
              placeholder="Search courses…"
              value={query}
              onChange={e => setQuery(e.target.value)}
              autoComplete="off"
            />
          </div>

          <div style={{ maxHeight: `min(${ROW_HEIGHT * VISIBLE}px, 40vh)`, overflowY: "auto", overscrollBehavior: "contain", WebkitOverflowScrolling: "touch" }}>
            {filtered.length > 0
              ? filtered.map(d => (
                  <HoverOption
                    key={d}
                    label={d}
                    isSelected={d === value}
                    style={optStyle}
                    onClick={() => pick(d)}
                  />
                ))
              : (
                <p style={{ padding: "12px 14px", color: COLORS.mutedText, fontSize: "0.84rem", margin: 0 }}>
                  No matches — use "Others" below.
                </p>
              )
            }
          </div>

          <div style={{ borderTop: "1.5px dashed rgba(26,29,94,0.12)" }}>
            <button
              type="button"
              onClick={() => {
                setOwnMode(v => !v);
                if (!ownMode) setTimeout(() => ownInputRef.current?.focus(), 50);
              }}
              style={{
                width: "100%",
                padding: "12px 14px",
                display: "flex",
                alignItems: "center",
                gap: 9,
                background: "transparent",
                border: "none",
                cursor: "pointer",
                fontFamily: "'Source Sans 3', sans-serif",
                textAlign: "left",
                transition: "background 0.12s",
              }}
              onMouseEnter={e => { e.currentTarget.style.background = "rgba(26,29,94,0.04)"; }}
              onMouseLeave={e => { e.currentTarget.style.background = "transparent"; }}
            >
              <span style={{
                width: 22,
                height: 22,
                borderRadius: "50%",
                background: "rgba(192,21,26,0.1)",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "0.78rem",
                flexShrink: 0,
              }}>
                ✏️
              </span>
              <span style={{ color: COLORS.navy, fontWeight: 700, fontSize: "0.88rem" }}>
                Others
              </span>
              <span style={{ color: COLORS.mutedText, fontSize: "0.78rem", marginLeft: 2 }}>
                Not in the list?
              </span>
            </button>

            {ownMode && (
              <div style={{ padding: "0 10px 10px", animation: "expandDown 0.14s ease both" }}>
                <input
                  ref={ownInputRef}
                  maxLength={LIMITS.degree}
                  style={{
                    ...inputStyle,
                    border: "1.5px solid rgba(192,21,26,0.4)",
                    background: "rgba(192,21,26,0.03)",
                    fontSize: "0.9rem",
                  }}
                  placeholder="e.g. BS Geodetic Engineering"
                  value={ownText}
                  onChange={e => {
                    setOwnText(e.target.value);
                    onChange(e.target.value);
                  }}
                  onKeyDown={e => { if (e.key === "Enter") commitOwn(); }}
                />
                <p style={{ fontSize: "0.74rem", color: COLORS.mutedText, marginTop: 4, marginBottom: 0 }}>
                  Press Enter or tap outside to confirm.
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ── Shared hover-aware option row ─────────────────────────────────────────────

function HoverOption({
  label,
  isSelected,
  style,
  onClick,
}: {
  label: string;
  isSelected: boolean;
  style: (isSelected: boolean, isHovered: boolean) => React.CSSProperties;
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

const TURNSTILE_OPTIONS = { theme: "light", size: "flexible" } as const;
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;

interface InlineEmailVerificationProps {
  formLabel: string;
  otpUrl: string;
  onVerified: (email: string, token: string, returningApplicant: ReturningApplicant | null) => void;
  onChangeEmail: () => void;
}

function InlineEmailVerification({
  formLabel, otpUrl, onVerified, onChangeEmail,
}: InlineEmailVerificationProps) {
  const [email, setEmail]     = useState("");
  const [code, setCode]       = useState("");
  const [cfToken, setCfToken] = useState("");
  const tsRef = useRef<TurnstileInstance>(null);
  // NOTE: useEmailVerification must also return `returningApplicant`
  // (the value the server sends back from verifyOtp). See the hook change.
  const { status, error, token, returningApplicant, cooldown, sendCode, verifyCode } = useEmailVerification(otpUrl);

  const emailValid    = isEmail(email.trim());
  const editingEmail  = status === "idle" || status === "sending" || status === "error";
  const showCodeEntry = status === "sent" || status === "verifying";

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
    setCfToken("");
    tsRef.current?.reset();
  };

  const handleVerify = () => {
    if (code.length === 6 && status !== "verifying") verifyCode(email.trim(), code.trim());
  };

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

  return (
    <div>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          type="email"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          maxLength={LIMITS.email}
          value={email}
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

// ── Applications Closed page ──────────────────────────────────────────────────
// Shown automatically when there are no open positions (every position is
// deactivated or expired). It disappears on its own once a position is added
// or reactivated.

function ApplicationsClosed({
  isMobile,
  onNavigateHome,
}: {
  isMobile: boolean;
  onNavigateHome: () => void;
}) {
  return (
    <>
      <link
        href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Source+Sans+3:wght@300;400;600;700&display=swap"
        rel="stylesheet"
      />
      <style>{`
        @keyframes stampIn {
          from { opacity: 0; transform: rotate(-8deg) scale(1.5); }
          to   { opacity: 1; transform: rotate(-8deg) scale(1); }
        }
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(14px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        * { box-sizing: border-box; }
        body { font-family: 'Source Sans 3', sans-serif; background: #fdf8f0; }
        ${RESPONSIVE_CSS}
      `}</style>

      {/* Shared site navbar (fixed, 58px tall). */}
      <PesoNavbar />

      <div className="peso-root" style={{ minHeight: "100vh", background: "#fdf8f0", display: "flex", flexDirection: "column", paddingTop: 58 }}>
        <div style={{ flex: 1, display: "flex", alignItems: "center", justifyContent: "center", padding: isMobile ? "28px 16px" : "60px 24px" }}>
          <div className="peso-closed-card" style={{ background: "white", borderRadius: 16, boxShadow: "0 12px 48px rgba(26,29,94,0.10)", padding: isMobile ? "40px 28px 36px" : "56px 64px 52px", maxWidth: 560, width: "100%", textAlign: "center", position: "relative", animation: "fadeUp 0.4s ease both" }}>
            <img src={pesoLogo} alt="PESO Capiz" style={{ width: 64, height: 64, objectFit: "contain", marginBottom: 20, opacity: 0.85 }} />
            <div style={{ display: "inline-block", maxWidth: "100%", border: `4px solid ${COLORS.red}`, borderRadius: 10, padding: isMobile ? "8px 16px" : "10px 28px", marginBottom: 28, animation: "stampIn 0.45s cubic-bezier(0.34,1.56,0.64,1) both", animationDelay: "0.15s", opacity: 0, animationFillMode: "forwards" }}>
              <span style={{ fontFamily: "'Playfair Display', serif", fontWeight: 900, fontSize: isMobile ? "1.3rem" : "2rem", color: COLORS.red, letterSpacing: isMobile ? 2 : 3, textTransform: "uppercase", display: "block", transform: "rotate(-8deg)" }}>
                Applications Closed
              </span>
            </div>
            <p style={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: 3, textTransform: "uppercase", color: COLORS.red, marginBottom: 10 }}>
              P.E.S.O. Capiz — Roxas City
            </p>
            <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: isMobile ? "1.5rem" : "1.9rem", color: COLORS.navy, lineHeight: 1.2, marginBottom: 14 }}>
              Applications are currently closed.
            </h1>
            <p style={{ color: COLORS.bodyText, fontSize: "0.92rem", lineHeight: 1.65, marginBottom: 28 }}>
              There are no open positions at the moment. Please visit the PESO Capiz
              office or check back for future announcements.
            </p>
            <button onClick={onNavigateHome} style={{ background: COLORS.red, color: "white", border: "none", padding: "13px 32px", minHeight: 46, borderRadius: 8, fontWeight: 700, fontSize: "0.95rem", cursor: "pointer", boxShadow: "0 4px 16px rgba(192,21,26,0.28)", fontFamily: "'Source Sans 3', sans-serif", transition: "background 0.2s", letterSpacing: 0.3 }}
              onMouseEnter={e => { e.currentTarget.style.background = COLORS.redHover; }}
              onMouseLeave={e => { e.currentTarget.style.background = COLORS.red; }}>
              ← Back to Home
            </button>
          </div>
        </div>
      </div>
      <Footer />
    </>
  );
}

// ── Root design component ─────────────────────────────────────────────────────

export default function JobsDesign({
  step,
  isMobile,
  form,
  jobs,
  jobsLoading,
  jobsError,
  chosenJobIds,
  jobResults,
  submitted,
  submitting,
  submitError,
  submitSuccess,
  qualifiedResults,
  notQualifiedResults,
  formTopRef,
  appliedJobIds,
  step1Attempted,
  emailVerified,
  returningApplicant,
  onUpdateForm,
  onToggleSkill,
  onToggleLanguage,
  onToggleChosenJob,
  onRetryJobs,
  onEmailVerified,
  onChangeEmail,
  onNext,
  onBack,
  onSubmit,
  onNavigateHome,
  onSubmitReturning,
  onUpdateDetails,
}: JobsDesignProps) {

  // Closed only once the list has loaded successfully and nothing is open.
  // A load error keeps the form visible so the "Try again" message can show.
  const noOpenPositions = !jobsLoading && !jobsError && jobs.length === 0;

  // A returning applicant who just applied can still see their card even if
  // the last open position was filled, so the closed page only shows otherwise.
  if (noOpenPositions && !returningApplicant) {
    return <ApplicationsClosed isMobile={isMobile} onNavigateHome={onNavigateHome} />;
  }

  const anyQualified = qualifiedResults.length > 0;
  const allQualified = jobResults.length > 0 && jobResults.every(r => r.status === "qualified");

  const step1Issues = step1Attempted ? getStep1Issues(form, emailVerified) : [];

  return (
    <>
      <link
        href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Source+Sans+3:wght@300;400;600;700&display=swap"
        rel="stylesheet"
      />
      <style>{`
        @keyframes fadeUp {
          from { opacity: 0; transform: translateY(12px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes stampIn {
          from { opacity: 0; transform: translate(-50%, -50%) rotate(-12deg) scale(1.6); }
          to   { opacity: 1; transform: translate(-50%, -50%) rotate(-12deg) scale(1); }
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes slideIn {
          from { opacity: 0; transform: translateY(16px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        @keyframes expandDown {
          from { opacity: 0; transform: translateY(-6px); }
          to   { opacity: 1; transform: translateY(0); }
        }
        * { box-sizing: border-box; }
        body { font-family: 'Source Sans 3', sans-serif; background: #fdf8f0; }
        ${RESPONSIVE_CSS}
      `}</style>

      {/* Shared site navbar (fixed, 58px tall). The root div below adds 58px
          of top padding so nothing hides behind it. */}
      <PesoNavbar />

      <div className="peso-root" style={{ minHeight: "100vh", background: "#fdf8f0", padding: "58px 0 80px" }}>

        {/* Sub-bar: page title and step pills. The logo/home button
            moved into PesoNavbar, so this is now a navy strip under it. */}
        <header className="peso-header" style={{ background: COLORS.navy, padding: "10px 24px" }}>
          <div className="peso-header-inner" style={{ maxWidth: 1180, margin: "0 auto", display: "flex", alignItems: "center", gap: 12, minHeight: 34 }}>
            <span style={{ color: "white", fontSize: "0.9rem", fontWeight: 700, letterSpacing: 0.5 }}>Pre-Application</span>
            {returningApplicant ? (
              <div className="peso-steps">
                <span style={{ fontSize: "0.75rem", fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", color: COLORS.navy, background: COLORS.gold, padding: "4px 12px", borderRadius: 99, whiteSpace: "nowrap" }}>
                  Returning Applicant
                </span>
              </div>
            ) : (
              <div className="peso-steps">
                <StepPill number={1} label="Your Info" active={step === 1} done={step === 2} />
                <div className="peso-step-connector" style={{ width: 24, height: 1, background: "rgba(255,255,255,0.3)" }} />
                <StepPill number={2} label="Job Match" active={step === 2} done={false} />
              </div>
            )}
          </div>
        </header>

        <div style={{ maxWidth: 1180, margin: "0 auto", padding: isMobile ? "20px 14px 0" : "40px 24px 0" }}>
          {returningApplicant ? (
            <div ref={formTopRef} style={{ scrollMarginTop: 80, maxWidth: 860, margin: "0 auto" }}>
              <ReturningApplicantView
                applicant={returningApplicant}
                email={form.email}
                isMobile={isMobile}
                form={form}
                jobs={jobs}
                jobsLoading={jobsLoading}
                jobsError={jobsError}
                onRetryJobs={onRetryJobs}
                chosenJobIds={chosenJobIds}
                submitting={submitting}
                submitError={submitError}
                submitSuccess={submitSuccess}
                onUpdateForm={onUpdateForm}
                onToggleSkill={onToggleSkill}
                onToggleChosenJob={onToggleChosenJob}
                onChangeEmail={onChangeEmail}
                onUpdateDetails={onUpdateDetails}
                onSubmitReturning={onSubmitReturning}
                onNavigateHome={onNavigateHome}
              />
            </div>
          ) : step === 1 ? (
            <div style={{ display: "flex", gap: isMobile ? 18 : 28, flexWrap: "wrap", flexDirection: isMobile ? "column" : "row" }}>
              <div ref={formTopRef} style={{ flex: isMobile ? "none" : "1 1 0%", order: isMobile ? 2 : 1, minWidth: 0, scrollMarginTop: 80 }}>
                <div key="step1" className="peso-card" style={{ background: "white", borderRadius: 14, boxShadow: "0 8px 32px rgba(26,29,94,0.08)", padding: isMobile ? "24px 20px" : "32px 36px", animation: "slideIn 0.3s ease both" }}>
                  <Step1Card
                    form={form}
                    jobs={jobs}
                    step1Issues={step1Issues}
                    isMobile={isMobile}
                    onUpdateForm={onUpdateForm}
                    onToggleLanguage={onToggleLanguage}
                    onNext={onNext}
                    onNavigateHome={onNavigateHome}
                    onEmailVerified={onEmailVerified}
                    onChangeEmail={onChangeEmail}
                  />
                </div>
              </div>
              <AvailableJobsReference
                jobs={jobs}
                loading={jobsLoading}
                error={jobsError}
                onRetry={onRetryJobs}
                isMobile={isMobile}
              />
            </div>
          ) : (
            <div ref={formTopRef} style={{ scrollMarginTop: 80 }}>
              <div key="step2" className="peso-card" style={{ background: "white", borderRadius: 14, boxShadow: "0 8px 32px rgba(26,29,94,0.08)", padding: isMobile ? "24px 20px" : "32px 36px", animation: "slideIn 0.3s ease both" }}>
                <Step2Card
                  form={form}
                  jobs={jobs}
                  jobsLoading={jobsLoading}
                  jobsError={jobsError}
                  onRetryJobs={onRetryJobs}
                  chosenJobIds={chosenJobIds}
                  jobResults={jobResults}
                  submitted={submitted}
                  submitting={submitting}
                  submitError={submitError}
                  submitSuccess={submitSuccess}
                  qualifiedResults={qualifiedResults}
                  notQualifiedResults={notQualifiedResults}
                  anyQualified={anyQualified}
                  allQualified={allQualified}
                  onUpdateForm={onUpdateForm}
                  onToggleSkill={onToggleSkill}
                  onToggleChosenJob={onToggleChosenJob}
                  onBack={onBack}
                  onSubmit={onSubmit}
                  onNavigateHome={onNavigateHome}
                  appliedJobIds={appliedJobIds}
                />
              </div>
            </div>
          )}
        </div>
      </div>
      <Footer />
    </>
  );
}

// ── Step pill ─────────────────────────────────────────────────────────────────

function StepPill({ number, label, active, done }: { number: number; label: string; active: boolean; done: boolean }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
      <div style={{ width: 22, height: 22, borderRadius: "50%", background: done ? COLORS.green : active ? "white" : "rgba(255,255,255,0.2)", display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem", fontWeight: 800, color: done ? "white" : active ? COLORS.red : "rgba(255,255,255,0.5)", flexShrink: 0, transition: "all 0.25s" }}>
        {done ? "✓" : number}
      </div>
      <span style={{ fontSize: "0.75rem", fontWeight: 700, letterSpacing: 0.5, whiteSpace: "nowrap", color: active ? "white" : done ? "rgba(255,255,255,0.8)" : "rgba(255,255,255,0.4)", transition: "color 0.25s" }}>
        {label}
      </span>
    </div>
  );
}

// ── Returning applicant: "Welcome back" view ──────────────────────────────────
// Shown instead of Step 1 / Step 2 once the server says the verified email is
// already in the sheet. Three parts: a summary card (with editable contact and
// resume link), the list of past applications, and a picker for new positions.

interface ReturningApplicantViewProps {
  applicant: ReturningApplicant;
  email: string;
  isMobile: boolean;
  form: FormState;
  jobs: JobListing[];
  jobsLoading: boolean;
  jobsError: string | null;
  onRetryJobs: () => void;
  chosenJobIds: string[];
  submitting: boolean;
  submitError: string | null;
  submitSuccess: boolean;
  onUpdateForm: (patch: Partial<FormState>) => void;
  onToggleSkill: (skill: string) => void;
  onToggleChosenJob: (id: string) => void;
  onChangeEmail: () => void;
  onUpdateDetails: (patch: { contact?: string; resumeLink?: string }) => Promise<{ success: boolean; error?: string }>;
  onSubmitReturning: () => void;
  onNavigateHome: () => void;
}

function ReturningApplicantView({
  applicant, email, isMobile, form, jobs, jobsLoading, jobsError, onRetryJobs,
  chosenJobIds, submitting, submitError, submitSuccess,
  onUpdateForm, onToggleSkill, onToggleChosenJob, onChangeEmail,
  onUpdateDetails, onSubmitReturning, onNavigateHome,
}: ReturningApplicantViewProps) {

  // The server decides eligibility from the saved education; this only mirrors
  // it so people aren't offered positions it would refuse.
  const savedEducationRank = EDUCATION_LEVELS.find(l => l.label === applicant.education)?.rank ?? 0;

  const sortedJobs = useMemo(() => {
    const applied = new Set(applicant.appliedJobIds);
    return [...jobs].sort((a, b) => Number(applied.has(a.id)) - Number(applied.has(b.id)));
  }, [jobs, applicant.appliedJobIds]);

  const newJobs = jobs.filter(j => !applicant.appliedJobIds.includes(j.id));
  const submitDisabled = chosenJobIds.length === 0 || submitting || !form.consentGiven;
  const consentError = !form.consentGiven && chosenJobIds.length > 0 && !!submitError;

  const cardStyle: React.CSSProperties = {
    background: "white",
    borderRadius: 14,
    boxShadow: "0 8px 32px rgba(26,29,94,0.08)",
    padding: isMobile ? "24px 20px" : "32px 36px",
    animation: "slideIn 0.3s ease both",
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: isMobile ? 18 : 24 }}>

      <div>
        <button
          type="button"
          onClick={onNavigateHome}
          style={{
            background: "transparent",
            border: "1.5px solid rgba(26,29,94,0.15)",
            color: COLORS.navy,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "10px 14px",
            minHeight: 40,
            borderRadius: 7,
            fontWeight: 700,
            fontSize: "0.82rem",
            fontFamily: "'Source Sans 3', sans-serif",
            transition: "all 0.15s",
          }}
          onMouseEnter={e => { e.currentTarget.style.background = "rgba(26,29,94,0.04)"; e.currentTarget.style.borderColor = "rgba(26,29,94,0.3)"; }}
          onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.borderColor = "rgba(26,29,94,0.15)"; }}
        >
          ← Back to Home
        </button>
      </div>

      <ApplicantSummaryCard
        applicant={applicant}
        email={email}
        isMobile={isMobile}
        onChangeEmail={onChangeEmail}
        onUpdateDetails={onUpdateDetails}
      />

      <div className="peso-card" style={cardStyle}>
        <span style={labelCaps}>Your Applications</span>
        <h2 style={{ ...pageHeading, fontSize: "clamp(1.3rem, 3.5vw, 1.7rem)" }}>Positions you've applied for</h2>
        {applicant.positions.length === 0 ? (
          <p style={{ color: COLORS.mutedText, fontSize: "0.88rem", margin: 0 }}>No positions recorded yet.</p>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 14 }}>
            {applicant.positions.map(p => (
              <PastPositionRow key={p.label} label={p.label} status={p.status} />
            ))}
          </div>
        )}
      </div>

      <div className="peso-card" style={cardStyle}>
        <span style={labelCaps}>Apply for More</span>
        <h2 style={{ ...pageHeading, fontSize: "clamp(1.3rem, 3.5vw, 1.7rem)" }}>New open positions</h2>
        <p style={{ ...pageSubtext, marginBottom: 20 }}>
          You don't need to fill out the form again. We'll use the details already on file.
          Select the positions you'd like to add and confirm the skills required for each.
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
          {jobsLoading ? (
            <p style={{ color: COLORS.mutedText, fontSize: "0.88rem", margin: 0 }}>Loading available positions…</p>
          ) : jobsError ? (
            <div style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "14px 18px" }}>
              <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.85rem", margin: "0 0 8px" }}>
                We couldn't load the available positions. {jobsError}
              </p>
              <button type="button" onClick={onRetryJobs}
                style={{ background: COLORS.navy, color: "white", border: "none", padding: "10px 18px", borderRadius: 7, fontWeight: 700, fontSize: "0.82rem", cursor: "pointer", fontFamily: "'Source Sans 3', sans-serif" }}>
                Try again
              </button>
            </div>
          ) : newJobs.length === 0 ? (
            <div style={{ background: "rgba(26,29,94,0.04)", border: "1.5px dashed rgba(26,29,94,0.15)", borderRadius: 10, padding: "18px 20px" }}>
              <p style={{ color: COLORS.navy, fontWeight: 700, fontSize: "0.92rem", margin: "0 0 4px" }}>
                You've already applied to every open position.
              </p>
              <p style={{ color: COLORS.bodyText, fontSize: "0.85rem", lineHeight: 1.6, margin: 0 }}>
                Come back and verify your email again whenever a new position opens.
              </p>
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {sortedJobs.map(j => {
                const isApplied = applicant.appliedJobIds.includes(j.id);
                const educationOk = savedEducationRank === 0 || savedEducationRank >= j.minEducationRank;
                return (
                  <ReturningJobCard
                    key={j.id}
                    job={j}
                    isChosen={chosenJobIds.includes(j.id)}
                    isApplied={isApplied}
                    educationOk={educationOk}
                    form={form}
                    onToggleChosenJob={onToggleChosenJob}
                    onToggleSkill={onToggleSkill}
                  />
                );
              })}
            </div>
          )}

          {newJobs.length > 0 && !jobsLoading && !jobsError && (
            <>
              <SectionDivider title="Data Privacy Consent" />

              <ConsentBox
                checked={form.consentGiven}
                onChange={checked => onUpdateForm({ consentGiven: checked })}
                highlightError={consentError}
              />

              {submitError && !submitSuccess && (
                <div style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "14px 18px", animation: "fadeUp 0.25s ease both" }}>
                  <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.85rem", margin: 0 }}>⚠️ {submitError}</p>
                </div>
              )}

              {submitSuccess && (
                <ResultsBanner tone="success">
                  <h4 style={resultsHeading(COLORS.greenText, 4)}>
                    ✅ Your new application has been submitted!
                  </h4>
                  <p style={{ color: COLORS.bodyText, fontSize: "0.88rem", lineHeight: 1.6, margin: 0 }}>
                    The new position(s) now appear under "Positions you've applied for" above. Please check your email for confirmation.
                  </p>
                </ResultsBanner>
              )}

              <div className="peso-btn-row" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
                <button
                  type="button"
                  className="peso-primary-btn"
                  onClick={onSubmitReturning}
                  disabled={submitDisabled}
                  style={primaryButtonStyle(submitDisabled)}
                  onMouseEnter={e => { if (!submitDisabled) e.currentTarget.style.background = COLORS.redHover; }}
                  onMouseLeave={e => { if (!submitDisabled) e.currentTarget.style.background = COLORS.red; }}>
                  {submitting && (
                    <span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid rgba(255,255,255,0.4)", borderTopColor: "white", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
                  )}
                  {submitting
                    ? "Submitting…"
                    : chosenJobIds.length > 0
                      ? `Apply to ${chosenJobIds.length} position${chosenJobIds.length === 1 ? "" : "s"}`
                      : "Apply to selected positions"}
                </button>
                <button
                  type="button"
                  onClick={onNavigateHome}
                  style={{ marginTop: 8, background: "transparent", border: "1.5px solid rgba(26,29,94,0.15)", color: COLORS.navy, cursor: "pointer", padding: "12px 22px", minHeight: 46, borderRadius: 8, fontWeight: 700, fontSize: "0.9rem", fontFamily: "'Source Sans 3', sans-serif" }}
                >
                  Back to Home
                </button>
              </div>

              {chosenJobIds.length === 0 && !submitSuccess && (
                <p style={{ color: COLORS.mutedText, fontSize: "0.8rem", marginTop: -4, marginBottom: 0 }}>
                  Select at least one position to enable submission.
                </p>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}

// ── Returning applicant: summary card with inline contact/resume editor ───────

function formatAppliedDate(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || "").trim());
  if (!m) return iso || "—";
  const d = new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]));
  return d.toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" });
}

function ApplicantSummaryCard({
  applicant, email, isMobile, onChangeEmail, onUpdateDetails,
}: {
  applicant: ReturningApplicant;
  email: string;
  isMobile: boolean;
  onChangeEmail: () => void;
  onUpdateDetails: (patch: { contact?: string; resumeLink?: string }) => Promise<{ success: boolean; error?: string }>;
}) {
  const [editing, setEditing]   = useState(false);
  const [contact, setContact]   = useState("");
  const [resume, setResume]     = useState("");
  const [saving, setSaving]     = useState(false);
  const [err, setErr]           = useState<string | null>(null);
  const [savedNote, setSavedNote] = useState(false);

  const contactTrimmed = contact.trim();
  const resumeTrimmed  = resume.trim();
  const contactBad = !!contactTrimmed && !PHONE_RE.test(contactTrimmed);
  const resumeBad  = !!resumeTrimmed && !isValidGDriveLink(resumeTrimmed);

  const startEdit = () => {
    setEditing(true);
    setErr(null);
    setSavedNote(false);
  };

  const cancelEdit = () => {
    setEditing(false);
    setContact("");
    setResume("");
    setErr(null);
  };

  const save = async () => {
    if (saving) return;
    if (!contactTrimmed && !resumeTrimmed) {
      setErr("Enter a new contact number or resume link to update.");
      return;
    }
    if (contactBad) { setErr("Please enter a valid contact number."); return; }
    if (resumeBad)  { setErr("Resume link must be a valid Google Drive link."); return; }

    setSaving(true);
    setErr(null);
    try {
      const patch: { contact?: string; resumeLink?: string } = {};
      if (contactTrimmed) patch.contact = contactTrimmed;
      if (resumeTrimmed)  patch.resumeLink = resumeTrimmed;
      const res = await onUpdateDetails(patch);
      if (res.success) {
        setEditing(false);
        setContact("");
        setResume("");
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

  const safeResumeHref = applicant.resumeLink && isValidGDriveLink(applicant.resumeLink) ? applicant.resumeLink : "";

  const smallBtn = (primary: boolean, disabled = false): React.CSSProperties => ({
    background: disabled ? "#ccc" : primary ? COLORS.red : "transparent",
    color: primary ? "white" : COLORS.navy,
    border: primary ? "none" : "1.5px solid rgba(26,29,94,0.15)",
    padding: "0 18px",
    minHeight: 40,
    borderRadius: 7,
    fontWeight: 700,
    fontSize: "0.82rem",
    cursor: disabled ? "not-allowed" : "pointer",
    fontFamily: "'Source Sans 3', sans-serif",
  });

  return (
    <div style={{ background: "white", borderRadius: 14, boxShadow: "0 8px 32px rgba(26,29,94,0.08)", overflow: "hidden", animation: "slideIn 0.3s ease both" }}>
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
          We found your earlier application. Here's what we have on file.
        </p>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "16px 24px" }}>
          <SummaryItem label="First applied" value={formatAppliedDate(applicant.appliedOn)} />
          <SummaryItem label="Preferred occupation" value={applicant.preferredOccupation || "—"} />
          <SummaryItem label="Highest education" value={applicant.education || "—"} />
          <SummaryItem label="Contact number" value={applicant.contactMasked || "—"} />
          <div style={{ minWidth: 0, gridColumn: "1 / -1" }}>
            <p style={{ ...microLabel, color: COLORS.mutedText, marginBottom: 4 }}>Resume</p>
            {safeResumeHref ? (
              <a href={safeResumeHref} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.navy, fontWeight: 700, fontSize: "0.9rem", textDecoration: "underline" }}>
                View submitted resume ↗
              </a>
            ) : (
              <span style={{ color: COLORS.mutedText, fontSize: "0.9rem" }}>Not provided</span>
            )}
          </div>
        </div>

        <div style={{ borderTop: "1px solid rgba(26,29,94,0.08)", marginTop: 22, paddingTop: 18 }}>
          {!editing ? (
            <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
              <button type="button" onClick={startEdit} style={{ ...smallBtn(false), display: "flex", alignItems: "center", gap: 6 }}>
                ✏️ Update contact number or resume
              </button>
              {savedNote && (
                <span style={{ color: COLORS.greenText, fontSize: "0.82rem", fontWeight: 700 }}>
                  ✓ Details updated. Future applications will use the new details.
                </span>
              )}
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 14, animation: "expandDown 0.18s ease both" }}>
              <p style={{ color: COLORS.bodyText, fontSize: "0.82rem", margin: 0, lineHeight: 1.55 }}>
                Fill in only what you want to change. Employers who already received your application won't be emailed again.
              </p>
              <Field label="New contact number" hint="Leave blank to keep the current one" error={contactBad ? "Please enter a valid contact number." : undefined}>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  maxLength={LIMITS.contact}
                  style={fieldInputStyle(contactBad)}
                  value={contact}
                  onChange={e => setContact(e.target.value)}
                  placeholder="09XXXXXXXXX"
                />
              </Field>
              <Field
                label="New resume (Google Drive link)"
                hint="Leave blank to keep the current one"
                error={resumeBad ? "Resume link must be a valid Google Drive link." : undefined}
              >
                <input
                  type="url"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  maxLength={LIMITS.resume}
                  style={fieldInputStyle(resumeBad)}
                  value={resume}
                  onChange={e => setResume(e.target.value)}
                  placeholder="https://drive.google.com/file/d/…"
                />
                <p style={{ margin: "6px 0 0", fontSize: "0.78rem", color: COLORS.mutedText, lineHeight: 1.5 }}>
                  Must be set to <em>"Anyone with the link"</em>.
                </p>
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

function PastPositionRow({ label, status }: { label: string; status: "sent" | "failed" | "no-employer" | "" }) {
  const badge =
    status === "sent"
      ? { text: "✓ Sent to employer", color: COLORS.greenText, bg: "rgba(63,174,90,0.12)" }
      : status === "failed"
        ? { text: "Delivery failed", color: COLORS.red, bg: "rgba(192,21,26,0.08)" }
        : status === "no-employer"
          ? { text: "Awaiting employer contact", color: COLORS.amberText, bg: "rgba(245,200,66,0.18)" }
          : { text: "Recorded", color: COLORS.bodyText, bg: "rgba(26,29,94,0.07)" };

  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", border: "1.5px solid rgba(26,29,94,0.1)", borderRadius: 8, padding: "12px 14px", background: "rgba(26,29,94,0.02)" }}>
      <span style={{ color: COLORS.navy, fontWeight: 700, fontSize: "0.9rem", flex: "1 1 200px", minWidth: 0, wordBreak: "break-word" }}>
        {label}
      </span>
      <span style={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: 0.8, textTransform: "uppercase", padding: "3px 10px", borderRadius: 99, color: badge.color, background: badge.bg, flexShrink: 0 }}>
        {badge.text}
      </span>
    </div>
  );
}

// ── Returning applicant: position card ────────────────────────────────────────
// Simpler than JobOptionCard: no eligibility meter and no education/resume
// status rows, because those details already live on the applicant's record.

function ReturningJobCard({
  job, isChosen, isApplied, educationOk, form, onToggleChosenJob, onToggleSkill,
}: {
  job: JobListing;
  isChosen: boolean;
  isApplied: boolean;
  educationOk: boolean;
  form: FormState;
  onToggleChosenJob: (id: string) => void;
  onToggleSkill: (skill: string) => void;
}) {
  const locked = isApplied || !educationOk;
  const requiredEducation = EDUCATION_LEVELS.find(e => e.rank === job.minEducationRank)?.label || "—";

  const borderColor = isApplied ? "rgba(63,174,90,0.4)"
    : !educationOk ? "rgba(26,29,94,0.1)"
    : isChosen ? "rgba(26,29,94,0.25)" : "rgba(26,29,94,0.1)";
  const bgColor = isApplied ? "rgba(63,174,90,0.05)"
    : !educationOk ? "rgba(26,29,94,0.03)"
    : isChosen ? "rgba(26,29,94,0.04)" : "transparent";

  return (
    <div style={{ border: `1.5px solid ${borderColor}`, borderRadius: 8, background: bgColor, transition: "all 0.18s", overflow: "hidden", opacity: locked ? 0.7 : 1 }}>
      <label style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "12px 14px", cursor: locked ? "default" : "pointer", flexWrap: "wrap" }}>
        {isApplied ? (
          <span style={{ width: 18, height: 18, borderRadius: 4, flexShrink: 0, marginTop: 2, background: COLORS.green, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem", color: "white", fontWeight: 900 }}>✓</span>
        ) : (
          <input
            type="checkbox"
            checked={isChosen}
            disabled={locked}
            onChange={() => { if (!locked) onToggleChosenJob(job.id); }}
            style={{ width: 20, height: 20, accentColor: COLORS.navy, cursor: locked ? "not-allowed" : "pointer", marginTop: 1, flexShrink: 0 }}
          />
        )}
        <div style={{ flex: "1 1 140px", minWidth: 0 }}>
          <span style={{ color: COLORS.navy, fontWeight: 700, fontSize: "0.92rem", display: "block" }}>{job.position}</span>
          <span style={{ color: COLORS.bodyText, fontSize: "0.82rem" }}>
            {job.company}{job.salaryRange ? <>&nbsp;•&nbsp;{job.salaryRange}</> : null}
          </span>
          {!locked && <ExpiryNote job={job} />}
          {!isApplied && !educationOk && (
            <span style={{ display: "block", color: COLORS.mutedText, fontSize: "0.78rem", marginTop: 3 }}>
              Requires {requiredEducation} or higher.
            </span>
          )}
        </div>
        {isApplied ? (
          <span style={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", padding: "3px 10px", borderRadius: 99, color: COLORS.greenText, background: "rgba(63,174,90,0.12)", flexShrink: 0, alignSelf: "center" }}>
            Already applied
          </span>
        ) : !educationOk ? (
          <span style={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", padding: "3px 10px", borderRadius: 99, color: COLORS.red, background: "rgba(192,21,26,0.08)", flexShrink: 0, alignSelf: "center" }}>
            Requirement not met
          </span>
        ) : null}
      </label>

      {isChosen && !locked && (
        <div className="peso-job-details" style={{ padding: "4px 14px 16px 44px", animation: "expandDown 0.2s ease both" }}>
          {job.description && (
            <p style={{ color: COLORS.bodyText, fontSize: "0.86rem", lineHeight: 1.6, margin: "0 0 14px" }}>{job.description}</p>
          )}

          <div style={{ background: "rgba(26,29,94,0.04)", border: "1px solid rgba(26,29,94,0.08)", borderRadius: 8, padding: "12px 14px", marginBottom: 12 }}>
            <h5 style={microLabel}>Requirements</h5>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 7 }}>
              <RequirementRow label="Education" value={requiredEducation} />
              {job.requiredSkills.length > 0 && (
                <RequirementRow label="Other" value={job.requiredSkills.join(", ")} />
              )}
              {job.expiresOn && (
                <RequirementRow label="Applications close" value={expiryLabel(job).replace(/^Apply until /, "")} />
              )}
            </ul>
          </div>

          {job.requiredSkills.length > 0 && (
            <div>
              <p style={microLabel}>(please check if you possess the skills required for the position)</p>
              <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
                {job.requiredSkills.map(skill => (
                  <label key={skill} style={{ display: "flex", alignItems: "center", gap: 10, cursor: "pointer", fontSize: "0.9rem", color: COLORS.navy, fontWeight: 600, minHeight: 28 }}>
                    <input type="checkbox" checked={form.skills.includes(skill)} onChange={() => onToggleSkill(skill)} style={{ width: 19, height: 19, flexShrink: 0, accentColor: COLORS.red, cursor: "pointer" }} />
                    <span style={{ minWidth: 0, wordBreak: "break-word" }}>{skill}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

// ── Step 1 right panel (blue "Available Positions" card) ──────────────────────
// On mobile this card is collapsed by default so it doesn't push the form
// far down the page; tap the header to expand it.

function AvailableJobsReference({
  jobs,
  loading,
  error,
  onRetry,
  isMobile,
}: {
  jobs: JobListing[];
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  isMobile: boolean;
}) {
  const [search, setSearch]         = useState("");
  const [mobileOpen, setMobileOpen] = useState(false);

  const showBody = !isMobile || mobileOpen;

  const filteredJobs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return jobs;
    return jobs.filter(j =>
      j.position.toLowerCase().includes(q) ||
      j.company.toLowerCase().includes(q) ||
      j.requiredSkills.some(s => s.toLowerCase().includes(q))
    );
  }, [search, jobs]);

  const highlightCompany = (company: string) => {
    const q = search.trim().toLowerCase();
    if (!q || !company.toLowerCase().includes(q)) return company;
    const idx = company.toLowerCase().indexOf(q);
    return (
      <>
        {company.slice(0, idx)}
        <mark style={{ background: COLORS.gold, color: COLORS.navy, padding: "0 2px", borderRadius: 3 }}>
          {company.slice(idx, idx + q.length)}
        </mark>
        {company.slice(idx + q.length)}
      </>
    );
  };

  const filterInputStyle: React.CSSProperties = {
    width: "100%",
    padding: "9px 12px",
    borderRadius: 8,
    border: "1.5px solid rgba(255,255,255,0.18)",
    background: "rgba(255,255,255,0.08)",
    color: "white",
    fontSize: "0.85rem",
    fontFamily: "'Source Sans 3', sans-serif",
    outline: "none",
    boxSizing: "border-box",
  };

  const messageStyle: React.CSSProperties = {
    color: "rgba(255,255,255,0.55)",
    fontSize: "0.85rem",
    padding: "16px 24px",
    margin: 0,
  };

  const countLabel = !loading && !error
    ? `${jobs.length} open position${jobs.length === 1 ? "" : "s"}`
    : "";

  const toggle = () => { if (isMobile) setMobileOpen(v => !v); };

  return (
    <div style={{ flex: isMobile ? "none" : "0 0 38%", order: isMobile ? 1 : 2, minWidth: 0 }}>
      {/* top: 82 keeps the sticky card clear of the fixed 58px navbar. */}
      <div style={{ position: isMobile ? "static" : "sticky", top: 82 }}>
        <div style={{ background: COLORS.navy, borderRadius: 14, overflow: "hidden", boxShadow: "0 8px 32px rgba(26,29,94,0.18)" }}>
          <div style={{ padding: isMobile && !showBody ? "16px 20px" : isMobile ? "18px 20px 14px" : "22px 24px 18px" }}>
            <div
              onClick={toggle}
              onKeyDown={e => { if (isMobile && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); toggle(); } }}
              role={isMobile ? "button" : undefined}
              tabIndex={isMobile ? 0 : undefined}
              aria-expanded={isMobile ? mobileOpen : undefined}
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: 12,
                cursor: isMobile ? "pointer" : "default",
                marginBottom: showBody ? 16 : 0,
              }}
            >
              <div style={{ minWidth: 0 }}>
                <span style={{ display: "inline-block", fontSize: "0.7rem", fontWeight: 700, letterSpacing: 3, textTransform: "uppercase", color: COLORS.gold, marginBottom: 6 }}>
                  For Reference
                </span>
                <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: "1.4rem", color: "white", lineHeight: 1.2, margin: 0 }}>
                  Available Positions
                </h2>
                {isMobile && !showBody && countLabel && (
                  <p style={{ color: "rgba(255,255,255,0.6)", fontSize: "0.8rem", margin: "6px 0 0" }}>
                    {countLabel} — tap to view
                  </p>
                )}
              </div>
              {isMobile && (
                <span style={{
                  color: COLORS.gold,
                  fontSize: "0.8rem",
                  flexShrink: 0,
                  transition: "transform 0.15s",
                  transform: mobileOpen ? "rotate(180deg)" : "none",
                  display: "inline-block",
                }}>
                  ▼
                </span>
              )}
            </div>

            {showBody && (
              <input
                type="text"
                value={search}
                onChange={e => setSearch(e.target.value)}
                placeholder="Search position, company, skill…"
                style={filterInputStyle}
                disabled={loading || !!error}
              />
            )}
          </div>

          {showBody && (
            <div style={{
              display: "flex",
              flexDirection: "column",
              maxHeight: isMobile ? "55vh" : undefined,
              overflowY: isMobile ? "auto" : undefined,
              overscrollBehavior: "contain",
              WebkitOverflowScrolling: "touch",
            }}>
              {loading ? (
                <p style={messageStyle}>Loading available positions…</p>
              ) : error ? (
                <div style={{ padding: "16px 24px" }}>
                  <p style={{ ...messageStyle, padding: 0, marginBottom: 10 }}>
                    We couldn't load the available positions. {error}
                  </p>
                  <button
                    type="button"
                    onClick={onRetry}
                    style={{ background: COLORS.gold, color: COLORS.navy, border: "none", padding: "10px 18px", borderRadius: 7, fontWeight: 800, fontSize: "0.8rem", cursor: "pointer", fontFamily: "'Source Sans 3', sans-serif" }}
                  >
                    Try again
                  </button>
                </div>
              ) : jobs.length === 0 ? (
                <p style={messageStyle}>There are no open positions right now. Please check back soon.</p>
              ) : filteredJobs.length === 0 ? (
                <p style={messageStyle}>No positions match your search.</p>
              ) : (
                filteredJobs.map((j, i) => (
                  <ReferenceJobRow
                    key={j.id}
                    job={j}
                    isFirst={i === 0}
                    highlightCompany={highlightCompany}
                  />
                ))
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function ReferenceJobRow({
  job,
  isFirst,
  highlightCompany,
}: {
  job: JobListing;
  isFirst: boolean;
  highlightCompany: (company: string) => React.ReactNode;
}) {
  const [expanded, setExpanded] = useState(false);

  return (
    <div style={{ borderTop: isFirst ? "1px solid rgba(255,255,255,0.1)" : "1px solid rgba(255,255,255,0.07)" }}>
      <button
        type="button"
        onClick={() => setExpanded(v => !v)}
        style={{
          width: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 10,
          padding: "14px 20px",
          minHeight: 52,
          background: "transparent",
          border: "none",
          cursor: "pointer",
          textAlign: "left",
          fontFamily: "'Source Sans 3', sans-serif",
        }}
      >
        <span style={{ flex: 1, minWidth: 0 }}>
          <span style={{ color: "white", fontWeight: 700, fontSize: "0.95rem", display: "block", marginBottom: 2 }}>{job.position}</span>
          <span style={{ color: "rgba(255,255,255,0.55)", fontSize: "0.8rem", display: "block" }}>
            {highlightCompany(job.company)}&nbsp;•&nbsp;{job.location}
          </span>
          <ExpiryNote job={job} onDark />
        </span>
        <span style={{
          color: "rgba(255,255,255,0.5)",
          fontSize: "0.7rem",
          flexShrink: 0,
          transition: "transform 0.15s",
          transform: expanded ? "rotate(180deg)" : "none",
          display: "inline-block",
        }}>
          ▼
        </span>
      </button>

      {expanded && (
        <div style={{ padding: "0 20px 16px", animation: "expandDown 0.18s ease both" }}>
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <RefRequirementRow label="Education" value={EDUCATION_LEVELS.find(e => e.rank === job.minEducationRank)?.label || "—"} />
            <RefRequirementRow label="Education Background" value="School & Degree/Course required" />
            {job.requiredSkills.length > 0 && (
              <RefRequirementRow label="Skills" value={job.requiredSkills.join(", ")} />
            )}
            {job.expiresOn && (
              <RefRequirementRow label="Accepting applications" value={expiryLabel(job).replace(/^Apply until /, "Until ")} />
            )}
          </div>
        </div>
      )}
    </div>
  );
}

function RefRequirementRow({ label, value }: { label: string; value: string }) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "2px 12px", fontSize: "0.8rem" }}>
      <span style={{ color: "rgba(255,255,255,0.45)", flexShrink: 0 }}>{label}</span>
      <span style={{ color: "rgba(255,255,255,0.85)", fontWeight: 600, textAlign: "right", minWidth: 0, wordBreak: "break-word" }}>{value}</span>
    </div>
  );
}

// ── Word counter shown under the typable "please specify" boxes ───────────────

function WordCountHint({ value }: { value: string }) {
  const words = countWords(value);
  const over  = words > MAX_FREE_TEXT_WORDS || value.length > MAX_FREE_TEXT_CHARS;
  return (
    <p style={{ margin: "5px 0 0", fontSize: "0.74rem", textAlign: "right", color: over ? COLORS.red : COLORS.mutedText, fontWeight: over ? 700 : 400 }}>
      {words} / {MAX_FREE_TEXT_WORDS} words
    </p>
  );
}

// ── Step 1 card ───────────────────────────────────────────────────────────────

interface Step1CardProps {
  form: FormState;
  jobs: JobListing[];
  step1Issues: string[];
  isMobile: boolean;
  onUpdateForm: (patch: Partial<FormState>) => void;
  onToggleLanguage: (lang: string) => void;
  onNext: () => void;
  onNavigateHome: () => void;
  onEmailVerified: (email: string, token: string, returningApplicant: ReturningApplicant | null) => void;
  onChangeEmail: () => void;
}

function Step1Card({
  form, jobs, step1Issues,
  onUpdateForm, onToggleLanguage, onNext,
  onEmailVerified, onChangeEmail,
}: Step1CardProps) {
  const [emailWidgetKey, setEmailWidgetKey] = useState(0);

  const handleEmailChangeClick = () => {
    onChangeEmail();
    setEmailWidgetKey(k => k + 1);
  };

  // Dropdown suggestions built from the admin-managed jobs. Uppercased to match
  // the uppercase text the inputs store. Applicants can still type their own.
  const occupationSuggestions = useMemo(
    () => Array.from(new Set(jobs.map(j => j.position.trim().toUpperCase()).filter(Boolean))).sort(),
    [jobs]
  );
  const locationSuggestions = useMemo(
    () => Array.from(new Set(jobs.map(j => j.location.trim().toUpperCase()).filter(Boolean))).sort(),
    [jobs]
  );

  const hasIssue = (...exactMessages: string[]) =>
    exactMessages.some(msg => step1Issues.includes(msg));

  // First issue whose text starts with any of the given prefixes (or undefined).
  // Used for fields that can fail in more than one way (required / invalid / too long).
  const firstIssue = (...prefixes: string[]) =>
    step1Issues.find(i => prefixes.some(p => i.startsWith(p)));

  const firstNameIssue  = firstIssue("First name");
  const middleNameIssue = firstIssue("Middle name");
  const lastNameIssue   = firstIssue("Last name");
  const contactIssue    = firstIssue("Contact number", "Please enter a valid contact number");
  const addressIssue    = firstIssue("Address");
  const birthdayIssue   = firstIssue("Birthday", "Please enter a valid birthday", "You must be at least");
  const occupationIssue = firstIssue("Preferred occupation");
  const locationIssue   = firstIssue("Preferred work location");

  // Employment sub-questions (messages come from getStep1Issues in Jobs.tsx).
  const employmentTypeIssue   = firstIssue("Please select your type of employment");
  const employmentDetailIssue = firstIssue("Employment details");
  const monthsIssue           = firstIssue("Months looking for work");
  const unempReasonIssue      = firstIssue("Please select your reason for unemployment");
  const unempDetailIssue      = firstIssue("Country", "Reason details");

  const isEmployed   = form.employmentStatus === "Employed";
  const isUnemployed = form.employmentStatus === "Unemployed";

  const employedNeedsDetail   = EMPLOYED_NEEDS_DETAIL.includes(form.employmentType);
  const unemployedNeedsDetail = UNEMPLOYED_NEEDS_DETAIL.includes(form.unemployedReason);
  const isAbroad              = form.unemployedReason === UNEMPLOYED_ABROAD;

  // Changing the status clears the answers that belonged to the other status,
  // so stale values are never sent.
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

  const detailTextareaStyle = (hasError: boolean): React.CSSProperties => ({
    ...fieldInputStyle(hasError),
    minHeight: 78,
    resize: "vertical",
    lineHeight: 1.5,
  });

  return (
    <>
      <span style={labelCaps}>Step 1 of 2</span>
      <h1 style={pageHeading}>Personal Information</h1>
      <p style={pageSubtext}>
        Please fill out the required details and information. Once all information is
        provided, click <strong>Next</strong> to match your qualifications with the available vacancies. Indicate{" "}
        <strong>N/A</strong> if not applicable. Prepare your updated resume.
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>

        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <Field label="First Name" required style={{ flex: "1 1 200px" }} error={firstNameIssue}>
            <input style={fieldInputStyle(!!firstNameIssue)} value={form.firstName} maxLength={LIMITS.name} autoComplete="given-name" onChange={e => onUpdateForm({ firstName: e.target.value.toUpperCase() })} placeholder="JUAN" />
          </Field>
          <Field label="Middle Name" required style={{ flex: "1 1 160px" }} error={middleNameIssue}>
            <input style={fieldInputStyle(!!middleNameIssue)} value={form.middleName} maxLength={LIMITS.name} autoComplete="additional-name" onChange={e => onUpdateForm({ middleName: e.target.value.toUpperCase() })} placeholder="SANTOS" />
          </Field>
          <Field label="Last Name" required style={{ flex: "1 1 200px" }} error={lastNameIssue}>
            <input style={fieldInputStyle(!!lastNameIssue)} value={form.lastName} maxLength={LIMITS.name} autoComplete="family-name" onChange={e => onUpdateForm({ lastName: e.target.value.toUpperCase() })} placeholder="DELA CRUZ" />
          </Field>
        </div>

        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <Field
            label="Email Address"
            required
            style={{ flex: "1 1 240px" }}
            error={hasIssue("Please verify your email before continuing.") ? "Please verify your email before continuing." : undefined}
          >
            <InlineEmailVerification
              key={emailWidgetKey}
              formLabel="Job Application"
              otpUrl={JOBS_SUBMIT_URL}
              onVerified={onEmailVerified}
              onChangeEmail={handleEmailChangeClick}
            />
          </Field>
          <Field label="Contact Number" required style={{ flex: "1 1 180px" }} error={contactIssue}>
            <input type="tel" inputMode="tel" autoComplete="tel" maxLength={LIMITS.contact} style={fieldInputStyle(!!contactIssue)} value={form.contact} onChange={e => onUpdateForm({ contact: e.target.value.toUpperCase() })} placeholder="09XXXXXXXXX" />
          </Field>
        </div>

        <Field label="Address ( House No./Street, District/Brgy, Municipality/City, Province )" required error={addressIssue}>
          <input
            style={fieldInputStyle(!!addressIssue)}
            value={form.address}
            maxLength={LIMITS.address}
            autoComplete="street-address"
            onChange={e => onUpdateForm({ address: e.target.value.toUpperCase() })}
            placeholder="HOUSE NO./STREET, DISTRICT/BRGY, MUNICIPALITY/CITY, PROVINCE"
          />
        </Field>

        <SectionDivider title="Personal Profile" />

        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <Field label="Birthday" required style={{ flex: "1 1 180px" }} error={birthdayIssue}>
            <input type="date" style={fieldInputStyle(!!birthdayIssue)} value={form.birthday} onChange={e => onUpdateForm({ birthday: e.target.value })} />
          </Field>
          <Field label="Sex" required style={{ flex: "1 1 180px" }} error={hasIssue("Gender is required.") ? "Gender is required." : undefined}>
            <select style={fieldInputStyle(hasIssue("Gender is required."))} value={form.gender} onChange={e => onUpdateForm({ gender: e.target.value })}>
              <option value="">Select Sex</option>
              {GENDER_OPTIONS.map(g => <option key={g} value={g}>{g}</option>)}
            </select>
          </Field>
          <Field label="Civil Status" required style={{ flex: "1 1 180px" }} error={hasIssue("Civil status is required.") ? "Civil status is required." : undefined}>
            <select style={fieldInputStyle(hasIssue("Civil status is required."))} value={form.civilStatus} onChange={e => onUpdateForm({ civilStatus: e.target.value })}>
              <option value="">Select civil status</option>
              {CIVIL_STATUS_OPTIONS.map(c => <option key={c} value={c}>{c}</option>)}
            </select>
          </Field>
        </div>

        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <Field label="Disability" required style={{ flex: "1 1 180px" }} error={hasIssue("Please indicate if you have a disability.") ? "Please indicate if you have a disability." : undefined}>
            <select style={fieldInputStyle(hasIssue("Please indicate if you have a disability."))} value={form.hasDisability} onChange={e => onUpdateForm({ hasDisability: e.target.value, ...(e.target.value !== "Yes" ? { disabilityDetails: "" } : {}) })}>
              <option value="">Select an option</option>
              {DISABILITY_OPTIONS.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </Field>
          {form.hasDisability === "Yes" && (
            <Field label="Please specify (optional)" style={{ flex: "2 1 240px" }}>
              <input style={inputStyle} value={form.disabilityDetails} maxLength={LIMITS.disabilityDetails} onChange={e => onUpdateForm({ disabilityDetails: e.target.value.toUpperCase() })} placeholder="E.G. VISUAL IMPAIRMENT, MOBILITY IMPAIRMENT, ETC." />
            </Field>
          )}
        </div>

        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <Field label="Employment Status" required style={{ flex: "1 1 180px" }} error={hasIssue("Employment status is required.") ? "Employment status is required." : undefined}>
            <select style={fieldInputStyle(hasIssue("Employment status is required."))} value={form.employmentStatus} onChange={e => handleEmploymentStatusChange(e.target.value)}>
              <option value="">Select status</option>
              {EMPLOYMENT_STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Are you an OFW?" required style={{ flex: "1 1 180px" }} error={hasIssue("OFW status is required.") ? "OFW status is required." : undefined}>
            <select style={fieldInputStyle(hasIssue("OFW status is required."))} value={form.ofwStatus} onChange={e => onUpdateForm({ ofwStatus: e.target.value })}>
              <option value="">Select status</option>
              {OFW_STATUS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="4Ps Beneficiary" required hint="Pantawid Pamilyang Pilipino Program" style={{ flex: "1 1 180px" }} error={hasIssue("Please indicate if you are a 4Ps beneficiary.") ? "Please indicate if you are a 4Ps beneficiary." : undefined}>
            <select style={fieldInputStyle(hasIssue("Please indicate if you are a 4Ps beneficiary."))} value={form.fourPsBeneficiary} onChange={e => onUpdateForm({ fourPsBeneficiary: e.target.value })}>
              <option value="">Select an option</option>
              {FOUR_PS_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
        </div>

        {/* ── Employed: type of employment (+ details for Self-employed / Other) ── */}
        {isEmployed && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "16px 18px", borderRadius: 10, background: "rgba(26,29,94,0.03)", border: "1.5px solid rgba(26,29,94,0.08)", animation: "expandDown 0.18s ease both" }}>
            <Field label="Type of Employment" required error={employmentTypeIssue}>
              <select
                style={fieldInputStyle(!!employmentTypeIssue)}
                value={form.employmentType}
                onChange={e => {
                  const v = e.target.value;
                  onUpdateForm({
                    employmentType: v,
                    ...(EMPLOYED_NEEDS_DETAIL.includes(v) ? {} : { employmentTypeDetail: "" }),
                  });
                }}
              >
                <option value="">Select type of employment</option>
                {EMPLOYED_TYPE_OPTIONS.map(t => (
                  <option key={t} value={t}>
                    {EMPLOYED_NEEDS_DETAIL.includes(t) ? `${t} (please specify)` : t}
                  </option>
                ))}
              </select>
            </Field>

            {employedNeedsDetail && (
              <Field label="Please specify" required error={employmentDetailIssue}>
                <textarea
                  style={detailTextareaStyle(!!employmentDetailIssue)}
                  value={form.employmentTypeDetail}
                  maxLength={MAX_FREE_TEXT_CHARS}
                  onChange={e => onUpdateForm({ employmentTypeDetail: e.target.value.toUpperCase() })}
                  placeholder={form.employmentType === "Self-employed" ? "E.G. SARI-SARI STORE OWNER" : "PLEASE SPECIFY YOUR TYPE OF EMPLOYMENT"}
                />
                <WordCountHint value={form.employmentTypeDetail} />
              </Field>
            )}
          </div>
        )}

        {/* ── Unemployed: months looking for work + reason (+ details) ── */}
        {isUnemployed && (
          <div style={{ display: "flex", flexDirection: "column", gap: 16, padding: "16px 18px", borderRadius: 10, background: "rgba(26,29,94,0.03)", border: "1.5px solid rgba(26,29,94,0.08)", animation: "expandDown 0.18s ease both" }}>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <Field
                label="How long have you been looking for work? (months)"
                required
                hint={`0 to ${MAX_MONTHS_LOOKING}`}
                style={{ flex: "1 1 240px" }}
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

              <Field label="Reason for Unemployment" required style={{ flex: "1 1 240px" }} error={unempReasonIssue}>
                <select
                  style={fieldInputStyle(!!unempReasonIssue)}
                  value={form.unemployedReason}
                  onChange={e => onUpdateForm({ unemployedReason: e.target.value, unemployedReasonDetail: "" })}
                >
                  <option value="">Select a reason</option>
                  {UNEMPLOYED_REASON_OPTIONS.map(r => (
                    <option key={r} value={r}>
                      {r === UNEMPLOYED_ABROAD
                        ? `${r} — specify country`
                        : UNEMPLOYED_NEEDS_DETAIL.includes(r)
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
                    maxLength={MAX_FREE_TEXT_CHARS}
                    onChange={e => onUpdateForm({ unemployedReasonDetail: e.target.value.toUpperCase() })}
                    placeholder="E.G. SAUDI ARABIA"
                  />
                  <WordCountHint value={form.unemployedReasonDetail} />
                </Field>
              ) : (
                <Field label="Please specify" required error={unempDetailIssue}>
                  <textarea
                    style={detailTextareaStyle(!!unempDetailIssue)}
                    value={form.unemployedReasonDetail}
                    maxLength={MAX_FREE_TEXT_CHARS}
                    onChange={e => onUpdateForm({ unemployedReasonDetail: e.target.value.toUpperCase() })}
                    placeholder="PLEASE SPECIFY YOUR REASON"
                  />
                  <WordCountHint value={form.unemployedReasonDetail} />
                </Field>
              )
            )}
          </div>
        )}

        <SectionDivider title="Job Preferences" />

        {/* Native dropdown suggestions fed by the admin-added jobs. */}
        <datalist id="peso-occupation-options">
          {occupationSuggestions.map(o => <option key={o} value={o} />)}
        </datalist>
        <datalist id="peso-location-options">
          {locationSuggestions.map(l => <option key={l} value={l} />)}
        </datalist>

        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <Field label="Preferred Occupation" required hint="Pick a suggestion or type your own" style={{ flex: "1 1 240px" }} error={occupationIssue}>
            <input
              list="peso-occupation-options"
              autoComplete="off"
              maxLength={LIMITS.occupation}
              style={fieldInputStyle(!!occupationIssue)}
              value={form.preferredOccupation}
              onChange={e => onUpdateForm({ preferredOccupation: e.target.value.toUpperCase() })}
              placeholder="E.G. CASHIER, OFFICE STAFF, DRIVER"
            />
          </Field>
          <Field label="Preferred Work Location" required hint="Pick a suggestion or type your own" style={{ flex: "1 1 240px" }} error={locationIssue}>
            <input
              list="peso-location-options"
              autoComplete="off"
              maxLength={LIMITS.location}
              style={fieldInputStyle(!!locationIssue)}
              value={form.preferredWorkLocation}
              onChange={e => onUpdateForm({ preferredWorkLocation: e.target.value.toUpperCase() })}
              placeholder="E.G. ROXAS CITY, CAPIZ"
            />
          </Field>
        </div>

        <Field label="Language Proficiency" required error={hasIssue("Please select at least one language you're proficient in.") ? "Please select at least one language you're proficient in." : undefined}>
          <p style={{ color: COLORS.bodyText, fontSize: "0.85rem", marginBottom: 10, marginTop: -4 }}>
            Select all languages you can speak/write proficiently.
          </p>
          <div style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
            {LANGUAGE_OPTIONS.map(lang => {
              const checked = form.languages.includes(lang);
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
            <input style={{ ...inputStyle, marginTop: 10, border: hasIssue("Please specify your other language(s).") ? "1.5px solid #c0151a" : inputStyle.border as string }} value={form.otherLanguage} maxLength={LIMITS.otherLanguage} onChange={e => onUpdateForm({ otherLanguage: e.target.value.toUpperCase() })} placeholder="PLEASE SPECIFY OTHER LANGUAGE(S)" />
          )}
        </Field>

        {step1Issues.length > 0 && (
          <div style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "14px 18px", animation: "fadeUp 0.25s ease both" }}>
            <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.85rem", marginBottom: 6 }}>Please fix the following before continuing:</p>
            <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 4 }}>
              {step1Issues.map((issue, i) => (
                <li key={i} style={{ color: COLORS.bodyText, fontSize: "0.83rem", lineHeight: 1.5 }}>{issue}</li>
              ))}
            </ul>
          </div>
        )}

        <div className="peso-btn-row" style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <button type="button" onClick={onNext} style={primaryButtonStyle(false)}
            onMouseEnter={e => { e.currentTarget.style.background = COLORS.redHover; }}
            onMouseLeave={e => { e.currentTarget.style.background = COLORS.red; }}>
            Next: Job Matching
            <span style={{ fontSize: "1rem" }}>→</span>
          </button>
        </div>
      </div>
    </>
  );
}

// ── Step 2 card ───────────────────────────────────────────────────────────────

interface Step2CardProps {
  form: FormState;
  jobs: JobListing[];
  jobsLoading: boolean;
  jobsError: string | null;
  onRetryJobs: () => void;
  chosenJobIds: string[];
  jobResults: JobResult[];
  submitted: boolean;
  submitting: boolean;
  submitError: string | null;
  submitSuccess: boolean;
  qualifiedResults: JobResult[];
  notQualifiedResults: JobResult[];
  anyQualified: boolean;
  allQualified: boolean;
  onUpdateForm: (patch: Partial<FormState>) => void;
  onToggleSkill: (skill: string) => void;
  onToggleChosenJob: (id: string) => void;
  onBack: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onNavigateHome: () => void;
  appliedJobIds: string[];
}

function Step2Card({
  form, jobs, jobsLoading, jobsError, onRetryJobs,
  chosenJobIds, jobResults, submitted, submitting, submitError, submitSuccess,
  qualifiedResults, notQualifiedResults, anyQualified, allQualified,
  onUpdateForm, onToggleSkill, onToggleChosenJob, onBack, onSubmit, appliedJobIds,
}: Step2CardProps) {
  const resumeTrimmed = form.resumeLink.trim();
  const resumeValid   = !!resumeTrimmed && isValidGDriveLink(resumeTrimmed);

  const submitDisabled =
    chosenJobIds.length === 0 ||
    submitting ||
    !form.consentGiven ||
    !resumeValid;

  const consentError = submitted && !form.consentGiven;
  const schoolError  = submitted && !form.school.trim();
  const degreeError  = submitted && !form.degree.trim();
  const resumeError  = submitted && !resumeValid;

  const educationOptions = EDUCATION_LEVELS.map(lvl => ({
    value: String(lvl.rank),
    label: lvl.label,
  }));

  const navBtnBase: React.CSSProperties = {
    background: "transparent", border: "1.5px solid rgba(26,29,94,0.15)",
    color: COLORS.navy, cursor: "pointer", display: "flex", alignItems: "center", gap: 6,
    padding: "10px 14px", minHeight: 40, borderRadius: 7, fontWeight: 700, fontSize: "0.82rem",
    fontFamily: "'Source Sans 3', sans-serif", transition: "all 0.15s",
  };

  return (
    <>
      <div style={{ display: "flex", gap: 10, marginBottom: 20, flexWrap: "wrap" }}>
        <button type="button" onClick={onBack} style={navBtnBase}
          onMouseEnter={e => { e.currentTarget.style.background = "rgba(26,29,94,0.04)"; e.currentTarget.style.borderColor = "rgba(26,29,94,0.3)"; }}
          onMouseLeave={e => { e.currentTarget.style.background = "transparent"; e.currentTarget.style.borderColor = "rgba(26,29,94,0.15)"; }}>
          ← Back to Your Info
        </button>
      </div>

      <span style={labelCaps}>Step 2 of 2</span>
      <h1 style={pageHeading}>Job Matching and Referral</h1>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>

        <SectionDivider title="Eligibility Info" />

        <Field label="Educational Attainment" required>
          <ScrollSelect
            value={form.education === 0 ? "" : String(form.education)}
            placeholder="Select your highest attainment"
            options={educationOptions}
            onChange={v => onUpdateForm({ education: v === "" ? 0 : Number(v) })}
            hasError={false}
            visibleRows={6}
          />
        </Field>

        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          <Field label="School" required style={{ flex: "1 1 240px" }} error={schoolError ? "School name is required." : undefined}>
            <input
              style={fieldInputStyle(schoolError)}
              value={form.school}
              maxLength={LIMITS.school}
              onChange={e => onUpdateForm({ school: e.target.value })}
              placeholder="e.g. Filamer Christian University"
            />
          </Field>

          <Field
            label="Degree / Course"
            required
            hint="Pick from list or type your own"
            style={{ flex: "1 1 240px" }}
            error={degreeError ? "Degree/Course is required." : undefined}
          >
            <DegreeCombobox
              value={form.degree}
              onChange={v => onUpdateForm({ degree: v })}
              hasError={degreeError}
            />
          </Field>
        </div>

        <Field
          label="Resume (Google Drive Link)"
          required
          hint="Must be set to 'Anyone with the link'"
          error={
            resumeError
              ? (!resumeTrimmed
                  ? "Resume link is required."
                  : "Resume link must be a valid Google Drive link.")
              : undefined
          }
        >
          <div style={{ position: "relative" }}>
            <input
              type="url"
              inputMode="url"
              autoCapitalize="none"
              autoCorrect="off"
              maxLength={LIMITS.resume}
              style={{ ...inputStyle, paddingRight: resumeTrimmed ? "40px" : "14px", border: resumeError ? "1.5px solid #c0151a" : resumeTrimmed ? resumeValid ? "1.5px solid #3fae5a" : "1.5px solid #c0151a" : inputBorder, transition: "border-color 0.2s" }}
              value={form.resumeLink}
              onChange={e => onUpdateForm({ resumeLink: e.target.value })}
              placeholder="https://drive.google.com/file/d/…"
            />
            {resumeTrimmed && (
              <span style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)", fontSize: "1rem", lineHeight: 1, pointerEvents: "none" }}>
                {resumeValid ? "✅" : "❌"}
              </span>
            )}
          </div>
          <p style={{ margin: "6px 0 0", fontSize: "0.78rem", color: COLORS.mutedText, lineHeight: 1.5 }}>
            Go to <a href="https://drive.google.com" target="_blank" rel="noopener noreferrer" style={{ color: COLORS.navy, fontWeight: 600 }}>Google Drive</a>{" "}
            → right-click your resume → <em>Share</em> → <em>"Anyone with the link"</em> → copy &amp; paste here.
          </p>
        </Field>

        <Field label="Available Vacancies" required>
          <p style={{ color: COLORS.bodyText, fontSize: "0.85rem", marginBottom: 10, marginTop: -4 }}>
            Select all Vacancies you'd like to apply for. Checking a position reveals its details and lets you confirm the related skills.
          </p>

          {jobsLoading ? (
            <p style={{ color: COLORS.mutedText, fontSize: "0.88rem", margin: 0 }}>Loading available positions…</p>
          ) : jobsError ? (
            <div style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "14px 18px" }}>
              <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.85rem", margin: "0 0 8px" }}>
                We couldn't load the available positions. {jobsError}
              </p>
              <button type="button" onClick={onRetryJobs}
                style={{ background: COLORS.navy, color: "white", border: "none", padding: "10px 18px", borderRadius: 7, fontWeight: 700, fontSize: "0.82rem", cursor: "pointer", fontFamily: "'Source Sans 3', sans-serif" }}>
                Try again
              </button>
            </div>
          ) : jobs.length === 0 ? (
            <p style={{ color: COLORS.mutedText, fontSize: "0.88rem", margin: 0 }}>There are no open positions right now. Please check back soon.</p>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {jobs.map(j => (
                <JobOptionCard
                  key={j.id}
                  job={j}
                  isChosen={chosenJobIds.includes(j.id)}
                  isApplied={appliedJobIds.includes(j.id)}
                  result={jobResults.find(r => r.jobId === j.id) ?? null}
                  form={form}
                  onToggleChosenJob={onToggleChosenJob}
                  onToggleSkill={onToggleSkill}
                />
              ))}
            </div>
          )}
          {submitted && chosenJobIds.length === 0 && (
            <p style={{ color: COLORS.red, fontSize: "0.82rem", marginTop: 8 }}>Please select at least one position.</p>
          )}
        </Field>

        <SectionDivider title="Data Privacy Consent" />

        <ConsentBox
          checked={form.consentGiven}
          onChange={checked => onUpdateForm({ consentGiven: checked })}
          highlightError={consentError}
        />

        {submitError && jobResults.length === 0 && (
          <div style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "14px 18px", animation: "fadeUp 0.25s ease both" }}>
            <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.85rem", margin: 0 }}>{submitError}</p>
          </div>
        )}

        <button
          type="button"
          className="peso-primary-btn"
          onClick={onSubmit}
          disabled={submitDisabled}
          style={primaryButtonStyle(submitDisabled)}
          onMouseEnter={e => { if (!submitDisabled) e.currentTarget.style.background = COLORS.redHover; }}
          onMouseLeave={e => { if (!submitDisabled) e.currentTarget.style.background = COLORS.red; }}>
          {submitting && (
            <span style={{ display: "inline-block", width: 14, height: 14, border: "2px solid rgba(255,255,255,0.4)", borderTopColor: "white", borderRadius: "50%", animation: "spin 0.7s linear infinite" }} />
          )}
          {submitting ? "Submitting…" : "Submit Application"}
        </button>

        {!submitted && chosenJobIds.length > 0 && (!resumeValid || !form.consentGiven) && (
          <p style={{ color: COLORS.mutedText, fontSize: "0.8rem", marginTop: -4 }}>
            {!resumeValid && !form.consentGiven
              ? "Please provide a valid resume link and agree to the Data Privacy Consent above to enable submission."
              : !resumeValid
                ? "Please provide a valid Google Drive resume link above to enable submission."
                : "Please agree to the Data Privacy Consent above to enable submission."}
          </p>
        )}
      </div>

      {jobResults.length > 0 && (
        <div style={{ marginTop: 28, display: "flex", flexDirection: "column", gap: 16 }}>
          {allQualified && (
            <ResultsBanner tone="success">
              <h4 style={resultsHeading(COLORS.greenText)}>
                You qualify for all {qualifiedResults.length > 1 ? `${qualifiedResults.length} selected positions` : "the selected position"}!
              </h4>
              <JobResultList jobs={jobs} results={qualifiedResults} color={COLORS.greenText} prefix="" />
              {submitting && <p style={{ color: COLORS.bodyText, fontSize: "0.88rem", lineHeight: 1.6, margin: "12px 0 0" }}>Submitting your application…</p>}
              {submitSuccess && (
                <>
                  <p style={{ color: COLORS.greenText, fontSize: "0.9rem", fontWeight: 700, lineHeight: 1.6, margin: "12px 0 10px" }}>
                    ✅ Your application has been submitted! Please check your email for confirmation.
                  </p>
                </>
              )}
              {submitError && <p style={{ color: COLORS.red, fontSize: "0.88rem", lineHeight: 1.6, margin: "12px 0 0" }}>⚠️ We couldn't submit your application ({submitError}). Please try again.</p>}
            </ResultsBanner>
          )}

          {anyQualified && !allQualified && (
            <ResultsBanner tone="warning">
              <h4 style={resultsHeading(COLORS.amberText)}>
                You qualify for {qualifiedResults.length} of {jobResults.length} selected positions — but you must qualify for all to proceed.
              </h4>
              <JobResultList jobs={jobs} results={qualifiedResults} color={COLORS.greenText} prefix="✓ " />
              <p style={{ color: COLORS.bodyText, fontSize: "0.85rem", marginTop: 4, marginBottom: 0 }}>
                Fix the issues below for the remaining position(s), or deselect them if you only want to apply for the ones you qualify for.
              </p>
            </ResultsBanner>
          )}

          {notQualifiedResults.length > 0 && (
            <ResultsBanner tone="error">
              <h4 style={resultsHeading(COLORS.red, 12)}>
                {notQualifiedResults.length === 1 ? "You don't meet the requirements for 1 position yet:" : `You don't meet the requirements for ${notQualifiedResults.length} positions yet:`}
              </h4>
              {notQualifiedResults.map(r => {
                const j = jobs.find(jj => jj.id === r.jobId);
                return (
                  <div key={r.jobId} style={{ marginBottom: 14 }}>
                    <p style={{ color: COLORS.navy, fontWeight: 700, fontSize: "0.88rem", marginBottom: 6 }}>
                      {j ? `${j.position} at ${j.company}` : "Unavailable position"}
                    </p>
                    <ul style={{ margin: 0, paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4 }}>
                      {r.issues.map((issue, i) => <li key={i} style={{ color: COLORS.bodyText, fontSize: "0.85rem", lineHeight: 1.5 }}>{issue}</li>)}
                    </ul>
                  </div>
                );
              })}
              <p style={{ color: COLORS.bodyText, fontSize: "0.85rem", marginTop: 4, marginBottom: 0 }}>You can go back and update your details, then check again.</p>
            </ResultsBanner>
          )}
        </div>
      )}
    </>
  );
}

// ── Job option card ───────────────────────────────────────────────────────────

function JobOptionCard({ job, isChosen, isApplied, result, form, onToggleChosenJob, onToggleSkill }: {
  job: JobListing; isChosen: boolean; isApplied: boolean; result: JobResult | null;
  form: FormState; onToggleChosenJob: (id: string) => void; onToggleSkill: (skill: string) => void;
}) {
  const [appliedExpanded, setAppliedExpanded] = useState(true);

  const borderColor = isApplied ? "rgba(63,174,90,0.5)"
    : result ? result.status === "qualified" ? "rgba(63,174,90,0.5)" : "rgba(192,21,26,0.35)"
    : isChosen ? "rgba(26,29,94,0.25)" : "rgba(26,29,94,0.1)";
  const bgColor = isApplied ? "rgba(63,174,90,0.06)"
    : result ? result.status === "qualified" ? "rgba(63,174,90,0.05)" : "rgba(192,21,26,0.04)"
    : isChosen ? "rgba(26,29,94,0.04)" : "transparent";

  const showExpanded = isApplied ? appliedExpanded : isChosen;
  const matchPercent = getMatchPercent(job, form);

  return (
    <div style={{ border: `1.5px solid ${borderColor}`, borderRadius: 8, background: bgColor, transition: "all 0.18s", overflow: "hidden", opacity: isApplied ? 0.85 : 1 }}>
      <div style={{ display: "flex", alignItems: "flex-start", gap: 12, padding: "12px 14px", cursor: isApplied ? "default" : "pointer", flexWrap: "wrap" }}
        onClick={() => { if (isApplied) setAppliedExpanded(v => !v); }}>
        {isApplied ? (
          <span style={{ width: 18, height: 18, borderRadius: 4, flexShrink: 0, marginTop: 2, background: COLORS.green, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "0.7rem", color: "white", fontWeight: 900 }}>✓</span>
        ) : (
          <input type="checkbox" checked={isChosen} onChange={() => onToggleChosenJob(job.id)} onClick={e => e.stopPropagation()} style={{ width: 20, height: 20, accentColor: COLORS.navy, cursor: "pointer", marginTop: 1, flexShrink: 0 }} />
        )}
        <div style={{ flex: "1 1 140px", minWidth: 0 }}>
          <span style={{ color: COLORS.navy, fontWeight: 700, fontSize: "0.92rem", display: "block" }}>{job.position}</span>
          <span style={{ color: COLORS.bodyText, fontSize: "0.82rem" }}>
            {job.company}{job.salaryRange ? <>&nbsp;•&nbsp;{job.salaryRange}</> : null}
          </span>
          {!isApplied && <ExpiryNote job={job} />}
        </div>
        {isApplied ? (
          <span style={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", padding: "3px 10px", borderRadius: 99, color: COLORS.greenText, background: "rgba(63,174,90,0.12)", flexShrink: 0, alignSelf: "center" }}>✓ Applied</span>
        ) : result ? (
          <span style={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: 1, textTransform: "uppercase", padding: "3px 10px", borderRadius: 99, color: result.status === "qualified" ? COLORS.greenText : COLORS.red, background: result.status === "qualified" ? "rgba(63,174,90,0.1)" : "rgba(192,21,26,0.08)", flexShrink: 0, alignSelf: "center" }}>
            {result.status === "qualified" ? "✓ Qualified" : "✕ Not Qualified"}
          </span>
        ) : null}
        {isApplied && <span style={{ color: COLORS.mutedText, fontSize: "0.75rem", alignSelf: "center", flexShrink: 0, marginLeft: 2 }}>{appliedExpanded ? "▲" : "▼"}</span>}
      </div>

      {showExpanded && (
        <div className="peso-job-details" style={{ padding: "4px 14px 16px 44px", animation: "expandDown 0.2s ease both" }}>
          {job.description && (
            <p style={{ color: COLORS.bodyText, fontSize: "0.86rem", lineHeight: 1.6, margin: "0 0 14px" }}>{job.description}</p>
          )}

          {!isApplied && (
            <div style={{ marginBottom: 14 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", marginBottom: 6 }}>
                <span style={{ color: COLORS.navy, fontSize: "0.7rem", letterSpacing: 1.5, textTransform: "uppercase", fontWeight: 800 }}>Eligibility Match</span>
                <span style={{ color: COLORS.red, fontWeight: 800, fontSize: "0.95rem" }}>{matchPercent}%</span>
              </div>
              <div style={{ height: 7, borderRadius: 5, background: "rgba(26,29,94,0.1)", overflow: "hidden" }}>
                <div style={{ height: "100%", width: `${matchPercent}%`, background: matchPercent === 100 ? COLORS.green : COLORS.gold, transition: "width 0.35s ease, background 0.35s ease", borderRadius: 5 }} />
              </div>
            </div>
          )}

          <div style={{ background: "rgba(26,29,94,0.04)", border: "1px solid rgba(26,29,94,0.08)", borderRadius: 8, padding: "12px 14px", marginBottom: 12 }}>
            <h5 style={microLabel}>Requirements</h5>
            <ul style={{ listStyle: "none", padding: 0, margin: 0, display: "flex", flexDirection: "column", gap: 7 }}>
              <RequirementRow label="Education" value={EDUCATION_LEVELS.find(e => e.rank === job.minEducationRank)?.label || "—"} />
              <EducationBackgroundStatusRow school={form.school} degree={form.degree} />
              {job.requiredSkills.length > 0 && (
                <RequirementRow label="Other" value={job.requiredSkills.join(", ")} />
              )}
              <ResumeStatusRow resumeLink={form.resumeLink} />
              {job.expiresOn && !isApplied && (
                <RequirementRow label="Applications close" value={expiryLabel(job).replace(/^Apply until /, "")} />
              )}
            </ul>
          </div>

          {job.requiredSkills.length > 0 && (
            <div>
              <p style={microLabel}>(please check if you possess the skills required for the position)</p>
              {isApplied && <p style={{ color: COLORS.greenText, fontSize: "0.8rem", fontWeight: 600, marginBottom: 8 }}>✓ You have already submitted an application for this position.</p>}
              <div style={{ display: "flex", flexDirection: "column", gap: 11 }}>
                {job.requiredSkills.map(skill => (
                  <label key={skill} style={{ display: "flex", alignItems: "center", gap: 10, cursor: isApplied ? "default" : "pointer", fontSize: "0.9rem", color: isApplied ? COLORS.mutedText : COLORS.navy, fontWeight: 600, minHeight: 28 }}>
                    <input type="checkbox" checked={isApplied ? true : form.skills.includes(skill)} disabled={isApplied} onChange={() => { if (!isApplied) onToggleSkill(skill); }} style={{ width: 19, height: 19, flexShrink: 0, accentColor: isApplied ? COLORS.green : COLORS.red, cursor: isApplied ? "default" : "pointer" }} />
                    <span style={{ minWidth: 0, wordBreak: "break-word" }}>{skill}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          {job.requiredSkills.length === 0 && isApplied && (
            <p style={{ color: COLORS.greenText, fontSize: "0.8rem", fontWeight: 600, margin: 0 }}>✓ You have already submitted an application for this position.</p>
          )}
        </div>
      )}
    </div>
  );
}

// ── Results banner ────────────────────────────────────────────────────────────

const RESULT_TONES = {
  success: { bg: "rgba(63,174,90,0.07)", border: "rgba(63,174,90,0.3)" },
  warning: { bg: "rgba(245,200,66,0.08)", border: "rgba(245,200,66,0.4)" },
  error:   { bg: "rgba(192,21,26,0.06)", border: "rgba(192,21,26,0.25)" },
} as const;

function ResultsBanner({ tone, children }: { tone: keyof typeof RESULT_TONES; children: React.ReactNode }) {
  const { bg, border } = RESULT_TONES[tone];
  return <div className="peso-banner" style={{ background: bg, border: `1.5px solid ${border}`, borderRadius: 10, padding: "18px 22px", animation: "fadeUp 0.3s ease both" }}>{children}</div>;
}

function resultsHeading(color: string, marginBottom = 6): React.CSSProperties {
  return { color, fontSize: "0.95rem", fontWeight: 800, marginBottom };
}

function JobResultList({ jobs, results, color, prefix }: { jobs: JobListing[]; results: JobResult[]; color: string; prefix: string }) {
  return (
    <ul style={{ margin: "0 0 12px", paddingLeft: 20, display: "flex", flexDirection: "column", gap: 4 }}>
      {results.map(r => {
        const j = jobs.find(jj => jj.id === r.jobId);
        if (!j) return null;
        return <li key={r.jobId} style={{ color, fontSize: "0.88rem", fontWeight: 600 }}>{prefix}{j.position} at {j.company}</li>;
      })}
    </ul>
  );
}

function ExpiryNote({ job, onDark = false }: { job: JobListing; onDark?: boolean }) {
  const label = expiryLabel(job);
  if (!label) return null;

  const left   = daysUntilExpiry(job);
  const urgent = left !== null && left <= 3;

  const color = onDark
    ? (urgent ? "#ffb3b3" : COLORS.gold)
    : (urgent ? COLORS.red : COLORS.amberText);

  return (
    <span style={{ display: "block", color, fontSize: "0.76rem", fontWeight: 700, marginTop: 3, wordBreak: "break-word" }}>
      ⏰ {label}
    </span>
  );
}

// ── Small reusable subcomponents ──────────────────────────────────────────────

function Field({ label, required, hint, style, error, children }: { label: string; required?: boolean; hint?: string; style?: React.CSSProperties; error?: string; children: React.ReactNode }) {
  return (
    // "peso-field" is only attached when the Field sits in a flex row (i.e. has
    // its own flex style), so on phones those rows collapse to one column.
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

function fieldInputStyle(hasError: boolean): React.CSSProperties {
  return { ...inputStyle, border: hasError ? "1.5px solid #c0151a" : inputBorder };
}

function SectionDivider({ title }: { title: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 12, margin: "6px 0 -4px" }}>
      <span style={{ fontSize: "0.72rem", fontWeight: 800, letterSpacing: 2.5, textTransform: "uppercase", color: COLORS.red, whiteSpace: "nowrap" }}>{title}</span>
      <div style={{ flex: 1, height: 1, background: "rgba(26,29,94,0.1)" }} />
    </div>
  );
}

function ConsentBox({ checked, onChange, highlightError }: { checked: boolean; onChange: (checked: boolean) => void; highlightError: boolean }) {
  return (
    <div style={{ background: "rgba(26,29,94,0.03)", border: `1.5px solid ${highlightError ? COLORS.red : "rgba(26,29,94,0.12)"}`, borderRadius: 10, padding: "16px 18px", transition: "border-color 0.2s" }}>
      <label style={{ display: "flex", alignItems: "flex-start", gap: 12, cursor: "pointer" }}>
        <input type="checkbox" checked={checked} onChange={e => onChange(e.target.checked)} style={{ width: 20, height: 20, accentColor: COLORS.red, cursor: "pointer", marginTop: 2, flexShrink: 0 }} />
        <span style={{ color: COLORS.navy, fontSize: "0.85rem", lineHeight: 1.65 }}>
          This is to certify that all data/information that I have provided in this form are true to the best of my knowledge. This is also to authorize PESO to include my profile in the PESO Employment Information System and use my personal information for employment facilitation in accordance with R.A. No. 10173 of 2012. I further authorize PESO to share my name, contact details, address, educational attainment, and resume link with the employer(s) of the position(s) I am applying for. I am also aware that PESO is not obliged to seek employment on my behalf.
          <span style={{ color: COLORS.red }}> *</span>
        </span>
      </label>
      {highlightError && <p style={{ color: COLORS.red, fontSize: "0.8rem", marginTop: 8, marginBottom: 0, marginLeft: 32 }}>Please check this box to continue.</p>}
    </div>
  );
}

function ResumeStatusRow({ resumeLink }: { resumeLink: string }) {
  const empty = !resumeLink.trim();
  const valid = !empty && isValidGDriveLink(resumeLink.trim());
  return (
    <li style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "2px 16px", fontSize: "0.84rem" }}>
      <span style={{ color: COLORS.bodyText }}>Resume</span>
      <span style={{ color: empty ? COLORS.mutedText : valid ? COLORS.greenText : COLORS.red, fontWeight: 600, textAlign: "right", transition: "color 0.2s" }}>
        {empty ? "Not provided" : valid ? "✅ Valid Google Drive link" : "❌ Not a valid Drive link"}
      </span>
    </li>
  );
}

function EducationBackgroundStatusRow({ school, degree }: { school: string; degree: string }) {
  const complete = !!school.trim() && !!degree.trim();
  return (
    <li style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "2px 16px", fontSize: "0.84rem" }}>
      <span style={{ color: COLORS.bodyText }}>Education Background</span>
      <span style={{ color: complete ? COLORS.greenText : COLORS.mutedText, fontWeight: 600, textAlign: "right", transition: "color 0.2s" }}>
        {complete ? "✅ School & Degree provided" : "School & Degree required below"}
      </span>
    </li>
  );
}

function RequirementRow({ label, value }: { label: string; value: string }) {
  return (
    <li style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "2px 16px", fontSize: "0.84rem" }}>
      <span style={{ color: COLORS.bodyText }}>{label}</span>
      <span style={{ color: COLORS.navy, fontWeight: 600, textAlign: "right", minWidth: 0, wordBreak: "break-word" }}>{value}</span>
    </li>
  );
}