import { useState, useEffect, useRef } from "react";
import isEmail from "validator/lib/isEmail";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import PesoNavbar from "../pesolanding/PesoNavbar";
import Footer from "../pages/Footer";
import { EDUCATION_LEVELS, isValidGDriveLink, todayManila, formatExpiry } from "../pesolanding/Jobs";
import {
  APPLICATION_STATUSES,
  DOC_MAX_FILES,
  validateDocLink,
  type AccountStatus,
  type ApplicationStatus,
  type ActionResult,
  type EmployerApplicant,
  type EmployerCompany,
  type EmployerDashboardData,
  type EmployerEvent,
  type EmployerJob,
  type EventCompany,
  type EventKind,
  type EventPosition,
  type JoinableEvent,
  type NewCompanyValues,
  type PositionValues,
  type RegisterForm,
  type GoogleProfileForm,
  type GoogleSignup,
  type UploadedDocument,
} from "./Employer";
import EventRegistrantsModal from "./EventRegistrantsModal";
import GoogleSignInButton, { GOOGLE_CLIENT_ID } from "./GoogleSignInButton";

// ── Props ────────────────────────────────────────────────────────────────────

export interface EmployerDesignProps {
  signedInEmail: string | null;
  accountPending: boolean;          // signed in with the limited token: awaiting PESO approval (or rejected), no dashboard yet
  pendingNotice: string | null;     // message shown on the "awaiting approval" page (for example right after registering)
  dashboard: EmployerDashboardData | null;
  loading: boolean;
  loadError: string | null;
  notice: string | null;
  onLogin: (email: string, password: string, turnstileToken: string) => Promise<ActionResult>;
  onVerifyLogin: (email: string, code: string) => Promise<ActionResult>;
  onRegisterSendCode: (form: RegisterForm, turnstileToken: string) => Promise<ActionResult>;
  onRegister: (form: RegisterForm, code: string, links: string[]) => Promise<ActionResult>;
  onGoogleSignIn: (credential: string) => Promise<ActionResult>;
  onGoogleRegister: (signup: GoogleSignup, form: GoogleProfileForm, links: string[]) => Promise<ActionResult>;
  onForgotSendCode: (email: string, turnstileToken: string) => Promise<ActionResult>;
  onResetPassword: (email: string, code: string, newPassword: string) => Promise<ActionResult>;
  onSendChangeCode: () => Promise<ActionResult>;
  onChangePassword: (code: string, newPassword: string) => Promise<ActionResult>;
  onAddDocumentLink: (link: string) => Promise<ActionResult>;
  onLoadDocuments: () => Promise<ActionResult>;
  onRefresh: () => void;
  onSignOut: () => void;
  onSetStatus: (jobId: string, applicantEmail: string, status: ApplicationStatus, note: string) => Promise<ActionResult>;
  onAddPosition: (company: string, values: PositionValues) => Promise<ActionResult>;
  onCreateCompany: (values: NewCompanyValues) => Promise<ActionResult>;
  onUpdateJob: (jobId: string, values: PositionValues) => Promise<ActionResult>;
  onSetJobActive: (jobId: string, active: boolean) => Promise<ActionResult>;
  onAddEventPosition: (kind: EventKind, eventId: string, company: string, values: PositionValues) => Promise<ActionResult>;
  onUpdateEventPosition: (kind: EventKind, eventId: string, company: string, originalPosition: string, values: PositionValues) => Promise<ActionResult>;
  onRemoveEventPosition: (kind: EventKind, eventId: string, company: string, position: string) => Promise<ActionResult>;
  onJoinEvent: (kind: EventKind, eventId: string, company: string, values: PositionValues) => Promise<ActionResult>;
  onLoadEventRegistrants: (kind: EventKind, eventId: string) => Promise<ActionResult>;   // read-only list of who registered
  onNavigateHome: () => void;
}

// ── Tokens (same palette and fonts as the job form) ──────────────────────────

const C = {
  red: "#c0151a",
  redHover: "#a01015",
  navy: "#1a1d5e",
  gold: "#f5c842",
  green: "#3fae5a",
  greenText: "#2f8a48",
  amberText: "#b8860b",
  body: "#5a5a7a",
  muted: "#9a9ab0",
  line: "rgba(26,29,94,0.12)",
};

const FONT = "'Source Sans 3', sans-serif";

const inputStyle: React.CSSProperties = {
  width: "100%",
  padding: "10px 14px",
  borderRadius: 8,
  border: "1.5px solid rgba(26,29,94,0.15)",
  fontSize: "0.92rem",
  fontFamily: FONT,
  color: C.navy,
  outline: "none",
  background: "white",
  boxSizing: "border-box",
};

const card: React.CSSProperties = {
  background: "white",
  borderRadius: 14,
  boxShadow: "0 8px 32px rgba(26,29,94,0.08)",
  padding: "28px 32px",
};

const btn = (kind: "primary" | "navy" | "ghost" | "danger" | "green", disabled = false): React.CSSProperties => ({
  background: disabled ? "#ccc" : kind === "primary" ? C.red : kind === "navy" ? C.navy : kind === "green" ? C.green : kind === "danger" ? "white" : "transparent",
  color: kind === "ghost" ? C.navy : kind === "danger" ? C.red : "white",
  border: kind === "ghost" ? "1.5px solid rgba(26,29,94,0.18)" : kind === "danger" ? "1.5px solid rgba(192,21,26,0.35)" : "none",
  padding: "0 16px",
  minHeight: 40,
  borderRadius: 8,
  fontWeight: 700,
  fontSize: "0.84rem",
  fontFamily: FONT,
  cursor: disabled ? "not-allowed" : "pointer",
});

const STATUS_STYLE: Record<ApplicationStatus, { color: string; bg: string }> = {
  New: { color: C.navy, bg: "rgba(26,29,94,0.08)" },
  Interview: { color: C.amberText, bg: "rgba(245,200,66,0.22)" },
  Hired: { color: C.greenText, bg: "rgba(63,174,90,0.14)" },
  "Not selected": { color: C.red, bg: "rgba(192,21,26,0.08)" },
};

const STATE_STYLE = {
  open: { text: "Open", color: C.greenText, bg: "rgba(63,174,90,0.14)" },
  inactive: { text: "Inactive", color: C.amberText, bg: "rgba(245,200,66,0.22)" },
  expired: { text: "Expired", color: C.red, bg: "rgba(192,21,26,0.08)" },
} as const;

const EVENT_STATE_STYLE = {
  open: { text: "Open", color: C.greenText, bg: "rgba(63,174,90,0.14)" },
  inactive: { text: "Inactive", color: C.amberText, bg: "rgba(245,200,66,0.22)" },
  past: { text: "Past", color: C.muted, bg: "rgba(154,154,176,0.18)" },
} as const;

// One colour and name per module, so every card says which module it belongs to.
const MODULE_STYLE = {
  jobs: { label: "Job Matching", full: "Job Matching and Placement", color: C.navy, bg: "rgba(26,29,94,0.08)" },
  fair: { label: "Job Fair", full: "Job Fair", color: C.red, bg: "rgba(192,21,26,0.08)" },
  lra: { label: "LRA", full: "Local Recruitment Activity", color: C.greenText, bg: "rgba(63,174,90,0.14)" },
  sra: { label: "SRA", full: "Special Recruitment Activity", color: C.amberText, bg: "rgba(245,200,66,0.22)" },
} as const;

type ModuleKey = keyof typeof MODULE_STYLE;

function ModulePill({ kind }: { kind: ModuleKey }) {
  const m = MODULE_STYLE[kind];
  return (
    <span style={{ display: "inline-flex", alignItems: "center", gap: 6, padding: "3px 10px", borderRadius: 99, fontSize: "0.72rem", fontWeight: 800, color: m.color, background: m.bg, whiteSpace: "nowrap" }}>
      <span aria-hidden style={{ width: 8, height: 8, borderRadius: 99, background: m.color }} />
      {m.label}
    </span>
  );
}

// One plain sentence per module so the employer knows what the tab is for.
const MODULE_HINT: Record<ModuleKey, string> = {
  jobs: "Your job openings and the people who applied. Change an applicant's status and they are notified by email.",
  fair: "Job fairs you are part of, and upcoming ones you can still join.",
  lra: "Local recruitment activities you are part of, and upcoming ones you can still join.",
  sra: "Special recruitment activities you are part of, and upcoming ones you can still join.",
};

function ModuleHeading({ module }: { module: ModuleKey }) {
  const m = MODULE_STYLE[module];
  return (
    <div
      id={`module-${module}`}
      style={{ scrollMarginTop: 70, background: m.bg, borderLeft: `6px solid ${m.color}`, borderRadius: 12, padding: "16px 20px" }}
    >
      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.3rem, 3.5vw, 1.7rem)", color: C.navy, margin: 0 }}>{m.full}</h2>
      <p style={{ color: C.body, fontSize: "0.88rem", margin: "4px 0 0", lineHeight: 1.5 }}>{MODULE_HINT[module]}</p>
    </div>
  );
}

const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
const TURNSTILE_OPTIONS = { theme: "light", size: "flexible" } as const;

const RESPONSIVE_CSS = `
  * { box-sizing: border-box; }
  body { font-family: ${FONT}; background: #fdf8f0; }
  @keyframes spin { to { transform: rotate(360deg); } }
  @media (max-width: 600px) {
    .emp-card { padding: 20px 16px !important; }
    .emp-actions > button { flex: 1 1 100%; }
    .emp-root input, .emp-root select, .emp-root textarea { font-size: 16px !important; }
  }
`;

function Pill({ text, color, bg }: { text: string; color: string; bg: string }) {
  return (
    <span style={{ display: "inline-block", padding: "3px 10px", borderRadius: 99, fontSize: "0.72rem", fontWeight: 800, color, background: bg, whiteSpace: "nowrap" }}>
      {text}
    </span>
  );
}

function Label({ children, hint }: { children: React.ReactNode; hint?: string }) {
  return (
    <label style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "0 10px", marginBottom: 5, fontSize: "0.82rem", fontWeight: 700, color: C.navy }}>
      <span>{children}</span>
      {hint && <span style={{ color: C.muted, fontSize: "0.74rem", fontWeight: 400 }}>{hint}</span>}
    </label>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <div role="alert" style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "12px 16px" }}>
      <p style={{ color: C.red, fontWeight: 700, fontSize: "0.85rem", margin: 0 }}>{message}</p>
    </div>
  );
}

function formatDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || "");
  if (!m) return iso || "—";
  return new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])).toLocaleDateString("en-PH", { year: "numeric", month: "short", day: "numeric" });
}

// ── Root ─────────────────────────────────────────────────────────────────────

export default function EmployerDesign(props: EmployerDesignProps) {
  const signedIn = !!props.signedInEmail;

  return (
    <>
      <link
        href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Source+Sans+3:wght@300;400;600;700&display=swap"
        rel="stylesheet"
      />
      <style>{RESPONSIVE_CSS}</style>
      <PesoNavbar />

      <div className="emp-root" style={{ minHeight: "100vh", background: "#fdf8f0", padding: "58px 0 80px", fontFamily: FONT }}>
        <header style={{ background: C.navy, padding: "10px 24px" }}>
          <div style={{ maxWidth: 1180, margin: "0 auto", display: "flex", alignItems: "center", gap: 12, minHeight: 34, flexWrap: "wrap" }}>
            <span style={{ color: "white", fontSize: "0.9rem", fontWeight: 700, letterSpacing: 0.5 }}>Employer Dashboard</span>
            {signedIn && (
              <span style={{ marginLeft: "auto", color: "rgba(255,255,255,0.8)", fontSize: "0.8rem", wordBreak: "break-all" }}>
                {props.signedInEmail}
              </span>
            )}
          </div>
        </header>

        <div style={{ maxWidth: 1180, margin: "0 auto", padding: "32px 20px 0" }}>
          {signedIn && props.accountPending ? <PendingView {...props} />
            : signedIn ? <DashboardView {...props} />
            : <AuthCard {...props} />}
        </div>
      </div>
      <Footer />
    </>
  );
}

// ── Password rules (new passwords only; sign-in accepts whatever the account already has) ──

type AuthMode = "login" | "register" | "forgot" | "google";   // google = finish sign-up after Google sign-in

const PASSWORD_MIN = 10;
const PASSWORD_MAX = 72;

const PASSWORD_RULES: { label: string; test: (p: string) => boolean }[] = [
  { label: `At least ${PASSWORD_MIN} characters`, test: p => p.length >= PASSWORD_MIN },
  { label: "An uppercase letter (A to Z)", test: p => /[A-Z]/.test(p) },
  { label: "A lowercase letter (a to z)", test: p => /[a-z]/.test(p) },
  { label: "A number (0 to 9)", test: p => /[0-9]/.test(p) },
  { label: "A special character, like ! @ # $ %", test: p => /[^A-Za-z0-9\s]/.test(p) },
];

const emailName = (email: string) => email.trim().split("@")[0].toLowerCase();
/** True when the password contains the part of the email before the @ (only checked for names of 4+ characters). */
const containsEmailName = (p: string, email: string) => {
  const n = emailName(email);
  return n.length >= 4 && p.toLowerCase().includes(n);
};

const validPassword = (p: string, email = "") =>
  p.length <= PASSWORD_MAX && PASSWORD_RULES.every(r => r.test(p)) && !containsEmailName(p, email);

function passwordStrength(p: string, email: string): { label: string; color: string; fraction: number } {
  if (!p) return { label: "", color: C.muted, fraction: 0 };
  const passed = PASSWORD_RULES.filter(r => r.test(p)).length;
  let score = passed + (p.length >= 14 ? 1 : 0);
  if (containsEmailName(p, email)) score = Math.min(score, 3);
  if (score <= 2) return { label: "Weak", color: C.red, fraction: 0.25 };
  if (score <= 4) return { label: "Fair", color: C.amberText, fraction: 0.5 };
  if (score === 5) return { label: "Good", color: C.greenText, fraction: 0.75 };
  return { label: "Strong", color: C.greenText, fraction: 1 };
}

function PasswordChecklist({ password, email = "" }: { password: string; email?: string }) {
  const s = passwordStrength(password, email);
  const showEmailRule = emailName(email).length >= 4;
  const rows = [
    ...PASSWORD_RULES.map(r => ({ label: r.label, ok: r.test(password) })),
    ...(showEmailRule ? [{ label: "Doesn't contain your email name", ok: !containsEmailName(password, email) }] : []),
  ];

  return (
    <div style={{ border: `1.5px solid ${C.line}`, borderRadius: 10, padding: "12px 14px", background: "rgba(26,29,94,0.02)" }}>
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        <div aria-hidden style={{ flex: 1, height: 6, borderRadius: 99, background: "rgba(26,29,94,0.1)", overflow: "hidden" }}>
          <div style={{ width: `${s.fraction * 100}%`, height: "100%", background: s.color, transition: "width 0.2s" }} />
        </div>
        <span style={{ minWidth: 52, textAlign: "right", fontSize: "0.76rem", fontWeight: 800, color: s.color }}>{s.label}</span>
      </div>
      <ul style={{ listStyle: "none", margin: "10px 0 0", padding: 0, display: "grid", gap: 4 }}>
        {rows.map(r => (
          <li key={r.label} style={{ display: "flex", alignItems: "center", gap: 8, fontSize: "0.8rem", color: r.ok ? C.greenText : C.body, fontWeight: r.ok ? 700 : 400 }}>
            <span aria-hidden style={{ width: 16, textAlign: "center", fontWeight: 900 }}>{r.ok ? "✓" : "○"}</span>
            <span>{r.label}</span>
            <span style={{ position: "absolute", width: 1, height: 1, overflow: "hidden", clip: "rect(0 0 0 0)" }}>{r.ok ? "(met)" : "(not met yet)"}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PasswordField({ label, value, onChange, newPw, autoComplete }: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  newPw: boolean;
  autoComplete?: string;
}) {
  const [show, setShow] = useState(false);
  return (
    <div>
      <Label>{label}</Label>
      <div style={{ position: "relative" }}>
        <input
          type={show ? "text" : "password"}
          value={value}
          maxLength={PASSWORD_MAX}
          onChange={e => onChange(e.target.value)}
          autoComplete={autoComplete ?? (newPw ? "new-password" : "current-password")}
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          style={{ ...inputStyle, paddingRight: 70 }}
        />
        <button
          type="button"
          onClick={() => setShow(v => !v)}
          aria-pressed={show}
          aria-label={show ? "Hide password" : "Show password"}
          style={{ position: "absolute", right: 6, top: "50%", transform: "translateY(-50%)", background: "none", border: "none", padding: "6px 8px", fontWeight: 700, fontSize: "0.76rem", fontFamily: FONT, color: C.navy, cursor: "pointer" }}
        >
          {show ? "Hide" : "Show"}
        </button>
      </div>
    </div>
  );
}

// ── Sign in / register / forgot password ─────────────────────────────────────

function NoticeBox({ message }: { message: string }) {
  return (
    <div role="status" style={{ background: "rgba(63,174,90,0.08)", border: "1.5px solid rgba(63,174,90,0.3)", borderRadius: 10, padding: "12px 16px" }}>
      <p style={{ color: C.greenText, fontWeight: 700, fontSize: "0.85rem", margin: 0 }}>{message}</p>
    </div>
  );
}

/** Amber box for "waiting for approval" messages (not an error, not a success). */
function WaitBox({ message }: { message: string }) {
  return (
    <div role="status" style={{ background: "rgba(245,200,66,0.16)", border: "1.5px solid rgba(184,134,11,0.35)", borderRadius: 10, padding: "12px 16px" }}>
      <p style={{ color: C.amberText, fontWeight: 700, fontSize: "0.85rem", margin: 0, lineHeight: 1.55 }}>{message}</p>
    </div>
  );
}

const linkBtn: React.CSSProperties = {
  background: "none", border: "none", padding: "8px 0", fontWeight: 700, fontSize: "0.82rem", fontFamily: FONT, color: C.navy, cursor: "pointer",
};

function AuthCard(props: EmployerDesignProps) {
  const { onNavigateHome } = props;
  const [mode, setMode]           = useState<AuthMode>("login");
  const [step, setStep]           = useState<"form" | "code">("form");
  const [email, setEmail]         = useState("");
  const [password, setPassword]   = useState("");
  const [confirm, setConfirm]     = useState("");
  const [firstName, setFirst]     = useState("");
  const [middleName, setMiddle]   = useState("");
  const [lastName, setLast]       = useState("");
  const [position, setPosition]   = useState("");
  const [links, setLinks]         = useState<string[]>([]);
  const [linkInput, setLinkInput] = useState("");
  const [linkError, setLinkError] = useState<string | null>(null);
  const [code, setCode]           = useState("");
  const [cfToken, setCfToken]     = useState("");
  const [busy, setBusy]           = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [notice, setNotice]       = useState<string | null>(props.notice);
  const [cooldown, setCooldown]   = useState(0);
  const [gSignup, setGSignup]     = useState<GoogleSignup | null>(null);   // set after Google sign-in for a new email
  const tsRef = useRef<TurnstileInstance>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown(c => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const em = email.trim();
  const emailValid = isEmail(em);
  const pwMatch = password === confirm;

  const formOk =
    mode === "login"    ? emailValid && password.length > 0 :
    mode === "register" ? emailValid && !!firstName.trim() && !!lastName.trim() && !!position.trim() && validPassword(password, em) && pwMatch :
    mode === "google"   ? !!gSignup && !!firstName.trim() && !!lastName.trim() && !!position.trim() :
                          emailValid;
  // Google already proved the person, so the finish step needs no Turnstile check.
  const canSend = formOk && (mode === "google" || !!cfToken) && !busy;
  const canVerify =
    code.length === 6 && !busy && (mode !== "forgot" || (validPassword(password, em) && pwMatch));

  const regForm = (): RegisterForm => ({
    email: em, firstName: firstName.trim(), middleName: middleName.trim(), lastName: lastName.trim(), position: position.trim(), password,
  });

  const switchMode = (m: AuthMode) => {
    setMode(m); setStep("form"); setPassword(""); setConfirm(""); setCode("");
    setLinks([]); setLinkInput(""); setLinkError(null);
    setError(null); setNotice(null); setCooldown(0); setGSignup(null);
  };

  // Google's button handed back a signed credential.
  const onGoogle = async (credential: string) => {
    setBusy(true); setError(null); setNotice(null);
    const res = await props.onGoogleSignIn(credential);
    setBusy(false);
    if (!res.success) { setError(res.error || "Google sign-in failed. Please try again."); return; }
    if (res.googleSignup) {
      const g = res.googleSignup;
      switchMode("google");
      setGSignup(g);
      setEmail(g.email);
      setFirst(g.firstName.toUpperCase());
      setMiddle("");
      setLast(g.lastName.toUpperCase());
    }
    // Otherwise signed in (dashboard) or waiting for approval: the page switches view.
  };

  const finishGoogle = async () => {
    if (!canSend || !gSignup) return;
    setBusy(true); setError(null);
    const res = await props.onGoogleRegister(
      gSignup,
      { firstName: firstName.trim(), middleName: middleName.trim(), lastName: lastName.trim(), position: position.trim() },
      links
    );
    setBusy(false);
    if (res.success) return;   // the page switches to the waiting area (or the dashboard)
    if (res.expired) {
      switchMode("login");
      setNotice(res.error || "Your Google sign-in expired. Please sign in with Google again.");
      return;
    }
    setError(res.error || "Could not create your account. Please try again.");
  };

  const freshToken = () => { setCfToken(""); tsRef.current?.reset(); };

  // Adds the pasted Google Drive link to the list (the same limits the server enforces).
  const addLink = () => {
    const v = linkInput.trim();
    if (!v) return;
    const bad = validateDocLink(v);
    if (bad) { setLinkError(bad); return; }
    if (links.includes(v)) { setLinkError("That link is already in the list."); return; }
    if (links.length >= DOC_MAX_FILES) { setLinkError(`You can add at most ${DOC_MAX_FILES} documents.`); return; }
    setLinks([...links, v]);
    setLinkInput("");
    setLinkError(null);
  };

  const sendCode = async () => {
    if (!canSend) return;
    setBusy(true); setError(null); setNotice(null);
    let res: ActionResult;
    if (mode === "login") res = await props.onLogin(em, password, cfToken);
    else if (mode === "register") res = await props.onRegisterSendCode(regForm(), cfToken);
    else res = await props.onForgotSendCode(em, cfToken);
    setBusy(false);
    freshToken();
    if (res.success) { setStep("code"); setCode(""); setCooldown(60); }
    else setError(res.error || "Could not send the code. Please try again.");
  };

  const verify = async () => {
    if (!canVerify) return;
    setBusy(true); setError(null);
    let res: ActionResult;
    if (mode === "login") res = await props.onVerifyLogin(em, code);
    else if (mode === "register") res = await props.onRegister(regForm(), code, links);
    else res = await props.onResetPassword(em, code, password);
    setBusy(false);
    if (!res.success) { setError(res.error || "Something went wrong. Please try again."); return; }
    // Signed in (approved) or waiting for approval: the page switches view and this card goes away.
    if (res.signedIn || res.pending) return;
    if (mode === "login") return;
    const msg = res.message || "Done. You can sign in now.";
    switchMode("login");
    setNotice(msg);
  };

  const titles: Record<AuthMode, string> = {
    login: "Sign in to your account",
    register: "Create an employer account",
    forgot: "Set or reset your password",
    google: "Finish your employer account",
  };
  const subtitles: Record<AuthMode, string> = {
    login: "PESO Capiz Employer Dashboard. After your password, we'll email you a 6-digit code to finish signing in.",
    register: "Use your company email. We'll verify it with a 6-digit code. New accounts are reviewed by PESO Capiz before you can use the dashboard, so please add links to your business documents. If PESO Capiz has already linked your company to this email, your account is approved right away.",
    forgot: "Enter your email and we'll send a 6-digit code to set or reset your password. First time here? PESO Capiz employers can set their password this way too.",
    google: "Google has verified your email, so no code or password is needed. Add your details and business documents. PESO Capiz will review your account; once approved, just click \"Sign in with Google\" to open your dashboard.",
  };

  const showGoogle = !!GOOGLE_CLIENT_ID && step === "form" && (mode === "login" || mode === "register");

  return (
    <div className="emp-card" style={{ ...card, maxWidth: mode === "login" ? 460 : 560, margin: "0 auto" }}>
      <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.5rem, 4vw, 2rem)", color: C.navy, margin: "0 0 8px", textAlign: "center" }}>
        {titles[mode]}
      </h1>
      <p style={{ color: C.body, fontSize: "0.9rem", lineHeight: 1.6, margin: "0 0 22px", textAlign: "center" }}>{subtitles[mode]}</p>

      <form onSubmit={e => { e.preventDefault(); if (mode === "google") void finishGoogle(); else if (step === "form") void sendCode(); else void verify(); }}
        style={{ display: "flex", flexDirection: "column", gap: 14 }}>

        {notice && (/waiting for approval|not approve|session has ended/i.test(notice) ? <WaitBox message={notice} /> : <NoticeBox message={notice} />)}

        {step === "form" && (
          <>
            <div>
              <Label hint={mode === "google" ? "Verified by Google" : undefined}>{mode === "register" || mode === "google" ? "Company email" : "Email"}</Label>
              <input type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" autoComplete="username"
                value={email} onChange={e => setEmail(e.target.value)} placeholder="hr@yourcompany.com"
                readOnly={mode === "google"}
                style={mode === "google" ? { ...inputStyle, background: "#f3f4f8", color: C.muted } : inputStyle} />
            </div>

            {(mode === "register" || mode === "google") && (
              <>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 14 }}>
                  <div><Label>First name *</Label><input value={firstName} maxLength={60} onChange={e => setFirst(e.target.value)} autoComplete="given-name" style={inputStyle} /></div>
                  <div><Label hint="Optional">Middle name</Label><input value={middleName} maxLength={60} onChange={e => setMiddle(e.target.value)} style={inputStyle} /></div>
                  <div><Label>Last name *</Label><input value={lastName} maxLength={60} onChange={e => setLast(e.target.value)} autoComplete="family-name" style={inputStyle} /></div>
                </div>
                <div><Label>Your position *</Label><input value={position} maxLength={100} onChange={e => setPosition(e.target.value)} placeholder="e.g. HR Officer" style={inputStyle} /></div>
              </>
            )}

            {mode === "login" && (
              <div>
                <PasswordField label="Password" value={password} onChange={setPassword} newPw={false} />
                <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 6 }}>
                  <button type="button" onClick={() => switchMode("forgot")} style={{ ...linkBtn, fontSize: "0.8rem", padding: "2px 0" }}>Forgot password?</button>
                </div>
              </div>
            )}

            {mode === "register" && (
              <>
                <PasswordField label="Password *" value={password} onChange={setPassword} newPw />
                <PasswordChecklist password={password} email={em} />
                <PasswordField label="Confirm password *" value={confirm} onChange={setConfirm} newPw />
                {confirm && !pwMatch && <p style={{ color: C.red, fontSize: "0.8rem", fontWeight: 600, margin: 0 }}>Passwords don't match.</p>}
              </>
            )}

            {(mode === "register" || mode === "google") && (
              <>
                <div style={{ border: `1.5px solid ${C.line}`, borderRadius: 10, padding: "14px 16px", background: "rgba(26,29,94,0.02)", display: "flex", flexDirection: "column", gap: 10 }}>
                  <Label hint={`Google Drive links · max ${DOC_MAX_FILES}`}>Business documents</Label>
                  <p style={{ color: C.body, fontSize: "0.8rem", lineHeight: 1.55, margin: 0 }}>
                    For example your business permit, DTI or SEC registration, and a valid ID. Upload each one to Google Drive, set sharing to
                    <strong> Anyone with the link (Viewer)</strong>, then paste the link here. You can also add them after your account is created.
                  </p>
                  <div style={{ display: "flex", gap: 8 }}>
                    <input
                      value={linkInput}
                      onChange={e => setLinkInput(e.target.value)}
                      onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); addLink(); } }}
                      placeholder="https://drive.google.com/file/d/…"
                      aria-label="Google Drive link"
                      autoCapitalize="none"
                      autoCorrect="off"
                      spellCheck={false}
                      style={inputStyle}
                    />
                    <button type="button" onClick={addLink} style={btn("navy")}>Add</button>
                  </div>
                  {linkError && <p role="alert" style={{ color: C.red, fontSize: "0.8rem", fontWeight: 600, margin: 0 }}>{linkError}</p>}
                  {links.length > 0 && (
                    <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
                      {links.map(l => (
                        <li key={l} style={{ display: "flex", alignItems: "center", gap: 10, fontSize: "0.82rem", color: C.navy }}>
                          <span style={{ flex: 1, minWidth: 0, wordBreak: "break-all" }}>{l}</span>
                          <button type="button" onClick={() => setLinks(ls => ls.filter(x => x !== l))} style={{ ...linkBtn, padding: "4px 0", color: C.red }}>Remove</button>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </>
            )}
          </>
        )}

        {step === "code" && (
          <>
            <p style={{ color: C.body, fontSize: "0.86rem", margin: 0 }}>
              {mode === "forgot"
                ? <>If an account exists for <strong style={{ color: C.navy }}>{em}</strong>, a code is on its way. </>
                : <>We sent a 6-digit code to <strong style={{ color: C.navy }}>{em}</strong>. </>}
              Check your inbox and spam folder.
              {mode === "register" && links.length > 0 && <> Your {links.length} document{links.length !== 1 ? "s" : ""} will be added once your account is created.</>}
            </p>
            <input value={code} inputMode="numeric" autoComplete="one-time-code" autoFocus
              onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
              placeholder="6-digit code"
              style={{ ...inputStyle, letterSpacing: 4, fontWeight: 700, textAlign: "center" }} />
            {mode === "forgot" && (
              <>
                <PasswordField label="New password" value={password} onChange={setPassword} newPw />
                <PasswordChecklist password={password} email={em} />
                <PasswordField label="Confirm new password" value={confirm} onChange={setConfirm} newPw />
                {confirm && !pwMatch && <p style={{ color: C.red, fontSize: "0.8rem", fontWeight: 600, margin: 0 }}>Passwords don't match.</p>}
              </>
            )}
          </>
        )}

        <div style={{ maxWidth: "100%", overflow: "hidden", display: mode === "google" ? "none" : undefined }}>
          {TURNSTILE_SITE_KEY ? (
            <Turnstile ref={tsRef} siteKey={TURNSTILE_SITE_KEY} options={TURNSTILE_OPTIONS}
              onSuccess={setCfToken} onExpire={() => setCfToken("")} onError={() => setCfToken("")} />
          ) : (
            <p style={{ color: C.red, fontSize: "0.78rem", margin: 0 }}>Security check is not configured. Please contact PESO Capiz.</p>
          )}
        </div>

        {error && <ErrorBox message={error} />}

        {step === "form" ? (
          <button type="submit" disabled={!canSend} style={btn("primary", !canSend)}>
            {busy ? "Please wait…" : mode === "login" ? "Sign in" : mode === "google" ? "Create account" : "Send code"}
          </button>
        ) : (
          <>
            <button type="submit" disabled={!canVerify} style={btn("navy", !canVerify)}>
              {busy ? "Please wait…" : mode === "login" ? "Verify and sign in" : mode === "register" ? "Verify and create account" : "Save password"}
            </button>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
              <button type="button" onClick={() => void sendCode()} disabled={cooldown > 0 || !canSend}
                style={{ ...linkBtn, color: cooldown > 0 || !cfToken ? C.muted : C.red, cursor: cooldown > 0 || !cfToken ? "default" : "pointer" }}>
                {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
              </button>
              <button type="button" onClick={() => { setStep("form"); setCode(""); setError(null); }} style={linkBtn}>Go back</button>
            </div>
          </>
        )}

        {showGoogle && (
          <>
            <div style={{ display: "flex", alignItems: "center", gap: 12, color: C.muted, fontSize: "0.8rem", margin: "4px 0" }}>
              <span style={{ flex: 1, height: 1, background: C.line }} />
              {mode === "register" ? "Or sign up with" : "Or continue with"}
              <span style={{ flex: 1, height: 1, background: C.line }} />
            </div>
            <GoogleSignInButton
              key={mode}
              text={mode === "register" ? "signup_with" : "signin_with"}
              disabled={busy}
              onCredential={c => void onGoogle(c)}
            />
            {mode === "register" && (
              <p style={{ color: C.muted, fontSize: "0.78rem", lineHeight: 1.5, margin: 0, textAlign: "center" }}>
                Signing up with Google needs no password or email code. Your account still goes to PESO Capiz for review.
              </p>
            )}
          </>
        )}

        {step === "form" && (
          <p style={{ textAlign: "center", color: C.body, fontSize: "0.86rem", margin: "6px 0 0" }}>
            {mode === "login" ? (
              <>No account yet? <button type="button" onClick={() => switchMode("register")} style={{ ...linkBtn, padding: 0 }}>Create an account</button></>
            ) : mode === "register" ? (
              <>Already have an account? <button type="button" onClick={() => switchMode("login")} style={{ ...linkBtn, padding: 0 }}>Sign in</button></>
            ) : (
              <button type="button" onClick={() => switchMode("login")} style={{ ...linkBtn, padding: 0 }}>Back to sign in</button>
            )}
          </p>
        )}

        <button type="button" onClick={onNavigateHome} style={{ ...linkBtn, alignSelf: "center", color: C.muted, padding: "4px 0" }}>
          Back to home
        </button>
      </form>
    </div>
  );
}

// ── Documents (Google Drive links for approval) ──────────────────────────────

/**
 * Lists the documents already added and lets the employer add more by pasting a Google Drive share link.
 * Used on the "awaiting approval" page and, for approved employers, from the dashboard.
 * onStatus reports the latest account status and PESO's note after every load or addition.
 */
function DocumentsCard({ onAddDocumentLink, onLoadDocuments, onStatus, onClose }: {
  onAddDocumentLink: EmployerDesignProps["onAddDocumentLink"];
  onLoadDocuments: EmployerDesignProps["onLoadDocuments"];
  onStatus?: (status: AccountStatus | undefined, reviewNote: string, message: string) => void;
  onClose?: () => void;
}) {
  const [docs, setDocs]           = useState<UploadedDocument[]>([]);
  const [loading, setLoading]     = useState(true);
  const [busy, setBusy]           = useState(false);
  const [error, setError]         = useState<string | null>(null);
  const [message, setMessage]     = useState<string | null>(null);
  const [linkInput, setLinkInput] = useState("");

  useEffect(() => {
    let alive = true;
    (async () => {
      const res = await onLoadDocuments();
      if (!alive) return;
      setLoading(false);
      if (res.success) {
        setDocs(res.documents ?? []);
        onStatus?.(res.status, res.reviewNote ?? "", res.message ?? "");
      } else {
        setError(res.error || "Could not load your documents.");
      }
    })();
    return () => { alive = false; };
    // Loads once when the card opens; the parent remounts it (key) to refresh.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const add = async () => {
    const v = linkInput.trim();
    if (!v || busy) return;
    setError(null);
    setMessage(null);

    if (docs.length >= DOC_MAX_FILES) {
      setError(`You can add at most ${DOC_MAX_FILES} documents. Please contact PESO Capiz if you need to replace one.`);
      return;
    }
    const bad = validateDocLink(v);
    if (bad) { setError(bad); return; }

    setBusy(true);
    const res = await onAddDocumentLink(v);
    setBusy(false);
    if (res.success) {
      setDocs(res.documents ?? []);
      onStatus?.(res.status, "", res.message ?? "");
      setLinkInput("");
      setMessage("Document added.");
    } else {
      setError(res.error || "Could not add that link.");
    }
  };

  const full = docs.length >= DOC_MAX_FILES;

  return (
    <div className="emp-card" style={{ ...card, maxWidth: 640, margin: 0 }}>
      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: "1.3rem", color: C.navy, margin: "0 0 6px" }}>Your documents</h2>
      <p style={{ color: C.body, fontSize: "0.86rem", lineHeight: 1.6, margin: "0 0 14px" }}>
        Upload your business permit, DTI or SEC registration and a valid ID to Google Drive, set sharing to <strong>Anyone with the link (Viewer)</strong>, and paste each link here (at most {DOC_MAX_FILES}).
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {loading ? (
          <p style={{ color: C.muted, fontSize: "0.88rem", margin: 0 }}>Loading your documents…</p>
        ) : docs.length === 0 ? (
          <p style={{ color: C.muted, fontSize: "0.88rem", margin: 0 }}>No documents added yet.</p>
        ) : (
          <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: 6 }}>
            {docs.map((d, i) => (
              <li key={`${d.name}-${i}`} style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", border: `1.5px solid ${C.line}`, borderRadius: 8, padding: "8px 12px", fontSize: "0.84rem", color: C.navy }}>
                <span aria-hidden style={{ color: C.greenText, fontWeight: 900 }}>✓</span>
                <span style={{ flex: 1, minWidth: 0, wordBreak: "break-word", fontWeight: 700 }}>{d.name}</span>
                <span style={{ color: C.muted, fontSize: "0.76rem" }}>{d.uploadedAt ? formatDay(d.uploadedAt.slice(0, 10)) : ""}</span>
              </li>
            ))}
          </ul>
        )}

        <div style={{ display: "flex", gap: 8 }}>
          <input
            value={linkInput}
            onChange={e => setLinkInput(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") { e.preventDefault(); void add(); } }}
            disabled={busy || loading || full}
            placeholder="https://drive.google.com/file/d/…"
            aria-label="Google Drive link"
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            style={inputStyle}
          />
          <button
            type="button"
            onClick={() => void add()}
            disabled={busy || loading || full || !linkInput.trim()}
            style={btn("navy", busy || loading || full || !linkInput.trim())}
          >
            {busy ? "Adding…" : "Add"}
          </button>
        </div>
        {busy && <p style={{ color: C.body, fontSize: "0.84rem", margin: 0 }}>Checking the link… please wait.</p>}
        {message && <NoticeBox message={message} />}
        {error && <ErrorBox message={error} />}
        {onClose && <button type="button" onClick={onClose} style={{ ...btn("ghost"), alignSelf: "flex-start" }}>Close</button>}
      </div>
    </div>
  );
}

// ── Awaiting approval (pending or rejected account: documents only, no dashboard) ──

function PendingView(props: EmployerDesignProps) {
  const { onSignOut, onNavigateHome } = props;
  const [status, setStatus]         = useState<AccountStatus | undefined>("pending");
  const [reviewNote, setReviewNote] = useState("");
  const [serverMsg, setServerMsg]   = useState("");

  const rejected = status === "rejected";

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20, maxWidth: 640, margin: "0 auto" }}>
      <div className="emp-card" style={card}>
        <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.4rem, 4vw, 1.9rem)", color: C.navy, margin: "0 0 8px" }}>
          {rejected ? "Your account was not approved" : "Your account is awaiting approval"}
        </h1>
        <p style={{ color: C.body, fontSize: "0.92rem", lineHeight: 1.65, margin: "0 0 16px" }}>
          {rejected
            ? "PESO Capiz could not approve your account yet. Please add new or corrected documents below and we will review it again."
            : "PESO Capiz reviews every new employer account. Please make sure your documents are added below. We'll email you as soon as your account is approved, then you can sign in."}
        </p>

        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {props.pendingNotice && <NoticeBox message={props.pendingNotice} />}
          {rejected && reviewNote && <ErrorBox message={`Reason from PESO Capiz: ${reviewNote}`} />}
          {!rejected && serverMsg && !props.pendingNotice && <WaitBox message={serverMsg} />}

          <div className="emp-actions" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
            <button type="button" onClick={onSignOut} style={btn("ghost")}>Sign out</button>
            <button type="button" onClick={onNavigateHome} style={btn("ghost")}>Back to home</button>
          </div>
        </div>
      </div>

      <DocumentsCard
        onAddDocumentLink={props.onAddDocumentLink}
        onLoadDocuments={props.onLoadDocuments}
        onStatus={(s, note, msg) => { setStatus(s); setReviewNote(note); setServerMsg(msg); }}
      />
    </div>
  );
}

// ── Change password (signed in; needs an emailed code) ───────────────────────

function ChangePasswordCard({ email, onSendChangeCode, onChangePassword, onClose }: {
  email: string;
  onSendChangeCode: EmployerDesignProps["onSendChangeCode"];
  onChangePassword: EmployerDesignProps["onChangePassword"];
  onClose: () => void;
}) {
  const [step, setStep]       = useState<"start" | "code" | "done">("start");
  const [code, setCode]       = useState("");
  const [pw, setPw]           = useState("");
  const [confirm, setConfirm] = useState("");
  const [busy, setBusy]       = useState(false);
  const [error, setError]     = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const canSave = code.length === 6 && validPassword(pw, email) && pw === confirm && !busy;

  const send = async () => {
    setBusy(true); setError(null);
    const res = await onSendChangeCode();
    setBusy(false);
    if (res.success) setStep("code");
    else setError(res.error || "Could not send the code. Please try again.");
  };

  const save = async () => {
    if (!canSave) return;
    setBusy(true); setError(null);
    const res = await onChangePassword(code, pw);
    setBusy(false);
    if (res.success) { setMessage(res.message || "Your password was changed."); setStep("done"); }
    else setError(res.error || "Could not change the password. Please try again.");
  };

  return (
    <div className="emp-card" style={{ ...card, maxWidth: 560 }}>
      <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: "1.3rem", color: C.navy, margin: "0 0 12px" }}>Change password</h2>
      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        {step === "start" && (
          <>
            <p style={{ color: C.body, fontSize: "0.88rem", margin: 0 }}>We'll email a 6-digit code to your account email first.</p>
            <button type="button" onClick={() => void send()} disabled={busy} style={{ ...btn("navy", busy), alignSelf: "flex-start" }}>
              {busy ? "Sending…" : "Send code"}
            </button>
          </>
        )}
        {step === "code" && (
          <>
            <input value={code} inputMode="numeric" autoComplete="one-time-code" autoFocus
              onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))} placeholder="6-digit code"
              style={{ ...inputStyle, letterSpacing: 4, fontWeight: 700, textAlign: "center" }} />
            <PasswordField label="New password" value={pw} onChange={setPw} newPw />
            <PasswordChecklist password={pw} email={email} />
            <PasswordField label="Confirm new password" value={confirm} onChange={setConfirm} newPw />
            {confirm && pw !== confirm && <p style={{ color: C.red, fontSize: "0.8rem", fontWeight: 600, margin: 0 }}>Passwords don't match.</p>}
            <button type="button" onClick={() => void save()} disabled={!canSave} style={{ ...btn("primary", !canSave), alignSelf: "flex-start" }}>
              {busy ? "Saving…" : "Save new password"}
            </button>
          </>
        )}
        {step === "done" && <NoticeBox message={message} />}
        {error && <ErrorBox message={error} />}
        <button type="button" onClick={onClose} style={{ ...btn("ghost"), alignSelf: "flex-start" }}>{step === "done" ? "Close" : "Cancel"}</button>
      </div>
    </div>
  );
}

// ── Dashboard ────────────────────────────────────────────────────────────────

const EVENT_MODULES: EventKind[] = ["fair", "lra", "sra"];

function SubHeading({ text, hint }: { text: string; hint?: string }) {
  return (
    <div style={{ marginTop: 4 }}>
      <div style={{ fontSize: "0.78rem", fontWeight: 800, color: C.navy, letterSpacing: 0.6, textTransform: "uppercase" }}>{text}</div>
      {hint && <div style={{ fontSize: "0.82rem", color: C.body, marginTop: 2 }}>{hint}</div>}
    </div>
  );
}

function DashboardView(props: EmployerDesignProps) {
  const { dashboard, loading, loadError, onSignOut, onNavigateHome } = props;
  const [filter, setFilter] = useState<"All" | ApplicationStatus>("All");
  const [pwOpen, setPwOpen] = useState(false);
  const [docsOpen, setDocsOpen] = useState(false);
  const [addingCompany, setAddingCompany] = useState(false);

  const companies = dashboard?.companies ?? [];
  const events = dashboard?.events ?? [];
  const joinable = dashboard?.joinableEvents ?? [];
  const joinCompanies = dashboard?.joinCompanies ?? [];
  const canJoin = joinable.length > 0 && joinCompanies.length > 0;
  const jobs = companies.flatMap(c => c.jobs);
  const applicants = jobs.flatMap(j => j.applicants);
  const count = (s: ApplicationStatus) => applicants.filter(a => a.status === s).length;

  const eventsOf = (k: EventKind) => events.filter(e => e.kind === k);
  const joinOf = (k: EventKind) => (canJoin ? joinable.filter(e => e.kind === k) : []);

  const sections: ModuleKey[] = [];
  if (companies.length > 0) sections.push("jobs");
  EVENT_MODULES.forEach(k => { if (eventsOf(k).length > 0 || joinOf(k).length > 0) sections.push(k); });

  // The server decides whether this account may still create a company (limit per account).
  const canCreate = !!dashboard?.canCreateCompany;
  const showCompanyForm = !!dashboard && canCreate && (sections.length === 0 || addingCompany);
  const atLimit = dashboard?.maxCompanies !== undefined && (dashboard?.companyCount ?? 0) >= dashboard.maxCompanies;

  const toggleCompanyForm = () => {
    const next = !addingCompany;
    setAddingCompany(next);
    if (next) setTimeout(() => document.getElementById("add-company")?.scrollIntoView({ behavior: "smooth", block: "start" }), 0);
  };

  const summary = (k: ModuleKey): string => {
    if (k === "jobs") {
      const n = jobs.filter(j => j.state === "open").length;
      return `${n} open position${n !== 1 ? "s" : ""}`;
    }
    const own = eventsOf(k).length;
    const open = joinOf(k).length;
    const parts: string[] = [];
    if (own) parts.push(`${own} event${own !== 1 ? "s" : ""} you're in`);
    if (open) parts.push(`${open} open to join`);
    return parts.join(", ");
  };

  // Only one module is shown at a time; fall back to the first one if the chosen tab disappears.
  const [tab, setTab] = useState<ModuleKey | null>(null);
  const activeTab: ModuleKey | undefined = tab && sections.includes(tab) ? tab : sections[0];

  const stats: { label: string; value: number; color: string; bg: string }[] = [
    { label: "Open positions", value: jobs.filter(j => j.state === "open").length, color: C.navy, bg: "white" },
    { label: "Applicants", value: applicants.length, color: C.navy, bg: "white" },
    ...APPLICATION_STATUSES.map(s => ({ label: s, value: count(s), ...STATUS_STYLE[s] })),
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
      {/* Toolbar: main actions on the left, account actions on the right */}
      <div className="emp-card" style={{ ...card, padding: "14px 18px", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
        <div className="emp-actions" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {dashboard && canCreate && sections.length > 0 && (
            <button type="button" onClick={toggleCompanyForm} aria-expanded={addingCompany} style={btn(addingCompany ? "ghost" : "green")}>
              {addingCompany ? "Close company form" : "+ Add a company"}
            </button>
          )}
        </div>
        <div className="emp-actions" style={{ display: "flex", gap: 10, flexWrap: "wrap", marginLeft: "auto" }}>
          <button type="button" onClick={() => setDocsOpen(v => !v)} aria-expanded={docsOpen} style={btn("ghost")}>Documents</button>
          <button type="button" onClick={() => setPwOpen(v => !v)} aria-expanded={pwOpen} style={btn("ghost")}>Change password</button>
          <button type="button" onClick={onNavigateHome} style={btn("ghost")}>Back to home</button>
          <button type="button" onClick={onSignOut} style={btn("danger")}>Sign out</button>
        </div>
      </div>

      {loadError && <ErrorBox message={loadError} />}

      {docsOpen && (
        <DocumentsCard
          onAddDocumentLink={props.onAddDocumentLink}
          onLoadDocuments={props.onLoadDocuments}
          onClose={() => setDocsOpen(false)}
        />
      )}

      {pwOpen && (
        <ChangePasswordCard
          email={props.signedInEmail ?? ""}
          onSendChangeCode={props.onSendChangeCode}
          onChangePassword={props.onChangePassword}
          onClose={() => setPwOpen(false)}
        />
      )}

      {!dashboard && loading && <p style={{ color: C.muted, fontSize: "0.9rem" }}>Loading your positions…</p>}

      {dashboard && (
        <>
          {sections.length > 1 && (
            <div role="tablist" aria-label="Modules" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(190px, 1fr))", gap: 10 }}>
              {sections.map(k => {
                const m = MODULE_STYLE[k];
                const on = k === activeTab;
                return (
                  <button
                    key={k}
                    type="button"
                    role="tab"
                    aria-selected={on}
                    onClick={() => setTab(k)}
                    style={{
                      textAlign: "left", cursor: "pointer", fontFamily: FONT, borderRadius: 12, padding: "12px 16px",
                      background: on ? m.color : "white",
                      border: `2px solid ${on ? m.color : C.line}`,
                      boxShadow: on ? "0 6px 18px rgba(26,29,94,0.15)" : "none",
                      transition: "all .15s",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                      <span aria-hidden style={{ width: 10, height: 10, borderRadius: 99, background: on ? "white" : m.color, flexShrink: 0 }} />
                      <span style={{ fontSize: "0.95rem", fontWeight: 800, color: on ? "white" : C.navy }}>{m.label}</span>
                    </div>
                    <div style={{ fontSize: "0.8rem", marginTop: 4, color: on ? "rgba(255,255,255,0.85)" : C.body }}>{summary(k) || "—"}</div>
                  </button>
                );
              })}
            </div>
          )}

          {showCompanyForm && (
            <AddCompanyCard
              first={sections.length === 0}
              count={dashboard.companyCount}
              max={dashboard.maxCompanies}
              events={dashboard.createEvents ?? []}
              onCreateCompany={async values => {
                const res = await props.onCreateCompany(values);
                if (res.success) setAddingCompany(false);
                return res;
              }}
              onCancel={sections.length > 0 ? () => setAddingCompany(false) : undefined}
            />
          )}

          {sections.length === 0 && !canCreate && !dashboard.eventsError && (
            <div className="emp-card" style={card}>
              <p style={{ margin: 0, color: C.body }}>
                {atLimit
                  ? `This account has reached its limit of ${dashboard.maxCompanies} compan${dashboard.maxCompanies === 1 ? "y" : "ies"}. Please contact PESO Capiz if you need help.`
                  : "No positions are linked to this email yet. Please contact PESO Capiz to have your company added."}
              </p>
            </div>
          )}

          {companies.length > 0 && activeTab === "jobs" && (
            <section aria-label={MODULE_STYLE.jobs.full} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
              <ModuleHeading module="jobs" />

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(130px, 1fr))", gap: 12 }}>
                {stats.map(s => (
                  <div key={s.label} style={{ background: s.bg, borderRadius: 12, padding: "14px 16px", border: `1.5px solid ${C.line}` }}>
                    <div style={{ fontSize: "1.8rem", fontWeight: 900, color: s.color, lineHeight: 1 }}>{s.value}</div>
                    <div style={{ fontSize: "0.8rem", fontWeight: 700, color: s.color, marginTop: 6 }}>{s.label}</div>
                  </div>
                ))}
              </div>

              <ReportCard companies={companies} />

              <div className="emp-card" style={{ ...card, padding: "14px 18px" }}>
                <div style={{ fontSize: "0.84rem", fontWeight: 700, color: C.navy, marginBottom: 10 }}>Show applicants with status:</div>
                <div role="radiogroup" aria-label="Filter applicants by status" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                  {(["All", ...APPLICATION_STATUSES] as ("All" | ApplicationStatus)[]).map(s => {
                    const on = filter === s;
                    const sty = s === "All" ? { color: C.navy, bg: "rgba(26,29,94,0.08)" } : STATUS_STYLE[s];
                    const n = s === "All" ? applicants.length : count(s);
                    return (
                      <button
                        key={s}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => setFilter(s)}
                        style={{
                          fontFamily: FONT, fontSize: "0.84rem", fontWeight: 700, cursor: "pointer",
                          padding: "7px 14px", borderRadius: 99, minHeight: 36,
                          border: `2px solid ${on ? sty.color : "transparent"}`,
                          background: on ? sty.color : sty.bg,
                          color: on ? "white" : sty.color,
                        }}
                      >
                        {s} <span style={{ opacity: 0.8 }}>({n})</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {filter !== "All" && count(filter) === 0 ? (
                <div className="emp-card" style={{ ...card, textAlign: "center", color: C.body }}>
                  No applicants with the status <strong style={{ color: STATUS_STYLE[filter].color }}>{filter}</strong> yet.
                  <div style={{ marginTop: 12 }}>
                    <button type="button" onClick={() => setFilter("All")} style={btn("ghost")}>Show all applicants</button>
                  </div>
                </div>
              ) : (
                companies.map(c => (
                  <CompanySection key={c.company} company={c} filter={filter} {...props} />
                ))
              )}
            </section>
          )}

          {dashboard.eventsError && <ErrorBox message={dashboard.eventsError} />}

          {EVENT_MODULES.map(k => {
            const own = eventsOf(k);
            const open = joinOf(k);
            if (own.length === 0 && open.length === 0) return null;
            if (k !== activeTab) return null;
            return (
              <section key={k} aria-label={MODULE_STYLE[k].full} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
                <ModuleHeading module={k} />

                {own.length > 0 && <SubHeading text="Events you're in" />}
                {own.map(ev => (
                  <EventCard
                    key={`${ev.kind}-${ev.id}`}
                    event={ev}
                    onAddEventPosition={props.onAddEventPosition}
                    onUpdateEventPosition={props.onUpdateEventPosition}
                    onRemoveEventPosition={props.onRemoveEventPosition}
                    onLoadEventRegistrants={props.onLoadEventRegistrants}
                  />
                ))}

                {open.length > 0 && (
                  <SubHeading text="Open for you to join" hint="Upcoming events still open for registration. Add your first position to take part." />
                )}
                {open.map(ev => (
                  <JoinEventCard
                    key={`${ev.kind}-${ev.id}`}
                    event={ev}
                    companies={joinCompanies}
                    onJoinEvent={props.onJoinEvent}
                  />
                ))}
              </section>
            );
          })}
        </>
      )}
    </div>
  );
}

// ── Add your company: one form (company, where to post, positions) ───────────

const MAX_POSITIONS_PER_SAVE = 20;

interface PositionDraft {
  key: number;
  position: string;
  edu: string;
  skills: string;
  description: string;
  expiresOn: string;
}

let draftSeq = 0;
const blankDraft = (): PositionDraft => ({ key: ++draftSeq, position: "", edu: "", skills: "", description: "", expiresOn: "" });

const eventKey = (e: { kind: EventKind; id: string }) => `${e.kind}:${e.id}`;

/** A tick box row used in the "Where do you want to post?" list. */
function PlaceOption({ checked, onChange, disabled, children }: {
  checked: boolean;
  onChange: (v: boolean) => void;
  disabled?: boolean;
  children: React.ReactNode;
}) {
  return (
    <label style={{
      display: "flex", gap: 12, alignItems: "flex-start", padding: "12px 14px", borderRadius: 10, cursor: disabled ? "not-allowed" : "pointer",
      border: `1.5px solid ${checked ? C.navy : C.line}`, background: checked ? "rgba(26,29,94,0.04)" : "white",
    }}>
      <input type="checkbox" checked={checked} disabled={disabled} onChange={e => onChange(e.target.checked)}
        style={{ width: 18, height: 18, marginTop: 2, accentColor: C.navy, flexShrink: 0 }} />
      <span style={{ minWidth: 0, flex: 1 }}>{children}</span>
    </label>
  );
}

function AddCompanyCard({ first, count, max, events, onCreateCompany, onCancel }: {
  first: boolean;                 // true when the employer has nothing else yet
  count?: number;
  max?: number;
  events: JoinableEvent[];        // open events the employer is not part of yet
  onCreateCompany: (values: NewCompanyValues) => Promise<ActionResult>;
  onCancel?: () => void;
}) {
  const [company, setCompany]   = useState("");
  const [location, setLocation] = useState("");
  const [postJobs, setPostJobs] = useState(true);
  const [picked, setPicked]     = useState<Record<string, boolean>>({});
  const [drafts, setDrafts]     = useState<PositionDraft[]>(() => [blankDraft()]);
  const [saving, setSaving]     = useState(false);
  const [error, setError]       = useState<string | null>(null);

  const chosenEvents = events.filter(e => picked[eventKey(e)]);
  const nPlaces = (postJobs ? 1 : 0) + chosenEvents.length;

  const patch = (key: number, p: Partial<PositionDraft>) =>
    setDrafts(ds => ds.map(d => (d.key === key ? { ...d, ...p } : d)));
  const addDraft = () => setDrafts(ds => (ds.length < MAX_POSITIONS_PER_SAVE ? [...ds, blankDraft()] : ds));
  const removeDraft = (key: number) => setDrafts(ds => (ds.length > 1 ? ds.filter(d => d.key !== key) : ds));

  const submit = async () => {
    const name = company.trim().replace(/\s+/g, " ");
    const loc = location.trim();
    if (!name) { setError("Company name is required."); return; }
    if (nPlaces === 0) { setError("Please choose where to post: Job Matching, or at least one event."); return; }
    if (postJobs && !loc) { setError("Location is required for Job Matching."); return; }

    const seen = new Set<string>();
    for (let i = 0; i < drafts.length; i++) {
      const d = drafts[i];
      const label = `Position ${i + 1}`;
      if (!d.position.trim()) { setError(`${label}: the position name is required.`); return; }
      if (!d.edu) { setError(`${label}: please choose a minimum education.`); return; }
      const id = d.position.trim().replace(/\s+/g, " ").toLowerCase();
      if (seen.has(id)) { setError(`${label}: "${d.position.trim()}" is listed twice. Each position needs its own name.`); return; }
      seen.add(id);
    }

    setSaving(true);
    setError(null);
    const res = await onCreateCompany({
      company: name,
      location: loc,
      postJobs,
      events: chosenEvents.map(e => ({ kind: e.kind, id: e.id })),
      positions: drafts.map(d => ({
        position: d.position.trim(),
        minEducationRank: Number(d.edu),
        requiredSkills: d.skills.split("\n").map(s => s.trim()).filter(Boolean),
        description: d.description.trim(),
        expiresOn: postJobs ? d.expiresOn : "",   // events end on the event date, so only Job Matching has an expiry
      })),
    });
    setSaving(false);
    if (!res.success) setError(res.error || "Could not create the company. Please try again.");
  };

  const placeNames = [
    ...(postJobs ? [MODULE_STYLE.jobs.label] : []),
    ...chosenEvents.map(e => e.name),
  ];

  return (
    <section id="add-company" className="emp-card" style={{ ...card, scrollMarginTop: 70, borderLeft: `5px solid ${C.green}` }} aria-label="Add your company">
      <div style={{ marginBottom: 16 }}>
        <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.25rem, 3.5vw, 1.65rem)", color: C.navy, margin: 0 }}>
          {first ? "Add your company" : "Add another company"}
        </h2>
        <p style={{ color: C.body, fontSize: "0.88rem", lineHeight: 1.65, margin: "6px 0 0" }}>
          {first ? "No company is linked to this email yet. " : ""}
          Enter your company, choose where to post, and list your positions once. They go live as soon as you save.
        </p>
        {max !== undefined && count !== undefined && (
          <p style={{ color: C.muted, fontSize: "0.8rem", margin: "6px 0 0" }}>
            Companies on this account: {count} of {max}.
          </p>
        )}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 18 }}>
        <SubHeading text="Your company" />
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 14 }}>
          <div>
            <Label>Company name *</Label>
            <input value={company} maxLength={150} onChange={e => setCompany(e.target.value)} autoComplete="organization" placeholder="e.g. ABC Trading Corporation" style={inputStyle} />
          </div>
          <div>
            <Label hint={postJobs ? undefined : "Only needed for Job Matching"}>{postJobs ? "Location *" : "Location"}</Label>
            <input value={location} maxLength={150} onChange={e => setLocation(e.target.value)} placeholder="e.g. Roxas City, Capiz" style={inputStyle} />
          </div>
        </div>

        <SubHeading text="Where do you want to post?" hint="Tick one or more. Your positions will be posted in every place you tick." />
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <PlaceOption checked={postJobs} onChange={setPostJobs} disabled={saving}>
            <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span style={{ fontWeight: 800, color: C.navy, fontSize: "0.92rem" }}>{MODULE_STYLE.jobs.full}</span>
              <ModulePill kind="jobs" />
            </span>
            <span style={{ display: "block", color: C.body, fontSize: "0.8rem", marginTop: 3 }}>
              Your positions appear on the public job form and applicants apply to them.
            </span>
          </PlaceOption>

          {EVENT_MODULES.map(k => {
            const list = events.filter(e => e.kind === k);
            if (list.length === 0) return null;
            return (
              <div key={k} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
                <div style={{ fontSize: "0.74rem", fontWeight: 800, color: MODULE_STYLE[k].color, marginTop: 4 }}>
                  {MODULE_STYLE[k].full} — open for registration
                </div>
                {list.map(ev => (
                  <PlaceOption
                    key={eventKey(ev)}
                    checked={!!picked[eventKey(ev)]}
                    onChange={v => setPicked(p => ({ ...p, [eventKey(ev)]: v }))}
                    disabled={saving}
                  >
                    <span style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
                      <span style={{ fontWeight: 800, color: C.navy, fontSize: "0.92rem", wordBreak: "break-word" }}>{ev.name}</span>
                      <ModulePill kind={ev.kind} />
                    </span>
                    <span style={{ display: "block", color: C.body, fontSize: "0.8rem", marginTop: 3 }}>
                      {formatDay(ev.date)}{ev.time ? `, ${ev.time}` : ""}{ev.venue ? ` · ${ev.venue}` : ""}
                      {ev.deadline ? ` · Register by ${formatDay(ev.deadline)}` : ""}
                    </span>
                  </PlaceOption>
                ))}
              </div>
            );
          })}

          {events.length === 0 && (
            <p style={{ color: C.muted, fontSize: "0.82rem", margin: 0 }}>
              No Job Fair, LRA or SRA is open for registration right now. You can join one later from your dashboard.
            </p>
          )}
        </div>

        <SubHeading text="Positions" hint={`List each position once (1 to ${MAX_POSITIONS_PER_SAVE}). You can edit them in each place afterwards.`} />

        {drafts.map((d, i) => (
          <div key={d.key} style={{ border: `1.5px solid ${C.line}`, borderRadius: 10, padding: 16, background: "rgba(26,29,94,0.02)", display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
              <span style={{ color: C.navy, fontWeight: 800, fontSize: "0.9rem" }}>Position {i + 1}</span>
              {drafts.length > 1 && (
                <button type="button" onClick={() => removeDraft(d.key)} disabled={saving} style={btn("danger", saving)}>Remove</button>
              )}
            </div>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
              <div>
                <Label>Position *</Label>
                <input value={d.position} maxLength={150} onChange={e => patch(d.key, { position: e.target.value })} placeholder="e.g. Cashier" style={inputStyle} />
              </div>
              <div>
                <Label>Minimum education *</Label>
                <select value={d.edu} onChange={e => patch(d.key, { edu: e.target.value })} style={inputStyle}>
                  <option value="">Select education</option>
                  {EDUCATION_LEVELS.map(l => <option key={l.rank} value={l.rank}>{l.label}</option>)}
                </select>
              </div>
              {postJobs && (
                <div>
                  <Label hint="Job Matching only. Blank = open until deactivated">Expires on</Label>
                  <input type="date" value={d.expiresOn} min={todayManila()} onChange={e => patch(d.key, { expiresOn: e.target.value })} style={inputStyle} />
                </div>
              )}
            </div>
            <div>
              <Label hint="One per line. Applicants tick these">Required skills</Label>
              <textarea value={d.skills} onChange={e => patch(d.key, { skills: e.target.value })} placeholder={"Basic Math\nCustomer service"} style={{ ...inputStyle, minHeight: 80, resize: "vertical", lineHeight: 1.5 }} />
            </div>
            <div>
              <Label>Description (optional)</Label>
              <textarea value={d.description} maxLength={1000} onChange={e => patch(d.key, { description: e.target.value })} placeholder="What this position involves" style={{ ...inputStyle, minHeight: 70, resize: "vertical", lineHeight: 1.5 }} />
            </div>
          </div>
        ))}

        <div className="emp-actions" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" onClick={addDraft} disabled={saving || drafts.length >= MAX_POSITIONS_PER_SAVE} style={btn("ghost", saving || drafts.length >= MAX_POSITIONS_PER_SAVE)}>
            Add another position
          </button>
        </div>
        {drafts.length >= MAX_POSITIONS_PER_SAVE && (
          <p style={{ color: C.muted, fontSize: "0.8rem", margin: 0 }}>You've reached {MAX_POSITIONS_PER_SAVE} positions. Save now, then add more from your company.</p>
        )}

        <div style={{ background: "rgba(26,29,94,0.04)", borderRadius: 10, padding: "12px 14px", fontSize: "0.84rem", color: C.navy, lineHeight: 1.6 }}>
          {nPlaces === 0
            ? "Choose at least one place to post."
            : <>Posting <strong>{drafts.length} position{drafts.length !== 1 ? "s" : ""}</strong> to <strong>{placeNames.join(", ")}</strong>.</>}
        </div>

        {error && <ErrorBox message={error} />}

        <div className="emp-actions" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          <button type="button" onClick={() => void submit()} disabled={saving} style={btn("primary", saving)}>
            {saving ? "Creating…" : "Create company and post"}
          </button>
          {onCancel && <button type="button" onClick={onCancel} disabled={saving} style={btn("ghost")}>Cancel</button>}
        </div>
      </div>
    </section>
  );
}

// ── Report (Job Matching): counts per position, worked out from the dashboard data ───

const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n / d) * 100)}%` : "—");

const thStyle: React.CSSProperties = {
  padding: "10px 12px", textAlign: "center", fontSize: "0.74rem", fontWeight: 800, color: C.navy,
  letterSpacing: 0.4, textTransform: "uppercase", whiteSpace: "nowrap", borderBottom: `2px solid ${C.line}`,
};
const tdStyle: React.CSSProperties = {
  padding: "10px 12px", textAlign: "center", fontSize: "0.86rem", color: C.navy, borderBottom: `1px solid ${C.line}`,
};

function ReportCard({ companies }: { companies: EmployerCompany[] }) {
  const [open, setOpen] = useState(false);

  const multi = companies.length > 1;
  const rows = companies
    .flatMap(c => c.jobs)
    .map(j => {
      const n = (s: ApplicationStatus) => j.applicants.filter(a => a.status === s).length;
      return {
        id: j.id,
        company: j.company,
        position: j.position,
        state: j.state,
        total: j.applicants.length,
        fresh: n("New"),
        interview: n("Interview"),
        hired: n("Hired"),
        rejected: n("Not selected"),
        latest: j.applicants.reduce((m, a) => (a.appliedOn > m ? a.appliedOn : m), ""),
      };
    })
    .sort((a, b) => b.total - a.total || a.position.toLowerCase().localeCompare(b.position.toLowerCase()));

  const sum = (pick: (r: (typeof rows)[number]) => number) => rows.reduce((t, r) => t + pick(r), 0);
  const total = sum(r => r.total);
  const fresh = sum(r => r.fresh);
  const interview = sum(r => r.interview);
  const hired = sum(r => r.hired);
  const rejected = sum(r => r.rejected);

  // The counts per status are already shown above the report, so only the rates are here.
  const tiles: { label: string; value: string | number; color: string; bg: string }[] = [
    { label: "Interview rate", value: pct(interview + hired, total), ...STATUS_STYLE.Interview },
    { label: "Hire rate", value: pct(hired, total), ...STATUS_STYLE.Hired },
  ];

  const waiting = rows.filter(r => r.fresh > 0);
  const noApplicants = rows.filter(r => r.total === 0 && r.state === "open");

  return (
    <section className="emp-card" style={card} aria-label="Report">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.15rem, 3.2vw, 1.45rem)", color: C.navy, margin: 0 }}>Report</h3>
          <p style={{ color: C.body, fontSize: "0.84rem", margin: "4px 0 0", lineHeight: 1.6 }}>
            Applicants per position, rates, and what needs your attention.
          </p>
        </div>
        <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} style={btn("ghost")}>
          {open ? "Hide report" : "Show report"}
        </button>
      </div>

      {open && (
        <div style={{ display: "flex", flexDirection: "column", gap: 20, marginTop: 18 }}>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 220px))", gap: 10 }}>
            {tiles.map(t => (
              <div key={t.label} style={{ background: t.bg, borderRadius: 10, padding: "12px 14px" }}>
                <div style={{ fontSize: "1.5rem", fontWeight: 900, color: t.color, lineHeight: 1 }}>{t.value}</div>
                <div style={{ fontSize: "0.78rem", fontWeight: 700, color: t.color, marginTop: 6 }}>{t.label}</div>
              </div>
            ))}
          </div>

          <div>
            <SubHeading text="Per position" />
            <div style={{ overflowX: "auto", marginTop: 8, border: `1.5px solid ${C.line}`, borderRadius: 10 }}>
              <table style={{ width: "100%", minWidth: 640, borderCollapse: "collapse", fontFamily: FONT }}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle, textAlign: "left" }}>Position</th>
                    <th style={thStyle}>Status</th>
                    <th style={thStyle}>Applicants</th>
                    <th style={thStyle}>New</th>
                    <th style={thStyle}>Interview</th>
                    <th style={thStyle}>Hired</th>
                    <th style={thStyle}>Not selected</th>
                    <th style={thStyle}>Latest application</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map(r => {
                    const st = STATE_STYLE[r.state];
                    return (
                      <tr key={r.id}>
                        <td style={{ ...tdStyle, textAlign: "left", fontWeight: 700, wordBreak: "break-word" }}>
                          {r.position}
                          {multi && <div style={{ color: C.muted, fontSize: "0.76rem", fontWeight: 400 }}>{r.company}</div>}
                        </td>
                        <td style={tdStyle}><Pill text={st.text} color={st.color} bg={st.bg} /></td>
                        <td style={{ ...tdStyle, fontWeight: 800 }}>{r.total}</td>
                        <td style={tdStyle}>{r.fresh}</td>
                        <td style={{ ...tdStyle, color: r.interview ? C.amberText : C.navy, fontWeight: r.interview ? 800 : 400 }}>{r.interview}</td>
                        <td style={{ ...tdStyle, color: r.hired ? C.greenText : C.navy, fontWeight: r.hired ? 800 : 400 }}>{r.hired}</td>
                        <td style={tdStyle}>{r.rejected}</td>
                        <td style={{ ...tdStyle, whiteSpace: "nowrap" }}>{r.latest ? formatDay(r.latest) : "—"}</td>
                      </tr>
                    );
                  })}
                  <tr style={{ background: "rgba(26,29,94,0.04)" }}>
                    <td style={{ ...tdStyle, textAlign: "left", fontWeight: 800, borderBottom: "none" }}>Total</td>
                    <td style={{ ...tdStyle, borderBottom: "none" }} />
                    <td style={{ ...tdStyle, fontWeight: 800, borderBottom: "none" }}>{total}</td>
                    <td style={{ ...tdStyle, fontWeight: 800, borderBottom: "none" }}>{fresh}</td>
                    <td style={{ ...tdStyle, fontWeight: 800, borderBottom: "none" }}>{interview}</td>
                    <td style={{ ...tdStyle, fontWeight: 800, borderBottom: "none" }}>{hired}</td>
                    <td style={{ ...tdStyle, fontWeight: 800, borderBottom: "none" }}>{rejected}</td>
                    <td style={{ ...tdStyle, borderBottom: "none" }} />
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <SubHeading text="Needs attention" />
            {waiting.length === 0 && noApplicants.length === 0 ? (
              <p style={{ color: C.greenText, fontSize: "0.86rem", fontWeight: 700, margin: "8px 0 0" }}>
                Nothing needs attention right now.
              </p>
            ) : (
              <ul style={{ margin: "8px 0 0", paddingLeft: 20, color: C.navy, fontSize: "0.88rem", lineHeight: 1.8 }}>
                {waiting.map(r => (
                  <li key={`w-${r.id}`}>
                    <strong>{r.fresh}</strong> new applicant{r.fresh !== 1 ? "s" : ""} waiting for <strong>{r.position}</strong>
                    {multi && <span style={{ color: C.muted }}> ({r.company})</span>}
                  </li>
                ))}
                {noApplicants.map(r => (
                  <li key={`n-${r.id}`}>
                    No applicants yet for <strong>{r.position}</strong>
                    {multi && <span style={{ color: C.muted }}> ({r.company})</span>}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

function CompanySection({ company, filter, onAddPosition, onUpdateJob, onSetJobActive, onSetStatus }: { company: EmployerCompany; filter: "All" | ApplicationStatus } & EmployerDesignProps) {
  const [adding, setAdding] = useState(false);

  // With a status filter on, only show positions that have applicants with that status.
  const jobs = filter === "All" ? company.jobs : company.jobs.filter(j => j.applicants.some(a => a.status === filter));
  if (jobs.length === 0) return null;

  return (
    <section className="emp-card" style={card} aria-label={company.company}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: "0.72rem", fontWeight: 800, color: C.muted, letterSpacing: 0.8, textTransform: "uppercase" }}>Company</div>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.25rem, 3.5vw, 1.65rem)", color: C.navy, margin: "2px 0 0", wordBreak: "break-word" }}>
            {company.company}
          </h2>
          <p style={{ color: C.body, fontSize: "0.84rem", margin: "4px 0 0" }}>📍 {company.location}</p>
        </div>
        <button type="button" onClick={() => setAdding(v => !v)} style={btn(adding ? "ghost" : "green")}>
          {adding ? "Close" : "+ Add a position"}
        </button>
      </div>

      {adding && (
        <div style={{ border: `1.5px solid ${C.line}`, borderRadius: 10, padding: 16, marginBottom: 16, background: "rgba(26,29,94,0.02)" }}>
          <PositionForm
            submitLabel="Add position"
            allowPastExpiry={false}
            onSubmit={async values => {
              const res = await onAddPosition(company.company, values);
              if (res.success) setAdding(false);
              return res;
            }}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {jobs.map(j => (
          <JobCard key={j.id} job={j} filter={filter} onUpdateJob={onUpdateJob} onSetJobActive={onSetJobActive} onSetStatus={onSetStatus} />
        ))}
      </div>
    </section>
  );
}

function JobCard({ job, filter, onUpdateJob, onSetJobActive, onSetStatus }: {
  job: EmployerJob;
  filter: "All" | ApplicationStatus;
  onUpdateJob: EmployerDesignProps["onUpdateJob"];
  onSetJobActive: EmployerDesignProps["onSetJobActive"];
  onSetStatus: EmployerDesignProps["onSetStatus"];
}) {
  const [open, setOpen]       = useState(false);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy]       = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const st = STATE_STYLE[job.state];
  const filtering = filter !== "All";
  const shown = filtering ? job.applicants.filter(a => a.status === filter) : job.applicants;
  // A status filter opens the list straight away, so the matching applicants are visible without an extra click.
  const listOpen = open || filtering;
  const hired = job.applicants.filter(a => a.status === "Hired").length;
  const interviewing = job.applicants.filter(a => a.status === "Interview").length;

  const toggleActive = async () => {
    if (job.active && !window.confirm(`Deactivate "${job.position}"? It will be hidden from the public form.`)) return;
    setBusy(true);
    setError(null);
    const res = await onSetJobActive(job.id, !job.active);
    setBusy(false);
    if (!res.success) setError(res.error || "Could not update this position.");
  };

  return (
    <div style={{ border: `1.5px solid ${C.line}`, borderLeft: `5px solid ${st.color}`, borderRadius: 10, overflow: "hidden" }}>
      <div style={{ padding: "14px 16px", display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", background: "rgba(26,29,94,0.03)" }}>
        <div style={{ minWidth: 0, flex: "1 1 220px" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ color: C.navy, fontWeight: 800, fontSize: "1.05rem", wordBreak: "break-word" }}>{job.position}</span>
            <Pill text={st.text} color={st.color} bg={st.bg} />
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center", marginTop: 6 }}>
            <span style={{ color: C.body, fontSize: "0.8rem", fontWeight: 700 }}>
              {job.applicants.length} applicant{job.applicants.length !== 1 ? "s" : ""}
            </span>
            {interviewing > 0 && <Pill text={`${interviewing} Interview`} {...STATUS_STYLE.Interview} />}
            {hired > 0 && <Pill text={`${hired} Hired`} {...STATUS_STYLE.Hired} />}
            {job.expiresOn && (
              <span style={{ color: C.muted, fontSize: "0.78rem" }}>· Closes {formatExpiry(job.expiresOn)}</span>
            )}
          </div>
        </div>
        <div className="emp-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {!filtering && (
            <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} style={btn("navy")}>
              {open ? "Hide applicants" : "View applicants"}
            </button>
          )}
          <button type="button" onClick={() => setEditing(v => !v)} style={btn("ghost")}>{editing ? "Close editor" : "Edit"}</button>
          <button type="button" onClick={toggleActive} disabled={busy} style={btn(job.active ? "danger" : "green", busy)}>
            {job.active ? "Deactivate" : "Activate"}
          </button>
        </div>
      </div>

      {error && <div style={{ padding: "0 16px 12px" }}><ErrorBox message={error} /></div>}

      {editing && (
        <div style={{ padding: 16, borderTop: `1px solid ${C.line}`, background: "rgba(26,29,94,0.02)" }}>
          <PositionForm
            key={job.id}
            submitLabel="Save changes"
            allowPastExpiry
            initial={{
              position: job.position,
              minEducationRank: job.minEducationRank,
              requiredSkills: job.requiredSkills,
              description: job.description,
              expiresOn: job.expiresOn,
            }}
            onSubmit={async values => {
              const res = await onUpdateJob(job.id, values);
              if (res.success) setEditing(false);
              return res;
            }}
            onCancel={() => setEditing(false)}
          />
        </div>
      )}

      {listOpen && (
        <div style={{ borderTop: `1px solid ${C.line}`, padding: 16, display: "flex", flexDirection: "column", gap: 12, background: "#f7f8fc" }}>
          {shown.length === 0 ? (
            <p style={{ color: C.muted, fontSize: "0.88rem", margin: 0 }}>
              {job.applicants.length === 0 ? "Nobody has applied for this position yet." : `No applicants with the status "${filter}".`}
            </p>
          ) : (
            shown.map(a => <ApplicantRow key={a.email} jobId={job.id} applicant={a} onSetStatus={onSetStatus} />)
          )}
        </div>
      )}
    </div>
  );
}

// ── Events (Job Fair / LRA / SRA) ────────────────────────────────────────────

/** An upcoming open event the employer is not part of yet: choose a company and add the first position. */
function JoinEventCard({ event, companies, onJoinEvent }: {
  event: JoinableEvent;
  companies: string[];
  onJoinEvent: EmployerDesignProps["onJoinEvent"];
}) {
  const [open, setOpen]       = useState(false);
  const [company, setCompany] = useState(companies[0] ?? "");

  // Keep the choice valid if the list of companies changes after a refresh.
  const chosen = companies.includes(company) ? company : (companies[0] ?? "");

  return (
    <section className="emp-card" style={{ ...card, padding: "20px 24px", borderLeft: `5px solid ${MODULE_STYLE[event.kind].color}` }} aria-label={event.name}>
      <div style={{ display: "flex", gap: 12, flexWrap: "wrap", alignItems: "flex-start", justifyContent: "space-between" }}>
        <div style={{ minWidth: 0, flex: "1 1 260px" }}>
          <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
            <h4 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.05rem, 3vw, 1.3rem)", color: C.navy, margin: 0, wordBreak: "break-word" }}>
              {event.name}
            </h4>
            <ModulePill kind={event.kind} />
          </div>
          <dl style={{ margin: "10px 0 0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 14px", fontSize: "0.84rem" }}>
            <dt style={{ color: C.muted }}>Date</dt>
            <dd style={{ margin: 0, color: C.navy }}>{formatDay(event.date)}{event.time ? `, ${event.time}` : ""}</dd>
            <dt style={{ color: C.muted }}>Venue</dt>
            <dd style={{ margin: 0, color: C.navy, wordBreak: "break-word" }}>{event.venue || "—"}</dd>
            {event.deadline && (
              <>
                <dt style={{ color: C.muted }}>Register by</dt>
                <dd style={{ margin: 0, color: C.navy }}>{formatDay(event.deadline)}</dd>
              </>
            )}
          </dl>
        </div>
        <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} style={btn(open ? "ghost" : "green")}>
          {open ? "Close" : "Join this event"}
        </button>
      </div>

      {open && (
        <div style={{ border: `1.5px solid ${C.line}`, borderRadius: 10, padding: 16, marginTop: 16, background: "rgba(26,29,94,0.02)", display: "flex", flexDirection: "column", gap: 14 }}>
          <p style={{ color: C.body, fontSize: "0.82rem", margin: 0 }}>
            Joining <strong style={{ color: C.navy }}>{event.name}</strong> ({MODULE_STYLE[event.kind].label}). Your position will show on the public event page.
          </p>
          <div>
            <Label>Company</Label>
            {companies.length > 1 ? (
              <select value={chosen} onChange={e => setCompany(e.target.value)} style={inputStyle}>
                {companies.map(name => <option key={name} value={name}>{name}</option>)}
              </select>
            ) : (
              <div style={{ ...inputStyle, background: "rgba(26,29,94,0.04)" }}>{chosen}</div>
            )}
          </div>
          <PositionForm
            submitLabel="Join and add position"
            allowPastExpiry={false}
            showExpiry={false}
            onSubmit={values => onJoinEvent(event.kind, event.id, chosen, values)}
            onCancel={() => setOpen(false)}
          />
        </div>
      )}
    </section>
  );
}

function EventCard({ event, onAddEventPosition, onUpdateEventPosition, onRemoveEventPosition, onLoadEventRegistrants }: {
  event: EmployerEvent;
  onLoadEventRegistrants: EmployerDesignProps["onLoadEventRegistrants"];
  onAddEventPosition: EmployerDesignProps["onAddEventPosition"];
  onUpdateEventPosition: EmployerDesignProps["onUpdateEventPosition"];
  onRemoveEventPosition: EmployerDesignProps["onRemoveEventPosition"];
}) {
  const st = EVENT_STATE_STYLE[event.state];
  const totalOwn = event.companies.reduce((n, c) => n + c.positions.length, 0);
  const [viewing, setViewing] = useState(false);

  return (
    <section className="emp-card" style={{ ...card, borderLeft: `5px solid ${MODULE_STYLE[event.kind].color}` }} aria-label={event.name}>
      <div style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap" }}>
        <h3 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.15rem, 3.2vw, 1.45rem)", color: C.navy, margin: 0, wordBreak: "break-word" }}>
          {event.name}
        </h3>
        <Pill text={st.text} color={st.color} bg={st.bg} />
      </div>

      <dl style={{ margin: "12px 0 0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 14px", fontSize: "0.84rem" }}>
        <dt style={{ color: C.muted }}>Date</dt>
        <dd style={{ margin: 0, color: C.navy }}>{formatDay(event.date)}{event.time ? `, ${event.time}` : ""}</dd>
        <dt style={{ color: C.muted }}>Venue</dt>
        <dd style={{ margin: 0, color: C.navy, wordBreak: "break-word" }}>{event.venue || "—"}</dd>
        {event.deadline && (
          <>
            <dt style={{ color: C.muted }}>Register by</dt>
            <dd style={{ margin: 0, color: C.navy }}>{formatDay(event.deadline)}</dd>
          </>
        )}
        <dt style={{ color: C.muted }}>Registered</dt>
        <dd style={{ margin: 0, color: C.navy, display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <span>{event.registrants} jobseeker{event.registrants !== 1 ? "s" : ""}</span>
          {event.registrants > 0 && (
            <button type="button" onClick={() => setViewing(true)} style={{ ...btn("navy"), minHeight: 32, padding: "0 12px", fontSize: "0.78rem" }}>
              View registrants
            </button>
          )}
        </dd>
      </dl>

      {viewing && (
        <EventRegistrantsModal
          eventName={event.name}
          load={() => onLoadEventRegistrants(event.kind, event.id)}
          onClose={() => setViewing(false)}
        />
      )}

      {!event.editable && (
        <p style={{ color: C.muted, fontSize: "0.82rem", margin: "12px 0 0" }}>
          This event has already happened, so its positions can no longer be changed.
        </p>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: 14, marginTop: 16 }}>
        {event.companies.map(c => (
          <EventCompanyBlock
            key={c.company}
            event={event}
            company={c}
            canRemove={totalOwn > 1}
            onAddEventPosition={onAddEventPosition}
            onUpdateEventPosition={onUpdateEventPosition}
            onRemoveEventPosition={onRemoveEventPosition}
          />
        ))}
      </div>
    </section>
  );
}

function EventCompanyBlock({ event, company, canRemove, onAddEventPosition, onUpdateEventPosition, onRemoveEventPosition }: {
  event: EmployerEvent;
  company: EventCompany;
  canRemove: boolean;
  onAddEventPosition: EmployerDesignProps["onAddEventPosition"];
  onUpdateEventPosition: EmployerDesignProps["onUpdateEventPosition"];
  onRemoveEventPosition: EmployerDesignProps["onRemoveEventPosition"];
}) {
  const [adding, setAdding] = useState(false);

  return (
    <div style={{ border: `1.5px solid ${C.line}`, borderRadius: 10, overflow: "hidden" }}>
      <div style={{ padding: "12px 16px", display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", background: "rgba(26,29,94,0.03)" }}>
        <span style={{ color: C.navy, fontWeight: 800, wordBreak: "break-word" }}>{company.company}</span>
        {event.editable && (
          <button type="button" onClick={() => setAdding(v => !v)} style={btn(adding ? "ghost" : "green")}>
            {adding ? "Close" : "Add a position"}
          </button>
        )}
      </div>

      {adding && (
        <div style={{ padding: 16, borderTop: `1px solid ${C.line}` }}>
          <p style={{ color: C.body, fontSize: "0.82rem", margin: "0 0 12px" }}>
            New position for <strong style={{ color: C.navy }}>{event.name}</strong> ({MODULE_STYLE[event.kind].label})
          </p>
          <PositionForm
            submitLabel="Add position"
            allowPastExpiry={false}
            showExpiry={false}
            onSubmit={async values => {
              const res = await onAddEventPosition(event.kind, event.id, company.company, values);
              if (res.success) setAdding(false);
              return res;
            }}
            onCancel={() => setAdding(false)}
          />
        </div>
      )}

      {company.positions.map(p => (
        <EventPositionRow
          key={p.position}
          event={event}
          company={company.company}
          position={p}
          canRemove={canRemove}
          onUpdateEventPosition={onUpdateEventPosition}
          onRemoveEventPosition={onRemoveEventPosition}
        />
      ))}
    </div>
  );
}

function EventPositionRow({ event, company, position, canRemove, onUpdateEventPosition, onRemoveEventPosition }: {
  event: EmployerEvent;
  company: string;
  position: EventPosition;
  canRemove: boolean;
  onUpdateEventPosition: EmployerDesignProps["onUpdateEventPosition"];
  onRemoveEventPosition: EmployerDesignProps["onRemoveEventPosition"];
}) {
  const [editing, setEditing] = useState(false);
  const [busy, setBusy]       = useState(false);
  const [error, setError]     = useState<string | null>(null);

  const eduLabel = EDUCATION_LEVELS.find(l => l.rank === position.minEducationRank)?.label;

  const remove = async () => {
    if (!window.confirm(`Remove "${position.position}" from ${event.name}?`)) return;
    setBusy(true);
    setError(null);
    const res = await onRemoveEventPosition(event.kind, event.id, company, position.position);
    setBusy(false);
    if (!res.success) setError(res.error || "Could not remove this position.");
  };

  return (
    <div style={{ borderTop: `1px solid ${C.line}` }}>
      <div style={{ padding: "12px 16px", display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ minWidth: 0, flex: "1 1 220px" }}>
          <div style={{ color: C.navy, fontWeight: 700, wordBreak: "break-word" }}>{position.position}</div>
          <p style={{ color: C.body, fontSize: "0.8rem", margin: "3px 0 0", lineHeight: 1.5 }}>
            {eduLabel ? `Minimum: ${eduLabel}` : "No minimum education"}
            {position.requiredSkills.length > 0 && `. Skills: ${position.requiredSkills.join(", ")}`}
          </p>
        </div>
        {event.editable && (
          <div className="emp-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <button type="button" onClick={() => setEditing(v => !v)} style={btn("ghost")}>{editing ? "Close editor" : "Edit"}</button>
            <button
              type="button"
              onClick={remove}
              disabled={busy || !canRemove}
              title={canRemove ? undefined : "You need at least one position in this event."}
              style={btn("danger", busy || !canRemove)}
            >
              Remove
            </button>
          </div>
        )}
      </div>

      {error && <div style={{ padding: "0 16px 12px" }}><ErrorBox message={error} /></div>}

      {editing && (
        <div style={{ padding: 16, borderTop: `1px solid ${C.line}`, background: "rgba(26,29,94,0.02)" }}>
          <PositionForm
            key={position.position}
            submitLabel="Save changes"
            allowPastExpiry
            showExpiry={false}
            initial={{
              position: position.position,
              minEducationRank: position.minEducationRank,
              requiredSkills: position.requiredSkills,
              description: position.description,
              expiresOn: "",
            }}
            onSubmit={async values => {
              const res = await onUpdateEventPosition(event.kind, event.id, company, position.position, values);
              if (res.success) setEditing(false);
              return res;
            }}
            onCancel={() => setEditing(false)}
          />
        </div>
      )}
    </div>
  );
}

function ApplicantRow({ jobId, applicant, onSetStatus }: {
  jobId: string;
  applicant: EmployerApplicant;
  onSetStatus: EmployerDesignProps["onSetStatus"];
}) {
  const [status, setStatus] = useState<ApplicationStatus>(applicant.status);
  const [note, setNote]     = useState(applicant.note);
  const [saving, setSaving] = useState(false);
  const [error, setError]   = useState<string | null>(null);

  useEffect(() => { setStatus(applicant.status); setNote(applicant.note); }, [applicant.status, applicant.note]);

  const dirty = status !== applicant.status || note.trim() !== applicant.note.trim();
  const ss = STATUS_STYLE[applicant.status];
  const resumeOk = !!applicant.resumeLink && isValidGDriveLink(applicant.resumeLink);

  const save = async () => {
    if (!dirty || saving) return;
    setSaving(true);
    setError(null);
    const res = await onSetStatus(jobId, applicant.email, status, note.trim());
    setSaving(false);
    if (!res.success) setError(res.error || "Could not save. Please try again.");
  };

  return (
    <div style={{ background: "white", border: `1.5px solid ${C.line}`, borderLeft: `5px solid ${ss.color}`, borderRadius: 10, padding: 14, display: "flex", gap: 16, flexWrap: "wrap" }}>
      <div style={{ flex: "1 1 260px", minWidth: 0 }}>
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ color: C.navy, fontWeight: 800, wordBreak: "break-word" }}>{applicant.name || "Applicant"}</span>
          <Pill text={applicant.status} color={ss.color} bg={ss.bg} />
        </div>
        <dl style={{ margin: "8px 0 0", display: "grid", gridTemplateColumns: "auto 1fr", gap: "4px 12px", fontSize: "0.82rem" }}>
          <dt style={{ color: C.muted }}>Email</dt>
          <dd style={{ margin: 0, color: C.navy, wordBreak: "break-all" }}><a href={`mailto:${applicant.email}`} style={{ color: C.navy }}>{applicant.email}</a></dd>
          <dt style={{ color: C.muted }}>Contact</dt>
          <dd style={{ margin: 0, color: C.navy }}>{applicant.contact || "—"}</dd>
          <dt style={{ color: C.muted }}>Address</dt>
          <dd style={{ margin: 0, color: C.navy, wordBreak: "break-word" }}>{applicant.address || "—"}</dd>
          <dt style={{ color: C.muted }}>Education</dt>
          <dd style={{ margin: 0, color: C.navy }}>{applicant.education || "—"}</dd>
          <dt style={{ color: C.muted }}>Applied</dt>
          <dd style={{ margin: 0, color: C.navy }}>{formatDay(applicant.appliedOn)}</dd>
          <dt style={{ color: C.muted }}>Resume</dt>
          <dd style={{ margin: 0 }}>
            {resumeOk
              ? <a href={applicant.resumeLink} target="_blank" rel="noopener noreferrer" style={{ color: C.navy, fontWeight: 700 }}>Open resume</a>
              : <span style={{ color: C.muted }}>Not available</span>}
          </dd>
        </dl>
      </div>

      <div style={{ flex: "1 1 240px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10, background: "rgba(26,29,94,0.03)", borderRadius: 8, padding: 12 }}>
        <div>
          <Label>Update status</Label>
          <select value={status} onChange={e => setStatus(e.target.value as ApplicationStatus)} style={inputStyle}>
            {APPLICATION_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
          </select>
        </div>
        <div>
          <Label hint="Only you and PESO see this">Note (optional)</Label>
          <input value={note} maxLength={300} onChange={e => setNote(e.target.value)} placeholder="e.g. Interview on Monday, 10 AM" style={inputStyle} />
        </div>
        <button type="button" onClick={save} disabled={!dirty || saving} style={{ ...btn("primary", !dirty || saving), alignSelf: "flex-start" }}>
          {saving ? "Saving…" : "Save status"}
        </button>
        {error && <p style={{ color: C.red, fontSize: "0.8rem", fontWeight: 600, margin: 0 }}>{error}</p>}
      </div>
    </div>
  );
}

// ── Add / edit position form ─────────────────────────────────────────────────

function PositionForm({ initial, submitLabel, allowPastExpiry, showExpiry = true, onSubmit, onCancel }: {
  initial?: PositionValues;
  submitLabel: string;
  allowPastExpiry: boolean;
  showExpiry?: boolean;   // events have no expiry date: they end on the event date
  onSubmit: (values: PositionValues) => Promise<ActionResult>;
  onCancel: () => void;
}) {
  const [position, setPosition]   = useState(initial?.position ?? "");
  const [edu, setEdu]             = useState(initial ? String(initial.minEducationRank) : "");
  const [skills, setSkills]       = useState((initial?.requiredSkills ?? []).join("\n"));
  const [description, setDesc]    = useState(initial?.description ?? "");
  const [expiresOn, setExpiresOn] = useState(initial?.expiresOn ?? "");
  const [saving, setSaving]       = useState(false);
  const [error, setError]         = useState<string | null>(null);

  const submit = async () => {
    if (!position.trim()) { setError("Position name is required."); return; }
    if (!edu) { setError("Please choose a minimum education."); return; }
    setSaving(true);
    setError(null);
    const res = await onSubmit({
      position: position.trim(),
      minEducationRank: Number(edu),
      requiredSkills: skills.split("\n").map(s => s.trim()).filter(Boolean),
      description: description.trim(),
      expiresOn: showExpiry ? expiresOn : "",
    });
    setSaving(false);
    if (!res.success) setError(res.error || "Could not save. Please try again.");
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14 }}>
        <div>
          <Label>Position *</Label>
          <input value={position} maxLength={150} onChange={e => setPosition(e.target.value)} placeholder="e.g. Cashier" style={inputStyle} />
        </div>
        <div>
          <Label>Minimum education *</Label>
          <select value={edu} onChange={e => setEdu(e.target.value)} style={inputStyle}>
            <option value="">Select education</option>
            {EDUCATION_LEVELS.map(l => <option key={l.rank} value={l.rank}>{l.label}</option>)}
          </select>
        </div>
        {showExpiry && (
          <div>
            <Label hint="Leave blank to stay open until deactivated">Expires on</Label>
            <input type="date" value={expiresOn} min={allowPastExpiry ? undefined : todayManila()} onChange={e => setExpiresOn(e.target.value)} style={inputStyle} />
          </div>
        )}
      </div>
      <div>
        <Label hint={showExpiry ? "One per line. Applicants tick these" : "One per line"}>Required skills</Label>
        <textarea value={skills} onChange={e => setSkills(e.target.value)} placeholder={"Basic Math\nCustomer service"} style={{ ...inputStyle, minHeight: 80, resize: "vertical", lineHeight: 1.5 }} />
      </div>
      <div>
        <Label>Description (optional)</Label>
        <textarea value={description} maxLength={1000} onChange={e => setDesc(e.target.value)} placeholder="What this position involves" style={{ ...inputStyle, minHeight: 70, resize: "vertical", lineHeight: 1.5 }} />
      </div>
      {error && <ErrorBox message={error} />}
      <div className="emp-actions" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" onClick={submit} disabled={saving} style={btn("primary", saving)}>{saving ? "Saving…" : submitLabel}</button>
        <button type="button" onClick={onCancel} disabled={saving} style={btn("ghost")}>Cancel</button>
      </div>
    </div>
  );
}