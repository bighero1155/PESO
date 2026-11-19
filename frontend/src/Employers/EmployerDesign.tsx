import { useState, useEffect, useRef } from "react";
import isEmail from "validator/lib/isEmail";
import { Turnstile, type TurnstileInstance } from "@marsidev/react-turnstile";
import PesoNavbar from "../pesolanding/PesoNavbar";
import Footer from "../pages/Footer";
import { EDUCATION_LEVELS, isValidGDriveLink, todayManila, formatExpiry } from "../pesolanding/Jobs";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
  type ActionResult,
  type EmployerApplicant,
  type EmployerCompany,
  type EmployerDashboardData,
  type EmployerJob,
  type PositionValues,
} from "./Employer";

// ── Props ────────────────────────────────────────────────────────────────────

export interface EmployerDesignProps {
  signedInEmail: string | null;
  dashboard: EmployerDashboardData | null;
  loading: boolean;
  loadError: string | null;
  loginStep: "email" | "code";
  loginBusy: boolean;
  loginError: string | null;
  cooldown: number;
  onSendCode: (email: string, turnstileToken: string) => void;
  onVerifyCode: (code: string) => void;
  onBackToEmail: () => void;
  onRefresh: () => void;
  onSignOut: () => void;
  onSetStatus: (jobId: string, applicantEmail: string, status: ApplicationStatus, note: string) => Promise<ActionResult>;
  onAddPosition: (company: string, values: PositionValues) => Promise<ActionResult>;
  onUpdateJob: (jobId: string, values: PositionValues) => Promise<ActionResult>;
  onSetJobActive: (jobId: string, active: boolean) => Promise<ActionResult>;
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
          {signedIn ? <DashboardView {...props} /> : <LoginCard {...props} />}
        </div>
      </div>
      <Footer />
    </>
  );
}

// ── Login ────────────────────────────────────────────────────────────────────

function LoginCard({ loginStep, loginBusy, loginError, cooldown, onSendCode, onVerifyCode, onBackToEmail, onNavigateHome }: EmployerDesignProps) {
  const [email, setEmail]     = useState("");
  const [code, setCode]       = useState("");
  const [cfToken, setCfToken] = useState("");
  const tsRef = useRef<TurnstileInstance>(null);

  const emailValid = isEmail(email.trim());
  const canSend    = emailValid && !!cfToken && !loginBusy;

  const send = () => {
    if (!canSend) return;
    onSendCode(email.trim(), cfToken);
    setCfToken("");
    tsRef.current?.reset();
  };
  const verify = () => { if (code.length === 6 && !loginBusy) onVerifyCode(code); };

  return (
    <div className="emp-card" style={{ ...card, maxWidth: 520, margin: "0 auto" }}>
      <h1 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.5rem, 4vw, 2rem)", color: C.navy, margin: "0 0 8px" }}>
        Sign in to your employer dashboard
      </h1>
      <p style={{ color: C.body, fontSize: "0.92rem", lineHeight: 1.65, margin: "0 0 22px" }}>
        Use the email address PESO Capiz has on file for your company. We'll send a 6-digit code to it.
      </p>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <div>
          <Label>Employer email</Label>
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <input
              type="email" inputMode="email" autoCapitalize="none" autoCorrect="off"
              value={email} disabled={loginStep === "code"}
              onChange={e => setEmail(e.target.value)}
              onKeyDown={e => { if (e.key === "Enter" && loginStep === "email") send(); }}
              placeholder="hr@yourcompany.com"
              style={{ ...inputStyle, flex: "1 1 200px", minWidth: 0, opacity: loginStep === "code" ? 0.7 : 1 }}
            />
            {loginStep === "email" && (
              <button type="button" onClick={send} disabled={!canSend} style={{ ...btn("primary", !canSend), flex: "1 1 auto" }}>
                {loginBusy ? "Sending…" : "Send code"}
              </button>
            )}
          </div>
        </div>

        <div style={{ maxWidth: "100%", overflow: "hidden" }}>
          {TURNSTILE_SITE_KEY ? (
            <Turnstile ref={tsRef} siteKey={TURNSTILE_SITE_KEY} options={TURNSTILE_OPTIONS}
              onSuccess={setCfToken} onExpire={() => setCfToken("")} onError={() => setCfToken("")} />
          ) : (
            <p style={{ color: C.red, fontSize: "0.78rem", margin: 0 }}>Security check is not configured. Please contact PESO Capiz.</p>
          )}
        </div>

        {loginStep === "code" && (
          <div>
            <p style={{ color: C.body, fontSize: "0.84rem", margin: "0 0 8px" }}>
              If <strong style={{ color: C.navy }}>{email.trim()}</strong> is registered, a code is on its way. Check your inbox and spam folder.
            </p>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
              <input
                value={code} inputMode="numeric" autoComplete="one-time-code" autoFocus
                onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                onKeyDown={e => { if (e.key === "Enter") verify(); }}
                placeholder="6-digit code"
                style={{ ...inputStyle, flex: "1 1 140px", minWidth: 0, letterSpacing: 4, fontWeight: 700, textAlign: "center" }}
              />
              <button type="button" onClick={verify} disabled={code.length !== 6 || loginBusy} style={{ ...btn("navy", code.length !== 6 || loginBusy), flex: "1 1 auto" }}>
                {loginBusy ? "Verifying…" : "Verify and sign in"}
              </button>
            </div>
            <div style={{ display: "flex", gap: 16, flexWrap: "wrap", marginTop: 8 }}>
              <button type="button" onClick={send} disabled={cooldown > 0 || loginBusy || !cfToken}
                style={{ background: "none", border: "none", padding: "8px 0", fontWeight: 700, fontSize: "0.82rem", fontFamily: FONT, color: cooldown > 0 || !cfToken ? C.muted : C.red, cursor: cooldown > 0 || !cfToken ? "default" : "pointer" }}>
                {cooldown > 0 ? `Resend code in ${cooldown}s` : "Resend code"}
              </button>
              <button type="button" onClick={() => { setCode(""); onBackToEmail(); }}
                style={{ background: "none", border: "none", padding: "8px 0", fontWeight: 700, fontSize: "0.82rem", fontFamily: FONT, color: C.navy, cursor: "pointer" }}>
                Use a different email
              </button>
            </div>
          </div>
        )}

        {loginError && <ErrorBox message={loginError} />}

        <button type="button" onClick={onNavigateHome} style={{ ...btn("ghost"), alignSelf: "flex-start" }}>
          Back to home
        </button>
      </div>
    </div>
  );
}

// ── Dashboard ────────────────────────────────────────────────────────────────

function DashboardView(props: EmployerDesignProps) {
  const { dashboard, loading, loadError, onRefresh, onSignOut, onNavigateHome } = props;
  const [filter, setFilter] = useState<"All" | ApplicationStatus>("All");

  const companies = dashboard?.companies ?? [];
  const jobs = companies.flatMap(c => c.jobs);
  const applicants = jobs.flatMap(j => j.applicants);
  const count = (s: ApplicationStatus) => applicants.filter(a => a.status === s).length;

  const stats: { label: string; value: number; color: string }[] = [
    { label: "Open positions", value: jobs.filter(j => j.state === "open").length, color: C.navy },
    { label: "Applications", value: applicants.length, color: C.navy },
    { label: "New", value: count("New"), color: C.navy },
    { label: "Interview", value: count("Interview"), color: C.amberText },
    { label: "Hired", value: count("Hired"), color: C.greenText },
  ];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 20 }}>
      <div className="emp-actions" style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" onClick={onRefresh} disabled={loading} style={btn("ghost", loading)}>
          {loading ? "Refreshing…" : "Refresh"}
        </button>
        <button type="button" onClick={onSignOut} style={btn("ghost")}>Sign out</button>
        <button type="button" onClick={onNavigateHome} style={btn("ghost")}>Back to home</button>
      </div>

      {loadError && <ErrorBox message={loadError} />}

      {!dashboard && loading && <p style={{ color: C.muted, fontSize: "0.9rem" }}>Loading your positions…</p>}

      {dashboard && (
        <>
          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))", gap: 12 }}>
            {stats.map(s => (
              <div key={s.label} style={{ ...card, padding: "16px 18px", borderTop: `4px solid ${s.color}` }}>
                <div style={{ fontSize: "1.9rem", fontWeight: 900, color: s.color, lineHeight: 1 }}>{s.value}</div>
                <div style={{ fontSize: "0.78rem", color: C.body, marginTop: 6 }}>{s.label}</div>
              </div>
            ))}
          </div>

          <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
            <label htmlFor="emp-filter" style={{ fontSize: "0.84rem", fontWeight: 700, color: C.navy }}>Show applicants</label>
            <select id="emp-filter" value={filter} onChange={e => setFilter(e.target.value as "All" | ApplicationStatus)} style={{ ...inputStyle, width: "auto", minWidth: 160 }}>
              <option value="All">All statuses</option>
              {APPLICATION_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>

          {companies.length === 0 && (
            <div className="emp-card" style={card}>
              <p style={{ margin: 0, color: C.body }}>No positions are linked to this email yet.</p>
            </div>
          )}

          {companies.map(c => (
            <CompanySection key={c.company} company={c} filter={filter} {...props} />
          ))}
        </>
      )}
    </div>
  );
}

function CompanySection({ company, filter, onAddPosition, onUpdateJob, onSetJobActive, onSetStatus }: { company: EmployerCompany; filter: "All" | ApplicationStatus } & EmployerDesignProps) {
  const [adding, setAdding] = useState(false);

  return (
    <section className="emp-card" style={card} aria-label={company.company}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <div style={{ minWidth: 0 }}>
          <h2 style={{ fontFamily: "'Playfair Display', serif", fontSize: "clamp(1.25rem, 3.5vw, 1.65rem)", color: C.navy, margin: 0, wordBreak: "break-word" }}>
            {company.company}
          </h2>
          <p style={{ color: C.body, fontSize: "0.84rem", margin: "4px 0 0" }}>{company.location}</p>
        </div>
        <button type="button" onClick={() => setAdding(v => !v)} style={btn(adding ? "ghost" : "green")}>
          {adding ? "Close" : "Add a position"}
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
        {company.jobs.map(j => (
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
  const shown = filter === "All" ? job.applicants : job.applicants.filter(a => a.status === filter);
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
    <div style={{ border: `1.5px solid ${C.line}`, borderRadius: 10, overflow: "hidden" }}>
      <div style={{ padding: "14px 16px", display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between" }}>
        <div style={{ minWidth: 0, flex: "1 1 220px" }}>
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ color: C.navy, fontWeight: 800, fontSize: "1rem", wordBreak: "break-word" }}>{job.position}</span>
            <Pill text={st.text} color={st.color} bg={st.bg} />
          </div>
          <p style={{ color: C.body, fontSize: "0.8rem", margin: "4px 0 0" }}>
            {job.applicants.length} applicant{job.applicants.length !== 1 ? "s" : ""}
            {interviewing > 0 && `, ${interviewing} in interview`}
            {hired > 0 && `, ${hired} hired`}
            {job.expiresOn && `. Applications close ${formatExpiry(job.expiresOn)}`}
          </p>
        </div>
        <div className="emp-actions" style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} style={btn("navy")}>
            {open ? "Hide applicants" : "View applicants"}
          </button>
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

      {open && (
        <div style={{ borderTop: `1px solid ${C.line}`, padding: 16, display: "flex", flexDirection: "column", gap: 12 }}>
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
    <div style={{ border: `1.5px solid ${C.line}`, borderRadius: 10, padding: 14, display: "flex", gap: 16, flexWrap: "wrap" }}>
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

      <div style={{ flex: "1 1 240px", minWidth: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        <div>
          <Label>Status</Label>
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

function PositionForm({ initial, submitLabel, allowPastExpiry, onSubmit, onCancel }: {
  initial?: PositionValues;
  submitLabel: string;
  allowPastExpiry: boolean;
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
      expiresOn,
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
        <div>
          <Label hint="Leave blank to stay open until deactivated">Expires on</Label>
          <input type="date" value={expiresOn} min={allowPastExpiry ? undefined : todayManila()} onChange={e => setExpiresOn(e.target.value)} style={inputStyle} />
        </div>
      </div>
      <div>
        <Label hint="One per line. Applicants tick these">Required skills</Label>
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