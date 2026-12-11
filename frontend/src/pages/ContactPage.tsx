import { useState, useEffect, useRef } from "react";
import isEmail from "validator/lib/isEmail";
import { isDisposableEmail, preloadDisposableDomainsWhenIdle } from "../utils/disposableEmail";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import PesoNavbar from "../pesolanding/PesoNavbar";
import { useEmailVerification } from "../../email/Emailverification";
import Footer from "./Footer";
import GoogleSignInButton, { GOOGLE_CLIENT_ID } from "../Employers/GoogleSignInButton";
import { verifyEmailWithGoogle } from "../utils/googleVerify";

// ── Types ─────────────────────────────────────────────────────────────────────

interface FormState {
  name: string;
  email: string;
  subject: string;
  message: string;
}

// ── Limits & rules ─────────────────────────────────────────────────────────────
// Mirror the checks in ContactPage.gs. The server enforces all of them again;
// these only give people quick feedback. If you change a number here, change
// it in ContactPage.gs too.

const LIMITS = {
  name: 60,
  email: 254,
  messageMin: 10,
  message: 2000,
} as const;

const NAME_RE = /^[^0-9<>=@#$%^&*()[\]{}|\\~"`;:?!+_]+$/;

const SUBJECT_OPTIONS = [
  "Job Placement Inquiry",
  "TUPAD Program",
  "SPES Program",
  "Overseas Employment",
  "Job Fair Schedule",
  "Skills Training / TESDA",
  "Employer Registration",
  "General Inquiry",
  "Other",
];

// Throwaway-email check: the 2 MB domain list downloads in the background (see utils/disposableEmail).
preloadDisposableDomainsWhenIdle();

function getContactIssues(form: FormState, emailVerified: boolean): string[] {
  const issues: string[] = [];

  const name = form.name.trim();
  if (!name) issues.push("Full name is required.");
  else if (name.length > LIMITS.name) issues.push(`Name is too long (maximum ${LIMITS.name} characters).`);
  else if (!NAME_RE.test(name)) issues.push("Name contains invalid characters.");

  if (!emailVerified) issues.push("Please verify your email before sending.");

  if (!form.subject) issues.push("Please select a subject.");

  const message = form.message.trim();
  if (!message) issues.push("Message is required.");
  else if (message.length < LIMITS.messageMin) issues.push(`Message is too short (minimum ${LIMITS.messageMin} characters).`);
  else if (message.length > LIMITS.message) issues.push(`Message is too long (maximum ${LIMITS.message} characters).`);

  return issues;
}

// ── Send cooldown (browser side) ────────────────────────────────────────────────
// A courtesy only: it stops accidental double sends. The real limits (per email
// per hour, whole site per hour) live on the server.

const COOLDOWN_SECONDS = 60;
const LS_LAST_SENT = "peso_contact_last_sent";

function cooldownRemaining(): number {
  try {
    const last = Number(localStorage.getItem(LS_LAST_SENT) || 0);
    if (!last) return 0;
    return Math.max(0, Math.ceil((last + COOLDOWN_SECONDS * 1000 - Date.now()) / 1000));
  } catch { return 0; }
}
function markSent(): void {
  try { localStorage.setItem(LS_LAST_SENT, String(Date.now())); } catch { /* silent */ }
}

// ── Responsive hook ────────────────────────────────────────────────────────────
// Same isMobile-boolean pattern used across SRA / LRA / JobFair design components.

function useIsMobile(breakpoint = 768) {
  const [isMobile, setIsMobile] = useState<boolean>(
    typeof window !== "undefined" ? window.innerWidth <= breakpoint : false
  );

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= breakpoint);
    handleResize();
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [breakpoint]);

  return isMobile;
}

// ── Laravel endpoints (messages land in the admin "Contact Us" page) ────────────
//   POST {API}/contact/otp/send     email a 6-digit code (needs a Turnstile token)
//   POST {API}/contact/otp/verify   check the code -> verification token
//   POST {API}/contact/submit       token check, rate limits, save, emails
// "Continue with Google" gives the same verification token (utils/googleVerify).

const API_BASE = `${(
  (import.meta.env.VITE_API_URL as string | undefined) ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "").replace(/\/api$/, "")}/api`;
const CONTACT_API     = `${API_BASE}/contact`;
const CONTACT_OTP_URL = `${CONTACT_API}/otp`;
const CONTACT_SCOPE   = "contact";

async function submitContactForm(
  form: FormState,
  verificationToken: string,
  honeypot: string
): Promise<{ success: boolean; error?: string }> {
  try {
    const res = await fetch(`${CONTACT_API}/submit`, {
      method:  "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body:    JSON.stringify({
        name:    form.name.trim(),
        email:   form.email.trim(),
        subject: form.subject.trim(),
        message: form.message.trim(),
        verificationToken,
        website: honeypot,
      }),
    });
    const data = await res.json().catch(() => null);

    if (res.ok && data?.success) return { success: true };
    if (res.status === 429) return { success: false, error: "Too many messages. Please wait a few minutes and try again." };
    return { success: false, error: data?.error || data?.message || "Something went wrong. Please try again." };
  } catch {
    return { success: false, error: "Cannot reach the server. Please check your connection and try again." };
  }
}

// ── Inline email verification (Turnstile + 6-digit code) ──────────────────────────
// Same flow as the Jobs form. Turnstile protects the "Send Code" step.

const TURNSTILE_OPTIONS = { theme: "light", size: "flexible" } as const;
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;

const verifyInputStyle: React.CSSProperties = {
  width: "100%", padding: "12px 16px",
  border: "1.5px solid rgba(26,29,94,0.15)",
  borderRadius: 8, fontSize: "1rem",
  color: "#1a1d5e", background: "white",
  fontFamily: "'Source Sans 3', sans-serif",
  outline: "none", boxSizing: "border-box",
};

interface InlineEmailVerificationProps {
  formLabel: string;
  otpUrl: string;
  onVerified: (email: string, token: string, googleName?: string) => void;
  onChangeEmail: () => void;
}

function InlineEmailVerification({ formLabel, otpUrl, onVerified, onChangeEmail }: InlineEmailVerificationProps) {
  const [email, setEmail]     = useState("");
  const [code, setCode]       = useState("");
  const [cfToken, setCfToken] = useState("");
  const tsRef = useRef<TurnstileInstance>(null);
  const { status, error, token, cooldown, sendCode, verifyCode } = useEmailVerification(otpUrl, CONTACT_SCOPE);

  // "Continue with Google": Google proves the email; the server answers with the same token a code gives.
  const [gBusy, setGBusy]   = useState(false);
  const [gError, setGError] = useState<string | null>(null);
  const [gEmail, setGEmail] = useState<string | null>(null);   // set once Google has verified the email
  const handleGoogle = async (credential: string) => {
    setGBusy(true); setGError(null);
    const r = await verifyEmailWithGoogle(credential, "contact");
    setGBusy(false);
    if (!r.success || !r.token || !r.email) { setGError(r.error || "Google sign-in failed. Please try again."); return; }
    setGEmail(r.email);
    onVerified(r.email, r.token, [r.firstName, r.lastName].filter(Boolean).join(" "));
  };

  const trimmed       = email.trim();
  const basicValid    = !!trimmed && trimmed.length <= LIMITS.email && isEmail(trimmed);
  const disposable    = basicValid && isDisposableEmail(trimmed);
  const emailValid    = basicValid && !disposable;
  const editingEmail  = status === "idle" || status === "sending" || status === "error";
  const showCodeEntry = status === "sent" || status === "verifying";

  const canSend = emailValid && !!cfToken && status !== "sending";

  useEffect(() => {
    if (status === "verified" && token) {
      onVerified(trimmed, token);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status, token]);

  const handleSend = () => {
    if (!canSend) return;
    sendCode(trimmed, formLabel, cfToken);
    setCfToken("");
    tsRef.current?.reset();
  };

  const handleVerify = () => {
    if (code.length === 6 && status !== "verifying") verifyCode(trimmed, code.trim());
  };

  if (status === "verified" || gEmail) {
    return (
      <div style={{
        display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10,
        padding: "10px 14px", borderRadius: 8,
        border: "1.5px solid rgba(63,174,90,0.35)", background: "rgba(63,174,90,0.06)",
        boxSizing: "border-box", minHeight: 44,
      }}>
        <span style={{ minWidth: 0, overflow: "hidden", fontFamily: "'Source Sans 3', sans-serif" }}>
          {gEmail && <span style={{ display: "block", color: "#9a9ab0", fontSize: "0.72rem", fontWeight: 700 }}>Sending as (verified by Google)</span>}
          <span style={{ display: "block", color: "#2f8a48", fontWeight: 700, fontSize: "0.92rem", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>✓ {gEmail ?? trimmed}</span>
        </span>
        <button
          type="button"
          onClick={onChangeEmail}
          style={{ background: "transparent", border: "none", color: "#c0151a", fontWeight: 700, fontSize: "0.82rem", cursor: "pointer", flexShrink: 0, fontFamily: "'Source Sans 3', sans-serif", padding: "8px 4px" }}
        >
          {gEmail ? "Not you? Use a different email" : "Change"}
        </button>
      </div>
    );
  }

  return (
    <div>
      {GOOGLE_CLIENT_ID && editingEmail && (
        <div style={{ marginBottom: 12 }}>
          <GoogleSignInButton text="continue_with" disabled={gBusy} onCredential={c => void handleGoogle(c)} />
          {gBusy && <p style={{ color: "#9a9ab0", fontSize: "0.78rem", margin: "6px 0 0", textAlign: "center", fontFamily: "'Source Sans 3', sans-serif" }}>Checking your Google account…</p>}
          {gError && <p role="alert" style={{ color: "#c0151a", fontSize: "0.8rem", fontWeight: 600, margin: "6px 0 0", textAlign: "center", fontFamily: "'Source Sans 3', sans-serif" }}>{gError}</p>}
          <div style={{ display: "flex", alignItems: "center", gap: 10, color: "#9a9ab0", fontSize: "0.76rem", margin: "12px 0 0", fontFamily: "'Source Sans 3', sans-serif" }}>
            <span style={{ flex: 1, height: 1, background: "rgba(26,29,94,0.12)" }} />
            or verify with an email code
            <span style={{ flex: 1, height: 1, background: "rgba(26,29,94,0.12)" }} />
          </div>
        </div>
      )}
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <input
          type="email"
          inputMode="email"
          autoCapitalize="none"
          autoCorrect="off"
          autoComplete="email"
          maxLength={LIMITS.email}
          value={email}
          onChange={e => setEmail(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter" && editingEmail) { e.preventDefault(); handleSend(); } }}
          placeholder="juan@example.com"
          disabled={!editingEmail}
          style={{ ...verifyInputStyle, flex: "1 1 180px", minWidth: 0, opacity: editingEmail ? 1 : 0.7 }}
        />
        {editingEmail && (
          <button
            type="button"
            onClick={handleSend}
            disabled={!canSend}
            style={{
              flex: "1 1 auto", minHeight: 44,
              background: !canSend ? "#ccc" : "#c0151a",
              color: "white", border: "none", padding: "0 18px",
              borderRadius: 8, fontWeight: 700, fontSize: "0.85rem",
              cursor: !canSend ? "not-allowed" : "pointer",
              fontFamily: "'Source Sans 3', sans-serif", transition: "background 0.15s",
            }}
          >
            {status === "sending" ? "Sending…" : "Send Code"}
          </button>
        )}
      </div>

      {disposable && (
        <p style={{ color: "#c0151a", fontSize: "0.78rem", margin: "6px 0 0", fontFamily: "'Source Sans 3', sans-serif" }}>
          Temporary/disposable email addresses are not allowed. Please use a permanent email.
        </p>
      )}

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
          <p style={{ color: "#c0151a", fontSize: "0.78rem", margin: 0, fontFamily: "'Source Sans 3', sans-serif" }}>
            ⚠️ Security check is not configured. Please contact PESO Capiz.
          </p>
        )}
        {TURNSTILE_SITE_KEY && emailValid && !cfToken && editingEmail && (
          <p style={{ color: "#9a9ab0", fontSize: "0.76rem", margin: "6px 0 0", fontFamily: "'Source Sans 3', sans-serif" }}>
            Running security check…
          </p>
        )}
      </div>

      {showCodeEntry && (
        <div style={{ marginTop: 10 }}>
          <p style={{ color: "#5a5a7a", fontSize: "0.8rem", margin: "0 0 8px", wordBreak: "break-word", fontFamily: "'Source Sans 3', sans-serif" }}>
            Code sent to <strong style={{ color: "#1a1d5e" }}>{trimmed}</strong>. Check your inbox (and spam folder).
          </p>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              value={code}
              inputMode="numeric"
              autoComplete="one-time-code"
              onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); handleVerify(); } }}
              placeholder="6-digit code"
              autoFocus
              style={{ ...verifyInputStyle, flex: "1 1 140px", minWidth: 0, letterSpacing: 4, fontWeight: 700, textAlign: "center" }}
            />
            <button
              type="button"
              onClick={handleVerify}
              disabled={code.length !== 6 || status === "verifying"}
              style={{
                flex: "1 1 auto", minHeight: 44,
                background: code.length !== 6 ? "#ccc" : "#1a1d5e",
                color: "white", border: "none", padding: "0 18px",
                borderRadius: 8, fontWeight: 700, fontSize: "0.85rem",
                cursor: code.length !== 6 ? "not-allowed" : "pointer",
                fontFamily: "'Source Sans 3', sans-serif", transition: "background 0.15s",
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
              background: "transparent", border: "none",
              color: cooldown > 0 || !cfToken ? "#9a9ab0" : "#c0151a",
              fontSize: "0.82rem", fontWeight: 700,
              cursor: cooldown > 0 || !cfToken ? "default" : "pointer",
              fontFamily: "'Source Sans 3', sans-serif", padding: "10px 0 4px",
            }}
          >
            {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
          </button>
        </div>
      )}

      {error && (
        <p style={{ color: "#c0151a", fontSize: "0.78rem", marginTop: 8, marginBottom: 0, lineHeight: 1.5, fontFamily: "'Source Sans 3', sans-serif" }}>
          ⚠️ {error}
        </p>
      )}
    </div>
  );
}

// ── Data ──────────────────────────────────────────────────────────────────────

const INFO_CARDS = [
  {
    icon: "📍",
    label: "Office Address",
    lines: [
      "Room 208, 2nd Floor",
      "Provincial Capitol, Taft St.",
      "Brgy. III, Roxas City",
      "Capiz, Philippines 5800",
    ],
    href: "https://maps.google.com/?q=Provincial+Capitol+Roxas+City+Capiz+Philippines",
    cta: "Get Directions ↗",
  },
  {
    icon: "📞",
    label: "Phone",
    lines: ["(036) 620 3550"],
    href: "tel:+6336620 3550",
    cta: "Call Now ↗",
  },
  {
    icon: "💬",
    label: "Text / SMS Hotline",
    lines: ["0917 122 8172", "For quick inquiries"],
    href: "sms:+639170000000",
    cta: "Send a Text ↗",
  },
  {
    icon: "🕐",
    label: "Office Hours",
    lines: ["Monday – Friday", "8:00 AM – 5:00 PM", "(Closed on Holidays)"],
    href: null,
    cta: null,
  },
  {
    icon: "👍",
    label: "Facebook Page",
    lines: ["PESO – CAPIZ Public", "Employment Service Office", "48K Followers"],
    href: "https://www.facebook.com/PESOCapiz",
    cta: "Visit Page ↗",
  },
  {
    icon: "⭐",
    label: "Reviews",
    lines: ["90% Recommend", "Based on 40 Reviews", "Open Now"],
    href: "https://www.facebook.com/PESOCapiz/reviews",
    cta: "Leave a Review ↗",
  },
];

// ── Hero Banner ───────────────────────────────────────────────────────────────

function ContactHero() {
  const isMobile = useIsMobile();

  return (
    <section style={{
      marginTop: 58,
      background: "linear-gradient(135deg, #c0151a 0%, #8b0d11 50%, #1a1d5e 100%)",
      padding: isMobile ? "48px 20px 56px" : "72px 24px 80px",
      position: "relative", overflow: "hidden",
      textAlign: "center",
    }}>
      {/* dot grid texture */}
      <div style={{
        position: "absolute", inset: 0,
        backgroundImage: "radial-gradient(rgba(255,255,255,0.06) 1px, transparent 1px)",
        backgroundSize: "24px 24px", pointerEvents: "none",
      }} />
      {/* diagonal accent */}
      <div style={{
        position: "absolute", bottom: -1, left: 0, right: 0,
        height: 60,
        background: "white",
        clipPath: "polygon(0 100%, 100% 0, 100% 100%)",
      }} />
      <div style={{ position: "relative", zIndex: 1 }}>
        <span style={{
          display: "inline-block", background: "rgba(245,200,66,0.18)",
          border: "1px solid rgba(245,200,66,0.4)",
          color: "#f5c842", fontSize: "0.72rem", fontWeight: 700,
          letterSpacing: 4, textTransform: "uppercase",
          padding: "6px 18px", borderRadius: 20, marginBottom: 20,
          fontFamily: "'Source Sans 3', sans-serif",
        }}>
          Get In Touch
        </span>
        <h1 style={{
          fontFamily: "'Playfair Display', serif",
          fontSize: "clamp(2.1rem, 8vw, 4rem)",
          color: "white", lineHeight: 1.1, marginBottom: 18,
          textShadow: "0 2px 20px rgba(0,0,0,0.3)",
        }}>
          Contact Us
        </h1>
        <p style={{
          color: "rgba(255,255,255,0.8)",
          fontSize: "1.05rem", fontWeight: 300,
          maxWidth: 520, margin: "0 auto",
          fontFamily: "'Source Sans 3', sans-serif",
          lineHeight: 1.7,
        }}>
          We're here to help. Reach out to us through any of the channels below or visit our office during business hours.
        </p>
      </div>
    </section>
  );
}

// ── Info Cards ────────────────────────────────────────────────────────────────

function InfoCards() {
  const isMobile = useIsMobile();

  return (
    <section style={{ background: "white", padding: isMobile ? "48px 16px 40px" : "72px 24px 60px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : "repeat(auto-fit, minmax(260px, 1fr))",
          gap: isMobile ? 16 : 24,
        }}>
          {INFO_CARDS.map((card) => (
            <InfoCard key={card.label} {...card} />
          ))}
        </div>
      </div>
    </section>
  );
}

function InfoCard({ icon, label, lines, href, cta }: typeof INFO_CARDS[0]) {
  const [hovered, setHovered] = useState(false);
  return (
    <div
      onMouseEnter={() => setHovered(true)}
      onMouseLeave={() => setHovered(false)}
      style={{
        background: hovered ? "#fdf8f0" : "white",
        border: `1.5px solid ${hovered ? "rgba(192,21,26,0.25)" : "rgba(26,29,94,0.08)"}`,
        borderRadius: 14,
        padding: "28px 24px",
        transition: "all 0.25s ease",
        transform: hovered ? "translateY(-4px)" : "none",
        boxShadow: hovered ? "0 12px 32px rgba(192,21,26,0.08)" : "0 2px 8px rgba(0,0,0,0.04)",
        position: "relative", overflow: "hidden",
        fontFamily: "'Source Sans 3', sans-serif",
      }}
    >
      <div style={{
        position: "absolute", bottom: 0, left: 0, right: 0, height: 3,
        background: "linear-gradient(90deg, #c0151a, #e8a800)",
        transform: hovered ? "scaleX(1)" : "scaleX(0)",
        transformOrigin: "left", transition: "transform 0.3s ease",
      }} />
      <div style={{ fontSize: "2rem", marginBottom: 14 }}>{icon}</div>
      <p style={{
        fontSize: "0.7rem", fontWeight: 700, letterSpacing: 3,
        textTransform: "uppercase", color: "#c0151a", marginBottom: 10,
      }}>
        {label}
      </p>
      {lines.map((line, i) => (
        <p key={i} style={{
          color: "#1a1d5e", fontSize: "0.95rem", fontWeight: i === 0 ? 600 : 400,
          lineHeight: 1.5, margin: "2px 0",
        }}>
          {line}
        </p>
      ))}
      {href && cta && (
        <a
          href={href}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: "inline-block", marginTop: 14,
            color: "#c0151a", fontSize: "0.82rem", fontWeight: 700,
            textDecoration: "none", letterSpacing: 0.3,
          }}
        >
          {cta}
        </a>
      )}
    </div>
  );
}

// ── Map + Form ────────────────────────────────────────────────────────────────

function MapAndForm() {
  const isMobile = useIsMobile();
  const [form, setForm] = useState<FormState>({ name: "", email: "", subject: "", message: "" });
  const [honeypot, setHoneypot] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [attempted, setAttempted] = useState(false);
  const [cooldown, setCooldown] = useState<number>(() => cooldownRemaining());

  // Email verification state — intentionally NOT persisted.
  const [emailVerified, setEmailVerified]         = useState(false);
  const [verificationToken, setVerificationToken] = useState<string | null>(null);
  const [emailWidgetKey, setEmailWidgetKey]       = useState(0);

  // Count the cooldown down once a second while it is running.
  useEffect(() => {
    if (cooldown <= 0) return;
    const id = setInterval(() => setCooldown(cooldownRemaining()), 1000);
    return () => clearInterval(id);
  }, [cooldown]);

  const issues = attempted ? getContactIssues(form, emailVerified) : [];
  const submitDisabled = submitting || !emailVerified || !verificationToken || cooldown > 0;

  const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
    setForm(prev => ({ ...prev, [e.target.name]: e.target.value }));
    setSubmitError(null);
  };

  const handleEmailVerified = (email: string, token: string, googleName?: string) => {
    setForm(prev => ({ ...prev, email, name: prev.name || (googleName ?? "") }));
    setVerificationToken(token);
    setEmailVerified(true);
    setSubmitError(null);
  };

  const handleChangeEmail = () => {
    setEmailVerified(false);
    setVerificationToken(null);
    // "Not you? / Change": nothing the previous person typed stays on a shared computer.
    setForm({ name: "", email: "", subject: "", message: "" });
    setEmailWidgetKey(k => k + 1);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting || cooldown > 0) return;

    setAttempted(true);
    if (getContactIssues(form, emailVerified).length > 0 || !verificationToken) return;

    setSubmitting(true);
    setSubmitError(null);

    const result = await submitContactForm(form, verificationToken, honeypot);
    setSubmitting(false);

    if (result.success) {
      markSent();
      setCooldown(cooldownRemaining());
      setSubmitted(true);
      setAttempted(false);
    } else {
      setSubmitError(result.error || "Something went wrong. Please try again.");
    }
  };

  const resetForNewMessage = () => {
    setSubmitted(false);
    setForm({ name: "", email: "", subject: "", message: "" });
    setEmailVerified(false);
    setVerificationToken(null);
    setEmailWidgetKey(k => k + 1);
  };

  const inputStyle: React.CSSProperties = {
    width: "100%", padding: isMobile ? "11px 14px" : "12px 16px",
    border: "1.5px solid rgba(26,29,94,0.15)",
    borderRadius: 8, fontSize: isMobile ? "1rem" : "0.93rem", // 16px avoids iOS zoom-on-focus
    color: "#1a1d5e", background: "white",
    fontFamily: "'Source Sans 3', sans-serif",
    outline: "none", transition: "border-color 0.2s",
    boxSizing: "border-box",
  };

  const labelStyle: React.CSSProperties = {
    display: "block", fontSize: "0.78rem", fontWeight: 700, color: "#1a1d5e",
    marginBottom: 6, fontFamily: "'Source Sans 3', sans-serif", letterSpacing: 0.5,
  };

  const buttonLabel = submitting
    ? "Sending..."
    : cooldown > 0
      ? `Please wait ${cooldown}s`
      : !emailVerified
        ? "Verify your email to send"
        : "Send Message →";

  return (
    <section style={{ background: "#f4f4f6", padding: isMobile ? "0 16px 56px" : "0 24px 80px" }}>
      <div style={{ maxWidth: 1100, margin: "0 auto" }}>
        <div style={{
          display: "grid",
          gridTemplateColumns: isMobile ? "1fr" : "1fr 1fr",
          gap: isMobile ? 20 : 32,
        }}>

          {/* MAP */}
          <div>
            <div style={{
              background: "white", borderRadius: 16,
              overflow: "hidden",
              boxShadow: "0 4px 24px rgba(26,29,94,0.08)",
              border: "1.5px solid rgba(26,29,94,0.08)",
            }}>
              <div style={{
                background: "#1a1d5e", padding: isMobile ? "14px 18px" : "16px 24px",
                display: "flex", alignItems: "center", gap: 12,
              }}>
                <span style={{ fontSize: "1.2rem" }}>🗺️</span>
                <div>
                  <p style={{
                    color: "#f5c842", fontWeight: 700, fontSize: "0.72rem",
                    letterSpacing: 3, textTransform: "uppercase",
                    fontFamily: "'Source Sans 3', sans-serif", margin: 0,
                  }}>Our Location</p>
                  <p style={{
                    color: "rgba(255,255,255,0.7)", fontSize: "0.85rem",
                    fontFamily: "'Source Sans 3', sans-serif", margin: 0,
                  }}>
                    Provincial Capitol, Roxas City, Capiz
                  </p>
                </div>
              </div>
              {/* Google Maps embed — Provincial Capitol Roxas City */}
              <iframe
                src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3918.4!2d122.7513!3d11.5858!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x33a5f1c4f6b4a7b5%3A0x0!2sProvincial+Capitol%2C+Taft+St%2C+Roxas+City%2C+5800+Capiz!5e0!3m2!1sen!2sph!4v1700000000000!5m2!1sen!2sph"
                width="100%"
                height={isMobile ? 220 : 320}
                style={{ border: "none", display: "block" }}
                allowFullScreen
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                title="PESO Capiz Location"
              />
              <div style={{ padding: isMobile ? "16px 18px" : "20px 24px" }}>
                <p style={{
                  fontFamily: "'Source Sans 3', sans-serif",
                  color: "#5a5a7a", fontSize: "0.88rem", lineHeight: 1.6, margin: "0 0 14px",
                }}>
                  📍 Room 208, 2nd Floor, Provincial Capitol Building,<br />
                  Taft St., Brgy. III, Roxas City, Capiz 5800
                </p>
                <a
                  href="https://maps.google.com/?q=Provincial+Capitol+Taft+St+Roxas+City+Capiz+Philippines"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 8,
                    background: "#1a1d5e", color: "white",
                    padding: "10px 20px", borderRadius: 7,
                    textDecoration: "none", fontSize: "0.85rem", fontWeight: 700,
                    fontFamily: "'Source Sans 3', sans-serif",
                    boxShadow: "0 2px 10px rgba(26,29,94,0.2)",
                  }}
                >
                  📍 Open in Google Maps
                </a>
              </div>
            </div>

            {/* Social links */}
            <div style={{
              marginTop: isMobile ? 16 : 24, background: "white", borderRadius: 14,
              padding: isMobile ? "18px" : "24px", border: "1.5px solid rgba(26,29,94,0.08)",
              boxShadow: "0 4px 24px rgba(26,29,94,0.06)",
            }}>
              <p style={{
                fontFamily: "'Source Sans 3', sans-serif",
                fontSize: "0.72rem", fontWeight: 700, letterSpacing: 3,
                textTransform: "uppercase", color: "#c0151a", marginBottom: 16,
              }}>
                Follow Us
              </p>
              <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
                <a
                  href="https://www.facebook.com/PESOCapiz"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 8,
                    background: "#1877f2", color: "white",
                    padding: "10px 18px", borderRadius: 8,
                    textDecoration: "none", fontSize: "0.85rem", fontWeight: 700,
                    fontFamily: "'Source Sans 3', sans-serif",
                  }}
                >
                  <span style={{
                    width: 20, height: 20, borderRadius: "50%",
                    background: "rgba(255,255,255,0.2)",
                    display: "inline-flex", alignItems: "center", justifyContent: "center",
                    fontWeight: 900, fontSize: "0.75rem",
                  }}>f</span>
                  Facebook Page
                </a>
                <a
                  href="https://www.facebook.com/PESOCapiz"
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{
                    display: "inline-flex", alignItems: "center", gap: 8,
                    background: "#f4f4f6", color: "#1a1d5e",
                    border: "1.5px solid rgba(26,29,94,0.12)",
                    padding: "10px 18px", borderRadius: 8,
                    textDecoration: "none", fontSize: "0.85rem", fontWeight: 700,
                    fontFamily: "'Source Sans 3', sans-serif",
                  }}
                >
                  💬 Message Us
                </a>
              </div>
              <p style={{
                fontFamily: "'Source Sans 3', sans-serif",
                color: "#5a5a7a", fontSize: "0.82rem", marginTop: 12,
              }}>
                48K followers · 90% recommend (40 reviews)
              </p>
            </div>
          </div>

          {/* CONTACT FORM */}
          <div style={{
            background: "white", borderRadius: 16,
            boxShadow: "0 4px 24px rgba(26,29,94,0.08)",
            border: "1.5px solid rgba(26,29,94,0.08)",
            overflow: "hidden",
          }}>
            <div style={{
              background: "#c0151a", padding: isMobile ? "18px 20px" : "20px 28px",
              display: "flex", alignItems: "center", gap: 12,
            }}>
              <span style={{ fontSize: "1.3rem" }}>✉️</span>
              <div>
                <p style={{
                  color: "#f5c842", fontWeight: 700, fontSize: "0.72rem",
                  letterSpacing: 3, textTransform: "uppercase",
                  fontFamily: "'Source Sans 3', sans-serif", margin: 0,
                }}>Send a Message</p>
                <p style={{
                  color: "rgba(255,255,255,0.75)", fontSize: "0.85rem",
                  fontFamily: "'Source Sans 3', sans-serif", margin: 0,
                }}>We'll respond within 1–2 business days</p>
              </div>
            </div>

            <div style={{ padding: isMobile ? "22px 18px" : "32px 28px" }}>
              {submitted ? (
                <div style={{ textAlign: "center", padding: isMobile ? "32px 0" : "48px 0" }}>
                  <div style={{ fontSize: "3rem", marginBottom: 16 }}>✅</div>
                  <h3 style={{
                    fontFamily: "'Playfair Display', serif",
                    color: "#1a1d5e", fontSize: "1.5rem", marginBottom: 10,
                  }}>Message Sent!</h3>
                  <p style={{
                    color: "#5a5a7a", fontSize: "0.95rem",
                    fontFamily: "'Source Sans 3', sans-serif", lineHeight: 1.6,
                  }}>
                    Thank you for reaching out. Our team will get back to you within 1–2 business days.
                    A confirmation has also been sent to your email.
                  </p>
                  <button
                    onClick={resetForNewMessage}
                    style={{
                      marginTop: 24, background: "#c0151a", color: "white",
                      border: "none", borderRadius: 8, padding: "10px 24px",
                      fontSize: "0.9rem", fontWeight: 700, cursor: "pointer",
                      fontFamily: "'Source Sans 3', sans-serif",
                    }}
                  >
                    Send Another
                  </button>
                </div>
              ) : (
                <form onSubmit={handleSubmit} noValidate style={{ display: "flex", flexDirection: "column", gap: isMobile ? 14 : 18 }}>
                  {submitError && (
                    <div style={{
                      background: "rgba(192,21,26,0.08)",
                      border: "1.5px solid rgba(192,21,26,0.25)",
                      borderRadius: 8, padding: "12px 16px",
                      color: "#c0151a", fontSize: "0.85rem", fontWeight: 600,
                      fontFamily: "'Source Sans 3', sans-serif",
                    }}>
                      {submitError}
                    </div>
                  )}

                  {/* Honeypot: hidden from people and screen readers, bots fill it in. */}
                  <div aria-hidden="true" style={{ position: "absolute", left: "-10000px", width: 1, height: 1, overflow: "hidden" }}>
                    <label>
                      Website
                      <input
                        type="text"
                        name="website"
                        tabIndex={-1}
                        autoComplete="off"
                        value={honeypot}
                        onChange={e => setHoneypot(e.target.value)}
                      />
                    </label>
                  </div>

                  <div>
                    <label style={labelStyle}>Full Name *</label>
                    <input
                      type="text"
                      name="name"
                      value={form.name}
                      onChange={handleChange}
                      maxLength={LIMITS.name}
                      autoComplete="name"
                      placeholder="Juan dela Cruz"
                      style={inputStyle}
                      onFocus={e => (e.target.style.borderColor = "#c0151a")}
                      onBlur={e => (e.target.style.borderColor = "rgba(26,29,94,0.15)")}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Email Address *</label>
                    <InlineEmailVerification
                      key={emailWidgetKey}
                      formLabel="Contact Form"
                      otpUrl={CONTACT_OTP_URL}
                      onVerified={handleEmailVerified}
                      onChangeEmail={handleChangeEmail}
                    />
                  </div>

                  <div>
                    <label style={labelStyle}>Subject *</label>
                    <select
                      name="subject"
                      value={form.subject}
                      onChange={handleChange}
                      style={{ ...inputStyle, appearance: "none" }}
                      onFocus={e => (e.target.style.borderColor = "#c0151a")}
                      onBlur={e => (e.target.style.borderColor = "rgba(26,29,94,0.15)")}
                    >
                      <option value="">Select a subject...</option>
                      {SUBJECT_OPTIONS.map(s => <option key={s} value={s}>{s}</option>)}
                    </select>
                  </div>

                  <div>
                    <label style={{ ...labelStyle, display: "flex", justifyContent: "space-between" }}>
                      <span>Message *</span>
                      <span style={{ color: form.message.length > LIMITS.message ? "#c0151a" : "#9a9ab0", fontWeight: 600 }}>
                        {form.message.length}/{LIMITS.message}
                      </span>
                    </label>
                    <textarea
                      name="message"
                      value={form.message}
                      onChange={handleChange}
                      maxLength={LIMITS.message}
                      rows={isMobile ? 5 : 6}
                      placeholder="How can we help you? Please describe your concern in detail..."
                      style={{ ...inputStyle, resize: "vertical", lineHeight: 1.6 }}
                      onFocus={e => (e.target.style.borderColor = "#c0151a")}
                      onBlur={e => (e.target.style.borderColor = "rgba(26,29,94,0.15)")}
                    />
                  </div>

                  {issues.length > 0 && (
                    <div style={{
                      background: "rgba(192,21,26,0.05)",
                      border: "1.5px solid rgba(192,21,26,0.2)",
                      borderRadius: 8, padding: "12px 16px",
                      fontFamily: "'Source Sans 3', sans-serif",
                    }}>
                      <p style={{ color: "#c0151a", fontWeight: 700, fontSize: "0.82rem", margin: "0 0 6px" }}>
                        Please fix the following:
                      </p>
                      <ul style={{ margin: 0, paddingLeft: 18, display: "flex", flexDirection: "column", gap: 3 }}>
                        {issues.map((issue, i) => (
                          <li key={i} style={{ color: "#5a5a7a", fontSize: "0.82rem", lineHeight: 1.5 }}>{issue}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitDisabled}
                    style={{
                      background: submitDisabled ? "#aaa" : "#c0151a",
                      color: "white", border: "none",
                      borderRadius: 8, padding: isMobile ? "13px 24px" : "14px 28px",
                      fontSize: "0.95rem", fontWeight: 700,
                      cursor: submitDisabled ? "not-allowed" : "pointer",
                      fontFamily: "'Source Sans 3', sans-serif",
                      letterSpacing: 0.3,
                      transition: "background 0.2s",
                      display: "flex", alignItems: "center", justifyContent: "center", gap: 8,
                      width: "100%",
                    }}
                  >
                    {buttonLabel}
                  </button>

                  <p style={{
                    color: "#5a5a7a", fontSize: "0.78rem",
                    fontFamily: "'Source Sans 3', sans-serif",
                    textAlign: "center", margin: 0,
                  }}>
                    Or email us directly at{" "}
                    <a href="mailto:pesocapiz@gmail.com" style={{ color: "#c0151a", fontWeight: 700 }}>
                      pesocapiz@gmail.com
                    </a>
                  </p>
                </form>
              )}
            </div>
          </div>

        </div>
      </div>
    </section>
  );
}

// ── Root ──────────────────────────────────────────────────────────────────────

export default function ContactPage() {
  return (
    <>
      <style>{`
        * { box-sizing: border-box; margin: 0; padding: 0; }
        body { font-family: 'Source Sans 3', sans-serif; background: #f4f4f6; }
        ::-webkit-scrollbar { width: 6px; }
        ::-webkit-scrollbar-track { background: #f1f1f1; }
        ::-webkit-scrollbar-thumb { background: #c0151a; border-radius: 3px; }
      `}</style>

      <PesoNavbar />
      <ContactHero />
      <InfoCards />
      <MapAndForm />
      <Footer />
    </>
  );
}