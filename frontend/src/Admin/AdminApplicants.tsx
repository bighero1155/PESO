import { useCallback, useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { api, downloadApplicantsCsv, EDUCATION_LEVELS, EMPTY_FILTERS, EXPORT_PURPOSES, HIRE_STATUSES } from "./adminApi";
import type { ApplicantDetail, ApplicantInput, ApplicantRow, ApplicantsPage, ApplicationRow, Filters, HireStatus, ReferralStatus, Stats } from "./adminApi";
import { Badge, Button, COLORS, ErrorBox, Field, Modal, Panel, fmtDateTime, inputStyle, useToast } from "./adminUi";
import type { ToastFn } from "./adminUi";
import { ColumnChart, Donut, HBars, RankedList, RingGauges, StackedBar, TrendChart } from "./StatsCharts";
import { SkeletonCards, SkeletonTable } from "../components/Skeleton";

const STATUS_LABEL: Record<ReferralStatus, string> = {
  pending: "Pending",
  sent: "Sent",
  failed: "Failed",
  "no-employer": "No employer email",
};

const STATUS_COLOR: Record<ReferralStatus, string> = {
  pending: "#9a9ab0",
  sent: COLORS.green,
  failed: COLORS.red,
  "no-employer": COLORS.gold,
};

const STATUS_TONE: Record<ReferralStatus, "gray" | "green" | "red" | "amber"> = {
  pending: "gray",
  sent: "green",
  failed: "red",
  "no-employer": "amber",
};

// Employer's hiring decision (set on the employer portal)
const HIRE_TONE: Record<HireStatus, "gray" | "green" | "red" | "navy"> = {
  New: "gray",
  Interview: "navy",
  Hired: "green",
  "Not selected": "red",
};

const HIRE_COLOR: Record<HireStatus, string> = {
  New: "#9a9ab0",
  Interview: "#6b7bd6",
  Hired: COLORS.green,
  "Not selected": COLORS.red,
};

// ── Stat card ────────────────────────────────────────────────────────────────

function StatCard({ label, value, sub, accent }: { label: string; value: number | string; sub?: string; accent: string }) {
  return (
    <div
      style={{
        background: `linear-gradient(135deg, white 55%, ${accent}1f)`,
        borderRadius: 14,
        padding: "18px 20px",
        boxShadow: "0 4px 18px rgba(26,29,94,0.07)",
        borderTop: `4px solid ${accent}`,
        position: "relative",
        overflow: "hidden",
      }}
    >
      <div style={{ position: "absolute", right: -18, bottom: -18, width: 80, height: 80, borderRadius: "50%", background: `${accent}22` }} />
      <div style={{ position: "relative" }}>
        <div style={{ fontSize: "0.65rem", fontWeight: 800, letterSpacing: 2.5, textTransform: "uppercase", color: COLORS.mutedText, marginBottom: 8 }}>{label}</div>
        <div style={{ fontSize: "2.1rem", fontWeight: 900, color: COLORS.navy, lineHeight: 1 }}>{value}</div>
        {sub && <div style={{ fontSize: "0.74rem", color: COLORS.mutedText, marginTop: 6 }}>{sub}</div>}
      </div>
    </div>
  );
}

// ── Reports ──────────────────────────────────────────────────────────────────
// 12-column grid: every card in a row is the same height, and each row adds up to 12,
// so there are no holes. Narrower screens drop to 2 columns, then 1.

const pct = (n: number, d: number) => (d > 0 ? `${Math.round((n * 100) / d)}%` : "—");

const REPORT_CSS = `
  .rp-kpis { display: grid; grid-template-columns: repeat(6, minmax(0, 1fr)); gap: 14px; margin-bottom: 18px; }
  .rp-grid { display: grid; grid-template-columns: repeat(12, minmax(0, 1fr)); gap: 18px; margin-bottom: 18px; align-items: stretch; }
  .rp-4 { grid-column: span 4; } .rp-6 { grid-column: span 6; } .rp-8 { grid-column: span 8; }
  .rp-grid > * { min-width: 0; }
  @media (max-width: 1200px) {
    .rp-kpis { grid-template-columns: repeat(3, minmax(0, 1fr)); }
    .rp-8, .rp-4.rp-side { grid-column: span 12; }
    .rp-4 { grid-column: span 6; }
    .rp-4.rp-full-md { grid-column: span 12; }
  }
  @media (max-width: 760px) {
    .rp-kpis { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .rp-4, .rp-6, .rp-8 { grid-column: span 12; }
  }
`;

const fill: React.CSSProperties = { height: "100%", marginBottom: 0 };

/** New → Interview → Hired / Not selected, one row per stage with its share of all applications. */
function HiringPipeline({ counts, total }: { counts: Record<string, number>; total: number }) {
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
      {HIRE_STATUSES.map(s => {
        const n = counts[s] ?? 0;
        const w = total > 0 ? Math.max((n * 100) / total, n > 0 ? 3 : 0) : 0;
        return (
          <div key={s}>
            <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", marginBottom: 5 }}>
              <span style={{ color: COLORS.navy, fontWeight: 700 }}>{s}</span>
              <span style={{ color: COLORS.bodyText }}><strong style={{ color: COLORS.navy }}>{n}</strong> · {pct(n, total)}</span>
            </div>
            <div style={{ height: 10, borderRadius: 99, background: "#eef0f6", overflow: "hidden" }}>
              <div style={{ width: `${w}%`, height: "100%", borderRadius: 99, background: HIRE_COLOR[s] }} />
            </div>
          </div>
        );
      })}
      <p style={{ color: COLORS.mutedText, fontSize: "0.74rem", margin: 0 }}>Status set by employers on each application.</p>
    </div>
  );
}

function ReportGrid({ stats, hasFilters }: { stats: Stats; hasFilters: boolean }) {
  const hire = stats.hireStatus ?? {};
  const referred = stats.referralStatus.sent ?? 0;
  const interview = hire.Interview ?? 0;
  const hired = hire.Hired ?? 0;

  return (
    <>
      <style>{REPORT_CSS}</style>

      {/* Key numbers PESO reports on: registrations → referrals → interviews → placements */}
      <div className="rp-kpis">
        <StatCard label="Applicants" value={stats.total} sub={hasFilters ? "matching filters" : `${stats.returning} returning`} accent={COLORS.navy} />
        <StatCard label="Applications" value={stats.applications} sub="positions applied for" accent="#6b7bd6" />
        <StatCard label="Referred" value={referred} sub={`${pct(referred, stats.applications)} sent to employers`} accent={COLORS.gold} />
        <StatCard label="For interview" value={interview} sub={`${pct(interview, stats.applications)} of applications`} accent="#6b7bd6" />
        <StatCard label="Hired / placed" value={hired} sub={`${pct(hired, stats.applications)} of applications`} accent={COLORS.green} />
        <StatCard label="Placement rate" value={pct(hired, referred)} sub="hired ÷ referred" accent={COLORS.red} />
      </div>

      {/* Row 1: trend + hiring results */}
      <div className="rp-grid">
        <div className="rp-8">
          <Panel title="Applicants over time" style={fill}><TrendChart byDay={stats.byDay} /></Panel>
        </div>
        <div className="rp-4 rp-side">
          <Panel title="Hiring results" style={fill}><HiringPipeline counts={hire} total={stats.applications} /></Panel>
        </div>
      </div>

      {/* Row 2: who registered (sex / age / employment — used in DOLE reports) */}
      <div className="rp-grid">
        <div className="rp-4">
          <Panel title="Sex" style={fill}>
            <Donut entries={Object.entries(stats.byGender)} colors={[COLORS.red, COLORS.navy, COLORS.gold, "#6b7bd6"]} centerLabel="applicants" />
          </Panel>
        </div>
        <div className="rp-4">
          <Panel title="Age group" style={fill}><ColumnChart entries={Object.entries(stats.byAgeGroup)} /></Panel>
        </div>
        <div className="rp-4 rp-full-md">
          <Panel title="Employment status" style={fill}>
            <Donut entries={Object.entries(stats.byEmployment)} colors={[COLORS.navy, COLORS.gold, "#6b7bd6", COLORS.red]} centerLabel="applicants" />
          </Panel>
        </div>
      </div>

      {/* Row 3: qualifications and demand */}
      <div className="rp-grid">
        <div className="rp-6">
          <Panel title="Educational attainment" style={fill}>
            <HBars entries={Object.entries(stats.byEducation).sort((a, b) => b[1] - a[1])} />
          </Panel>
        </div>
        <div className="rp-6">
          <Panel title="Top positions applied" style={fill}>
            <RankedList entries={stats.topPositions.map((p): [string, number] => [p.label, p.count])} />
          </Panel>
        </div>
      </div>

      {/* Row 4: special sectors + referral email delivery */}
      <div className="rp-grid">
        <div className="rp-6">
          <Panel title="Special sectors" style={fill}>
            <RingGauges
              total={stats.total}
              items={[
                { label: "OFW", n: stats.ofw, color: "#6b7bd6" },
                { label: "4Ps beneficiary", n: stats.fourPs, color: COLORS.green },
                { label: "PWD", n: stats.pwd, color: COLORS.red },
              ]}
            />
          </Panel>
        </div>
        <div className="rp-6">
          <Panel title="Referral email delivery" style={fill}>
            <StackedBar
              entries={(Object.keys(STATUS_LABEL) as ReferralStatus[]).map(k => ({
                label: STATUS_LABEL[k],
                n: stats.referralStatus[k] ?? 0,
                color: STATUS_COLOR[k],
              }))}
            />
          </Panel>
        </div>
      </div>
    </>
  );
}

// ── Applicant detail ─────────────────────────────────────────────────────────

function Info({ label, value, full }: { label: string; value: string | number | null | undefined; full?: boolean }) {
  const text = value === null || value === undefined || value === "" ? "—" : String(value);
  return (
    <div style={{ gridColumn: full ? "1 / -1" : undefined, minWidth: 0 }}>
      <div style={{ fontSize: "0.63rem", fontWeight: 800, letterSpacing: 1.5, textTransform: "uppercase", color: COLORS.mutedText, marginBottom: 3 }}>{label}</div>
      <div style={{ fontSize: "0.86rem", color: COLORS.navy, wordBreak: "break-word" }}>{text}</div>
    </div>
  );
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div style={{ marginBottom: 20 }}>
      <div style={{ fontSize: "0.63rem", fontWeight: 800, letterSpacing: 2.5, textTransform: "uppercase", color: COLORS.red, paddingBottom: 6, borderBottom: "1.5px solid #f0f2f8", marginBottom: 12 }}>{title}</div>
      <div className="adm-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "12px 22px" }}>{children}</div>
    </div>
  );
}

// ── Edit form (also how an admin adds or changes a resume) ───────────────────

const GENDERS = ["Male", "Female"];
const CIVIL = ["Single", "Married", "Widowed", "Separated", "Divorced"];
const EMPLOYED_TYPES = [
  "Wage employed", "Self-employed", "Fisherman/Fisherfolk", "Vendor/Retailer", "Home-based worker",
  "Transport", "Domestic worker", "Freelancer", "Artisan/Craft worker", "Other",
];
const EMPLOYED_NEEDS_DETAIL = ["Self-employed", "Other"];
const UNEMPLOYED_ABROAD = "Terminated/Laid off (abroad)";
const UNEMPLOYED_REASONS = [
  "New entrant/Fresh graduate", "Finished contract", "Resigned", "Retired",
  "Terminated/Laid off due to calamity", "Terminated/Laid off (local)", UNEMPLOYED_ABROAD, "Others",
];
const UNEMPLOYED_NEEDS_DETAIL = [UNEMPLOYED_ABROAD, "Others"];
const LANGUAGES = ["Filipino", "English", "Hiligaynon/Ilonggo", "Cebuano", "Others"];

function toInput(a: ApplicantDetail): ApplicantInput {
  return {
    firstName: a.firstName,
    middleName: a.middleName,
    lastName: a.lastName,
    email: a.email,
    contact: a.contact,
    address: a.address,
    birthday: (a.birthday ?? "").slice(0, 10),
    gender: a.gender,
    civilStatus: a.civilStatus,
    hasDisability: a.hasDisability,
    disabilityDetails: a.disabilityDetails ?? "",
    employmentStatus: a.employmentStatus,
    employmentType: a.employmentType ?? "",
    employmentTypeDetail: a.employmentTypeDetail ?? "",
    monthsLookingForWork: a.monthsLookingForWork === null || a.monthsLookingForWork === undefined ? "" : String(a.monthsLookingForWork),
    unemployedReason: a.unemployedReason ?? "",
    unemployedReasonDetail: a.unemployedReasonDetail ?? "",
    ofwStatus: a.ofwStatus,
    fourPsBeneficiary: a.fourPsBeneficiary,
    educationalAttainment: a.education,
    school: a.school,
    degree: a.degree,
    preferredOccupation: a.preferredOccupation,
    preferredWorkLocation: a.preferredWorkLocation,
    languages: [...a.languages],
    otherLanguage: a.otherLanguage ?? "",
    skills: [...a.skills],
    resumeLink: a.resumeLink ?? "",
  };
}

function ApplicantEditForm({
  applicant,
  focusResume,
  onCancel,
  onSaved,
  toast,
}: {
  applicant: ApplicantDetail;
  focusResume: boolean;
  onCancel: () => void;
  onSaved: () => void;
  toast: ToastFn;
}) {
  const [f, setF] = useState<ApplicantInput>(() => toInput(applicant));
  const [skillsText, setSkillsText] = useState(() => applicant.skills.join(", "));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<ApplicantInput>) => setF(prev => ({ ...prev, ...p }));
  const up = (v: string) => v.toUpperCase();

  const employed = f.employmentStatus === "Employed";
  const unemployed = f.employmentStatus === "Unemployed";

  const toggleLang = (l: string) =>
    set({ languages: f.languages.includes(l) ? f.languages.filter(x => x !== l) : [...f.languages, l] });

  const save = async () => {
    setError(null);
    setBusy(true);
    try {
      await api.updateApplicant(applicant.id, {
        ...f,
        disabilityDetails: f.hasDisability === "Yes" ? f.disabilityDetails : "",
        otherLanguage: f.languages.includes("Others") ? f.otherLanguage : "",
        skills: skillsText.split(",").map(s => s.trim()).filter(Boolean),
        resumeLink: f.resumeLink.trim(),
      });
      toast("Applicant updated.");
      onSaved();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  const grid = { gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "14px 18px" } as const;
  const heading = (title: string) => (
    <div style={{ fontSize: "0.63rem", fontWeight: 800, letterSpacing: 2.5, textTransform: "uppercase", color: COLORS.red, padding: "6px 0", borderBottom: "1.5px solid #f0f2f8", margin: "20px 0 12px" }}>{title}</div>
  );

  return (
    <>
      {heading("Resume")}
      <Field label="Resume link (Google Drive)">
        <input
          autoFocus={focusResume}
          style={inputStyle}
          value={f.resumeLink}
          maxLength={500}
          onChange={e => set({ resumeLink: e.target.value })}
          placeholder="https://drive.google.com/… (leave empty for no resume)"
        />
      </Field>

      {heading("Contact")}
      <div className="adm-grid" style={grid}>
        <Field label="First name" required><input style={inputStyle} value={f.firstName} maxLength={60} onChange={e => set({ firstName: up(e.target.value) })} /></Field>
        <Field label="Middle name" required><input style={inputStyle} value={f.middleName} maxLength={60} onChange={e => set({ middleName: up(e.target.value) })} /></Field>
        <Field label="Last name" required><input style={inputStyle} value={f.lastName} maxLength={60} onChange={e => set({ lastName: up(e.target.value) })} /></Field>
        <Field label="Email" required><input style={inputStyle} type="email" value={f.email} maxLength={200} onChange={e => set({ email: e.target.value })} /></Field>
        <Field label="Contact number" required><input style={inputStyle} value={f.contact} maxLength={30} onChange={e => set({ contact: e.target.value })} /></Field>
        <div style={{ gridColumn: "1 / -1" }}>
          <Field label="Address" required><input style={inputStyle} value={f.address} maxLength={300} onChange={e => set({ address: up(e.target.value) })} /></Field>
        </div>
      </div>
      <p style={{ margin: "6px 0 0", fontSize: "0.74rem", color: COLORS.mutedText }}>
        Changing the email changes how this person signs in to verify themselves. Only do it when they ask.
      </p>

      {heading("Personal profile")}
      <div className="adm-grid" style={grid}>
        <Field label="Birthday" required><input style={inputStyle} type="date" value={f.birthday} onChange={e => set({ birthday: e.target.value })} /></Field>
        <Field label="Sex" required>
          <select style={inputStyle} value={f.gender} onChange={e => set({ gender: e.target.value })}>
            <option value="">Select…</option>
            {GENDERS.map(g => <option key={g} value={g}>{g}</option>)}
          </select>
        </Field>
        <Field label="Civil status" required>
          <select style={inputStyle} value={f.civilStatus} onChange={e => set({ civilStatus: e.target.value })}>
            <option value="">Select…</option>
            {CIVIL.map(c => <option key={c} value={c}>{c}</option>)}
          </select>
        </Field>
        <Field label="Disability" required>
          <select style={inputStyle} value={f.hasDisability} onChange={e => set({ hasDisability: e.target.value })}>
            <option value="">Select…</option>
            <option value="None">None</option>
            <option value="Yes">Yes</option>
          </select>
        </Field>
        {f.hasDisability === "Yes" && (
          <Field label="Disability details">
            <input style={inputStyle} value={f.disabilityDetails} maxLength={300} onChange={e => set({ disabilityDetails: up(e.target.value) })} />
          </Field>
        )}
        <Field label="OFW" required>
          <select style={inputStyle} value={f.ofwStatus} onChange={e => set({ ofwStatus: e.target.value })}>
            <option value="">Select…</option>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </Field>
        <Field label="4Ps beneficiary" required>
          <select style={inputStyle} value={f.fourPsBeneficiary} onChange={e => set({ fourPsBeneficiary: e.target.value })}>
            <option value="">Select…</option>
            <option value="Yes">Yes</option>
            <option value="No">No</option>
          </select>
        </Field>
      </div>
      <div style={{ marginTop: 14 }}>
        <div style={{ fontSize: "0.74rem", fontWeight: 700, color: COLORS.navy, marginBottom: 6 }}>Languages *</div>
        <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
          {LANGUAGES.map(l => (
            <label key={l} style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "0.84rem", color: COLORS.navy, cursor: "pointer" }}>
              <input type="checkbox" checked={f.languages.includes(l)} onChange={() => toggleLang(l)} /> {l}
            </label>
          ))}
        </div>
        {f.languages.includes("Others") && (
          <input style={{ ...inputStyle, marginTop: 8 }} value={f.otherLanguage} maxLength={40} onChange={e => set({ otherLanguage: up(e.target.value) })} placeholder="Other language(s)" />
        )}
      </div>

      {heading("Employment")}
      <div className="adm-grid" style={grid}>
        <Field label="Status" required>
          <select style={inputStyle} value={f.employmentStatus} onChange={e => set({ employmentStatus: e.target.value })}>
            <option value="">Select…</option>
            <option value="Employed">Employed</option>
            <option value="Unemployed">Unemployed</option>
          </select>
        </Field>
        {employed && (
          <Field label="Type of employment" required>
            <select style={inputStyle} value={f.employmentType} onChange={e => set({ employmentType: e.target.value })}>
              <option value="">Select…</option>
              {EMPLOYED_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>
          </Field>
        )}
        {employed && EMPLOYED_NEEDS_DETAIL.includes(f.employmentType) && (
          <Field label="Details" required>
            <input style={inputStyle} value={f.employmentTypeDetail} maxLength={1000} onChange={e => set({ employmentTypeDetail: up(e.target.value) })} />
          </Field>
        )}
        {unemployed && (
          <Field label="Months looking for work" required>
            <input style={inputStyle} inputMode="numeric" value={f.monthsLookingForWork} maxLength={3} onChange={e => set({ monthsLookingForWork: e.target.value.replace(/\D/g, "") })} />
          </Field>
        )}
        {unemployed && (
          <Field label="Reason" required>
            <select style={inputStyle} value={f.unemployedReason} onChange={e => set({ unemployedReason: e.target.value })}>
              <option value="">Select…</option>
              {UNEMPLOYED_REASONS.map(r => <option key={r} value={r}>{r}</option>)}
            </select>
          </Field>
        )}
        {unemployed && UNEMPLOYED_NEEDS_DETAIL.includes(f.unemployedReason) && (
          <Field label={f.unemployedReason === UNEMPLOYED_ABROAD ? "Country" : "Reason details"} required>
            <input style={inputStyle} value={f.unemployedReasonDetail} maxLength={1000} onChange={e => set({ unemployedReasonDetail: up(e.target.value) })} />
          </Field>
        )}
      </div>

      {heading("Education & preferences")}
      <div className="adm-grid" style={grid}>
        <Field label="Educational attainment" required>
          <select style={inputStyle} value={f.educationalAttainment} onChange={e => set({ educationalAttainment: e.target.value })}>
            <option value="">Select…</option>
            {EDUCATION_LEVELS.map(l => <option key={l.rank} value={l.label}>{l.label}</option>)}
          </select>
        </Field>
        <Field label="School" required><input style={inputStyle} value={f.school} maxLength={150} onChange={e => set({ school: up(e.target.value) })} /></Field>
        <Field label="Degree / course" required><input style={inputStyle} value={f.degree} maxLength={150} onChange={e => set({ degree: up(e.target.value) })} /></Field>
        <Field label="Preferred occupation" required><input style={inputStyle} value={f.preferredOccupation} maxLength={300} onChange={e => set({ preferredOccupation: up(e.target.value) })} /></Field>
        <Field label="Preferred work location" required><input style={inputStyle} value={f.preferredWorkLocation} maxLength={200} onChange={e => set({ preferredWorkLocation: up(e.target.value) })} /></Field>
        <div style={{ gridColumn: "1 / -1" }}>
          <Field label="Skills (comma-separated)">
            <input style={inputStyle} value={skillsText} onChange={e => setSkillsText(e.target.value)} placeholder="e.g. Customer service, MS Excel" />
          </Field>
        </div>
      </div>

      {error && <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.84rem", margin: "16px 0 0" }}>{error}</p>}

      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
        <Button kind="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button kind="navy" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save changes"}</Button>
      </div>
    </>
  );
}

/**
 * Permanent deletion. The admin must type DELETE, so one stray click can't remove a person.
 * The server also removes their job applications and event registrations.
 */
function DeleteApplicantDialog({ applicant, onCancel, onDeleted }: {
  applicant: ApplicantDetail;
  onCancel: () => void;
  onDeleted: () => void;
}) {
  const [typed, setTyped] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const ready = typed.trim().toUpperCase() === "DELETE";

  const run = async () => {
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      await api.deleteApplicant(applicant.id);
      onDeleted();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Delete applicant permanently?" width={480} onClose={() => { if (!busy) onCancel(); }}>
      <p style={{ color: COLORS.bodyText, lineHeight: 1.6, margin: "0 0 10px" }}>
        This removes <strong style={{ color: COLORS.navy }}>{applicant.name}</strong> ({applicant.email}) from the database
        for good, together with:
      </p>
      <ul style={{ color: COLORS.bodyText, margin: "0 0 12px", paddingLeft: 20, lineHeight: 1.7, fontSize: "0.9rem" }}>
        <li>{applicant.applications.length} job application{applicant.applications.length === 1 ? "" : "s"} (employers will no longer see them)</li>
        <li>all of their Job Fair, LRA and SRA registrations</li>
      </ul>
      <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.88rem", margin: "0 0 14px" }}>This cannot be undone.</p>

      <Field label='Type "DELETE" to confirm'>
        <input
          data-keep-case
          style={inputStyle}
          value={typed}
          autoFocus
          onChange={e => setTyped(e.target.value)}
          onKeyDown={e => { if (e.key === "Enter") void run(); }}
          placeholder="DELETE"
        />
      </Field>

      {error && <div style={{ marginTop: 12 }}><ErrorBox message={error} /></div>}

      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
        <Button kind="ghost" disabled={busy} onClick={onCancel}>Cancel</Button>
        <Button kind="danger" disabled={!ready || busy} onClick={() => void run()}>
          {busy ? "Deleting…" : "Delete permanently"}
        </Button>
      </div>
    </Modal>
  );
}

function ApplicantDetailModal({
  id,
  onClose,
  onChanged,
  toast,
}: {
  id: number;
  onClose: () => void;
  onChanged: () => void;
  toast: ToastFn;
}) {
  const [a, setA] = useState<ApplicantDetail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [retrying, setRetrying] = useState<number | null>(null);
  const [editing, setEditing] = useState<"profile" | "resume" | null>(null);
  const [deleting, setDeleting] = useState(false);

  const load = useCallback(async () => {
    try {
      const res = await api.applicant(id);
      setA(res.applicant);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  const retry = async (app: ApplicationRow) => {
    setRetrying(app.id);
    try {
      await api.retryReferral(app.id);
      toast(`The email was sent to the employer for ${app.position}.`);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setRetrying(null);
      await load();
      onChanged();
    }
  };

  const unemployed = a?.employmentStatus === "Unemployed";

  return (
    <Modal title={a?.name ?? "Applicant"} subtitle={a?.email} width={820} onClose={onClose}>
      {error && <ErrorBox message={error} />}
      {!a && !error && <SkeletonCards count={2} lines={4} />}

      {a && editing && (
        <ApplicantEditForm
          applicant={a}
          focusResume={editing === "resume"}
          onCancel={() => setEditing(null)}
          onSaved={() => { setEditing(null); void load(); onChanged(); }}
          toast={toast}
        />
      )}

      {a && !editing && (
        <>
          <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, marginBottom: 12, flexWrap: "wrap" }}>
            <Button kind="navy" small onClick={() => setEditing("profile")}>Edit applicant</Button>
            <Button kind="ghost" small onClick={() => setDeleting(true)} style={{ color: COLORS.red, borderColor: "rgba(192,21,26,0.35)" }}>
              Delete permanently
            </Button>
          </div>

          {deleting && (
            <DeleteApplicantDialog
              applicant={a}
              onCancel={() => setDeleting(false)}
              onDeleted={() => {
                toast(`${a.name} was permanently deleted.`);
                setDeleting(false);
                onClose();
                onChanged();
              }}
            />
          )}

          <Section title="Contact">
            <Info label="Email" value={a.email} />
            <Info label="Contact number" value={a.contact} />
            <Info label="Address" value={a.address} full />
          </Section>

          <Section title="Personal profile">
            <Info label="Birthday" value={a.birthday} />
            <Info label="Sex" value={a.gender} />
            <Info label="Civil status" value={a.civilStatus} />
            <Info label="Disability" value={a.hasDisability === "Yes" ? `Yes${a.disabilityDetails ? ` — ${a.disabilityDetails}` : ""}` : a.hasDisability} />
            <Info label="OFW" value={a.ofwStatus} />
            <Info label="4Ps beneficiary" value={a.fourPsBeneficiary} />
            <Info label="Languages" value={[...a.languages, a.otherLanguage ? `(${a.otherLanguage})` : ""].filter(Boolean).join(", ")} full />
          </Section>

          <Section title="Employment">
            <Info label="Status" value={a.employmentStatus} />
            {unemployed ? (
              <>
                <Info label="Months looking for work" value={a.monthsLookingForWork} />
                <Info label="Reason" value={a.unemployedReason} />
                <Info label="Reason details" value={a.unemployedReasonDetail} />
              </>
            ) : (
              <>
                <Info label="Type of employment" value={a.employmentType} />
                <Info label="Details" value={a.employmentTypeDetail} />
              </>
            )}
          </Section>

          <Section title="Education & preferences">
            <Info label="Educational attainment" value={a.education} />
            <Info label="School" value={a.school} />
            <Info label="Degree / course" value={a.degree} />
            <Info label="Preferred occupation" value={a.preferredOccupation} />
            <Info label="Preferred work location" value={a.preferredWorkLocation} />
            <Info label="Skills" value={a.skills.join(", ")} full />
          </Section>

          <Section title="Resume & consent">
            <div style={{ gridColumn: "1 / -1" }}>
              {a.resumeLink ? (
                <a href={a.resumeLink} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.red, fontWeight: 700, wordBreak: "break-all", fontSize: "0.86rem" }}>
                  {a.resumeLink}
                </a>
              ) : (
                <span style={{ color: COLORS.mutedText }}>Not provided</span>
              )}
              <div style={{ marginTop: 10 }}>
                <Button kind="ghost" small onClick={() => setEditing("resume")}>
                  {a.resumeLink ? "Change resume link" : "Add resume link"}
                </Button>
              </div>
            </div>
            <Info label="Submitted" value={fmtDateTime(a.submittedAt)} />
            <Info label="Consent given" value={fmtDateTime(a.consentGivenAt)} />
          </Section>

          <div style={{ fontSize: "0.63rem", fontWeight: 800, letterSpacing: 2.5, textTransform: "uppercase", color: COLORS.red, paddingBottom: 6, borderBottom: "1.5px solid #f0f2f8", marginBottom: 10 }}>
            Applications
          </div>
          {a.applications.map(app => (
            <div key={app.id} style={{ border: "1.5px solid rgba(26,29,94,0.1)", borderRadius: 10, padding: "12px 14px", marginBottom: 10 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: 700, color: COLORS.navy, fontSize: "0.9rem" }}>{app.position}</div>
                  <div style={{ color: COLORS.bodyText, fontSize: "0.8rem" }}>{app.company} · applied {fmtDateTime(app.appliedAt)}</div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <Badge tone={HIRE_TONE[app.hireStatus]} title="Hiring status set by the employer">{app.hireStatus}</Badge>
                  <Badge tone={STATUS_TONE[app.status]} title="Referral email to the employer">Email: {STATUS_LABEL[app.status]}</Badge>
                  {(app.status === "failed" || app.status === "no-employer") && (
                    <Button kind="navy" small disabled={retrying === app.id} onClick={() => void retry(app)}>
                      {retrying === app.id ? "Sending…" : "Retry email"}
                    </Button>
                  )}
                </div>
              </div>
              {app.status === "failed" && app.error && (
                <p style={{ margin: "8px 0 0", color: COLORS.red, fontSize: "0.76rem", wordBreak: "break-word" }}>{app.error}</p>
              )}
              {app.status === "no-employer" && (
                <p style={{ margin: "8px 0 0", color: COLORS.amberText, fontSize: "0.76rem" }}>
                  This job has no valid employer email. Edit the job, add one, then retry.
                </p>
              )}
              {app.status === "sent" && app.referredAt && (
                <p style={{ margin: "8px 0 0", color: COLORS.greenText, fontSize: "0.76rem" }}>Sent to the employer on {fmtDateTime(app.referredAt)}.</p>
              )}
              {app.hireUpdatedAt && (
                <p style={{ margin: "8px 0 0", color: COLORS.bodyText, fontSize: "0.76rem" }}>
                  Marked <strong>{app.hireStatus}</strong> on {fmtDateTime(app.hireUpdatedAt)}
                  {app.hireUpdatedBy ? ` by ${app.hireUpdatedBy}` : ""}.
                </p>
              )}
              {app.employerNote && (
                <p style={{ margin: "6px 0 0", padding: "8px 10px", background: "#f6f7fb", borderRadius: 8, color: COLORS.navy, fontSize: "0.78rem", wordBreak: "break-word" }}>
                  <strong>Employer note:</strong> {app.employerNote}
                </p>
              )}
            </div>
          ))}
          {a.applications.length === 0 && (
            <p style={{ color: COLORS.mutedText, fontSize: "0.82rem", margin: "0 0 14px" }}>No Job Matching applications.</p>
          )}

          <div style={{ fontSize: "0.63rem", fontWeight: 800, letterSpacing: 2.5, textTransform: "uppercase", color: COLORS.red, paddingBottom: 6, borderBottom: "1.5px solid #f0f2f8", margin: "18px 0 10px" }}>
            Event registrations (Job Fair · LRA · SRA)
          </div>
          {a.registrations.length === 0 && (
            <p style={{ color: COLORS.mutedText, fontSize: "0.82rem", margin: 0 }}>No event registrations.</p>
          )}
          {a.registrations.map(r => (
            <div key={r.id} style={{ border: "1.5px solid rgba(26,29,94,0.1)", borderRadius: 10, padding: "12px 14px", marginBottom: 10, opacity: r.past ? 0.75 : 1 }}>
              <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <Badge tone={KIND_TONE[r.kind]}>{r.kindLabel}</Badge>
                <span style={{ fontWeight: 700, color: COLORS.navy, fontSize: "0.9rem" }}>{r.eventName}</span>
                {r.past && <Badge tone="gray">Past event</Badge>}
              </div>
              <div style={{ color: COLORS.bodyText, fontSize: "0.78rem", margin: "4px 0 8px" }}>
                Event date {r.eventDate ?? "—"} · registered {fmtDateTime(r.registeredAt)}
              </div>
              {r.positions.length === 0 ? (
                <span style={{ color: COLORS.mutedText, fontSize: "0.8rem" }}>Registered – no position chosen</span>
              ) : (
                r.positions.map((p, i) => (
                  <div key={i} style={{ fontSize: "0.82rem", color: COLORS.navy, padding: "3px 0" }}>
                    <strong>{p.position}</strong> <span style={{ color: COLORS.bodyText }}>– {p.company}</span>
                  </div>
                ))
              )}
            </div>
          ))}
        </>
      )}
    </Modal>
  );
}

// ── "Positions applied" cell: one label per source, each opens like a dropdown ──

const KIND_TONE = { fair: "red", lra: "green", sra: "amber" } as const;

/** "2026-12-30" -> "Dec 30" (adds the year when it isn't this year). */
function shortDate(iso: string | null): string {
  if (!iso) return "";
  const [y, m, d] = iso.split("-").map(Number);
  const month = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][m - 1] ?? "";
  return y === new Date().getFullYear() ? `${month} ${d}` : `${month} ${d}, ${y}`;
}

/** Keeps a label badge on one line inside the narrow cell. */
const Tag = ({ children }: { children: ReactNode }) => <span style={{ flexShrink: 0, whiteSpace: "nowrap" }}>{children}</span>;

function PositionsCell({ a }: { a: ApplicantRow }) {
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const toggle = (key: string) => setOpen(o => ({ ...o, [key]: !o[key] }));

  if (a.applications.length === 0 && a.registrations.length === 0) {
    return <span style={{ color: COLORS.mutedText }}>—</span>;
  }

  const failed = a.applications.some(x => x.status === "failed" || x.status === "no-employer");

  const header = (key: string, label: ReactNode, count: string, title?: string, faded?: boolean) => (
    <button
      type="button"
      onClick={() => toggle(key)}
      aria-expanded={!!open[key]}
      title={title}
      style={{ display: "flex", alignItems: "center", gap: 6, width: "100%", background: open[key] ? "#f6f7fb" : "transparent", border: "1px solid rgba(26,29,94,0.1)", borderRadius: 8, padding: "5px 8px", cursor: "pointer", textAlign: "left", fontFamily: "inherit", opacity: faded ? 0.7 : 1 }}
    >
      {label}
      <span style={{ marginLeft: "auto", color: COLORS.mutedText, fontSize: "0.72rem", whiteSpace: "nowrap" }}>{count}</span>
      <span style={{ color: COLORS.navy, fontSize: "0.6rem", transform: open[key] ? "rotate(180deg)" : "none", transition: "transform .15s" }}>▼</span>
    </button>
  );

  const plural = (n: number) => `${n} position${n === 1 ? "" : "s"}`;

  return (
    <div style={{ display: "grid", gap: 5 }}>
      {a.applications.length > 0 && (
        <div>
          {header(
            "jobs",
            <>
              <Tag><Badge tone="navy">Job Matching</Badge></Tag>
              {failed && <span style={{ color: COLORS.red, fontSize: "0.68rem", fontWeight: 700 }}>Email failed</span>}
            </>,
            plural(a.applications.length),
          )}
          {open.jobs && (
            <div style={{ padding: "6px 4px 2px 10px" }}>
              {a.applications.map(app => (
                <div key={app.id} title={`${app.company} — referral email: ${STATUS_LABEL[app.status]}`} style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
                  <span style={{ fontSize: "0.8rem", color: COLORS.navy, fontWeight: 600 }}>{app.position}</span>
                  <Badge tone={HIRE_TONE[app.hireStatus]}>{app.hireStatus}</Badge>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {a.registrations.map(r => {
        const key = `r${r.id}`;
        return (
          <div key={key}>
            {header(
              key,
              <>
                <Tag><Badge tone={KIND_TONE[r.kind]}>{r.kindLabel}</Badge></Tag>
                <span style={{ fontSize: "0.72rem", color: COLORS.bodyText, whiteSpace: "nowrap" }}>
                  {shortDate(r.eventDate)}
                </span>
              </>,
              r.positions.length ? plural(r.positions.length) : "no position",
              `${r.eventName}${r.past ? " (past event)" : ""}`,
              r.past,
            )}
            {open[key] && (
              <div style={{ padding: "6px 4px 2px 10px" }}>
                <div style={{ fontSize: "0.74rem", color: COLORS.bodyText, marginBottom: 4 }}>{r.eventName}{r.past ? " · past event" : ""}</div>
                {r.positions.length === 0 ? (
                  <span style={{ fontSize: "0.78rem", color: COLORS.mutedText }}>Registered – no position chosen</span>
                ) : (
                  r.positions.map((p, i) => (
                    <div key={i} style={{ display: "flex", alignItems: "center", gap: 6, flexWrap: "wrap", marginBottom: 4 }}>
                      <span style={{ fontSize: "0.8rem", color: COLORS.navy, fontWeight: 600 }}>{p.position}</span>
                      <Badge tone="gray" title={p.company}>Registered</Badge>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

// ── CSV export dialog ────────────────────────────────────────────────────────

function ExportDialog({
  count,
  filters,
  onClose,
  toast,
}: {
  count: number;
  filters: Filters;
  onClose: () => void;
  toast: ToastFn;
}) {
  const [purpose, setPurpose] = useState("");
  const [other, setOther] = useState("");
  const [ack, setAck] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const ready = !!purpose && (purpose !== "Other" || other.trim() !== "") && ack;

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      await downloadApplicantsCsv(filters, purpose, other.trim());
      toast("CSV downloaded.");
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal title="Download applicant data" subtitle="This file contains personal information" width={500} onClose={onClose}>
      <p style={{ margin: "0 0 14px", color: COLORS.navy, fontSize: "0.9rem" }}>
        <strong>{count} record{count === 1 ? "" : "s"}</strong> matching the current filters (all dates in range).
      </p>
      <div style={{ background: "#fff8e1", borderLeft: "4px solid #f5c842", borderRadius: 4, padding: "11px 14px", fontSize: "0.78rem", color: "#5a4a00", lineHeight: 1.5, marginBottom: 16 }}>
        The file includes names, contact details, birthdays, disability and 4Ps information. Use it only for official PESO
        purposes and keep it secure under the Data Privacy Act (R.A. 10173). Each download is recorded in the audit log.
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
        <Field label="Purpose of this download" required>
          <select style={inputStyle} value={purpose} onChange={e => setPurpose(e.target.value)}>
            <option value="">Select a purpose…</option>
            {EXPORT_PURPOSES.map(p => <option key={p} value={p}>{p}</option>)}
          </select>
        </Field>
        {purpose === "Other" && (
          <Field label="Please specify" required>
            <input style={inputStyle} value={other} maxLength={100} onChange={e => setOther(e.target.value)} placeholder="e.g. Request from the Mayor's Office" />
          </Field>
        )}
        <label style={{ display: "flex", gap: 10, alignItems: "flex-start", fontSize: "0.8rem", color: COLORS.navy, lineHeight: 1.45, cursor: "pointer" }}>
          <input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} style={{ marginTop: 3 }} />
          I understand this file contains personal data and I will handle it responsibly.
        </label>
      </div>

      {error && <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.84rem", margin: "14px 0 0" }}>{error}</p>}

      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind="success" disabled={!ready || busy} onClick={() => void go()}>
          {busy ? "Preparing…" : "Download CSV"}
        </Button>
      </div>
    </Modal>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function AdminApplicants() {
  const { node: toastNode, show } = useToast();

  const [draft, setDraft] = useState<Filters>(EMPTY_FILTERS);
  const [applied, setApplied] = useState<Filters>(EMPTY_FILTERS);
  const [page, setPage] = useState(1);

  const [data, setData] = useState<ApplicantsPage | null>(null);
  const [stats, setStats] = useState<Stats | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [statsError, setStatsError] = useState<string | null>(null);

  const [viewId, setViewId] = useState<number | null>(null);
  const [exporting, setExporting] = useState(false);

  const listReq = useRef(0);
  const statsReq = useRef(0);

  const loadList = useCallback(async () => {
    const id = ++listReq.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.applicants(applied, page);
      if (id === listReq.current) setData(res);
    } catch (e) {
      if (id === listReq.current) setError((e as Error).message);
    } finally {
      if (id === listReq.current) setLoading(false);
    }
  }, [applied, page]);

  const loadStats = useCallback(async () => {
    const id = ++statsReq.current;
    setStatsError(null);
    try {
      const res = await api.stats(applied);
      if (id === statsReq.current) setStats(res.stats);
    } catch (e) {
      if (id === statsReq.current) setStatsError((e as Error).message);
    }
  }, [applied]);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    void loadStats();
  }, [loadStats]);

  const applyFilters = () => {
    setPage(1);
    setApplied({ ...draft });
  };

  const clearFilters = () => {
    setDraft(EMPTY_FILTERS);
    setApplied(EMPTY_FILTERS);
    setPage(1);
  };

  const refresh = () => {
    void loadList();
    void loadStats();
  };

  const set = (patch: Partial<Filters>) => setDraft(prev => ({ ...prev, ...patch }));
  const hasFilters = Object.values(applied).some(v => v !== "");
  const total = data?.total ?? 0;

  return (
    <>
      {toastNode}

      {/* Stats */}
      {statsError && <ErrorBox message={statsError} onRetry={() => void loadStats()} />}
      {stats && (
        <>
          <ReportGrid stats={stats} hasFilters={hasFilters} />
        </>
      )}

      {/* Filters + table */}
      <Panel
        title="Applicant records"
        actions={
          <Button kind="success" disabled={!total} onClick={() => setExporting(true)}>
            Download CSV
          </Button>
        }
      >
        <div className="adm-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", alignItems: "end" }}>
          <Field label="Search">
            <input
              style={inputStyle}
              value={draft.search}
              onChange={e => set({ search: e.target.value })}
              onKeyDown={e => { if (e.key === "Enter") applyFilters(); }}
              placeholder="Name, email, position…"
            />
          </Field>
          <Field label="Education">
            <select style={inputStyle} value={draft.education} onChange={e => set({ education: e.target.value })}>
              <option value="">All</option>
              {EDUCATION_LEVELS.map(l => <option key={l.rank} value={l.rank}>{l.label}</option>)}
            </select>
          </Field>
          <Field label="Employment">
            <select style={inputStyle} value={draft.employment} onChange={e => set({ employment: e.target.value })}>
              <option value="">All</option>
              <option value="Employed">Employed</option>
              <option value="Unemployed">Unemployed</option>
            </select>
          </Field>
          <Field label="Referral email">
            <select style={inputStyle} value={draft.referral_status} onChange={e => set({ referral_status: e.target.value })}>
              <option value="">All</option>
              {(Object.keys(STATUS_LABEL) as ReferralStatus[]).map(s => <option key={s} value={s}>{STATUS_LABEL[s]}</option>)}
            </select>
          </Field>
          <Field label="Hiring status">
            <select style={inputStyle} value={draft.hire_status} onChange={e => set({ hire_status: e.target.value })}>
              <option value="">All</option>
              {HIRE_STATUSES.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
          </Field>
          <Field label="Applied through">
            <select style={inputStyle} value={draft.source} onChange={e => set({ source: e.target.value })}>
              <option value="">All</option>
              <option value="jobs">Job Matching</option>
              <option value="fair">Job Fair</option>
              <option value="lra">LRA</option>
              <option value="sra">SRA</option>
            </select>
          </Field>
          <Field label="From">
            <input style={inputStyle} type="date" value={draft.from} onChange={e => set({ from: e.target.value })} />
          </Field>
          <Field label="To">
            <input style={inputStyle} type="date" value={draft.to} onChange={e => set({ to: e.target.value })} />
          </Field>
        </div>
        <div style={{ display: "flex", gap: 10, marginTop: 14, alignItems: "center", flexWrap: "wrap" }}>
          <Button kind="navy" onClick={applyFilters}>Apply filters</Button>
          {hasFilters && <Button kind="ghost" onClick={clearFilters}>Clear</Button>}
          <span style={{ color: COLORS.mutedText, fontSize: "0.8rem" }}>
            {loading ? "Loading…" : `${total} record${total === 1 ? "" : "s"}`}
          </span>
        </div>
      </Panel>

      {error && <ErrorBox message={error} onRetry={() => void loadList()} />}

      <Panel pad={false}>
        <div style={{ overflowX: "auto" }}>
          <table className="adm-table">
            <thead>
              <tr>
                <th>Submitted</th>
                <th>Name</th>
                <th>Email</th>
                <th>Contact</th>
                <th>Education</th>
                <th>Employment</th>
                <th>Positions applied</th>
                <th>Resume</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data?.applicants.map(a => (
                <tr key={a.id}>
                  <td style={{ whiteSpace: "nowrap" }}>{fmtDateTime(a.submittedAt)}</td>
                  <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{a.name}</td>
                  <td style={{ wordBreak: "break-all" }}>{a.email}</td>
                  <td style={{ whiteSpace: "nowrap" }}>{a.contact}</td>
                  <td><Badge tone="navy">{a.education || "—"}</Badge></td>
                  <td><Badge tone={a.employmentStatus === "Employed" ? "green" : "amber"}>{a.employmentStatus}</Badge></td>
                  <td style={{ minWidth: 240, maxWidth: 340 }}>
                    <PositionsCell a={a} />
                  </td>
                  <td>
                    {a.resumeLink ? (
                      <a href={a.resumeLink} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.red, fontWeight: 700, textDecoration: "none" }}>View</a>
                    ) : (
                      <span style={{ color: COLORS.mutedText }}>—</span>
                    )}
                  </td>
                  <td><Button kind="navy" small onClick={() => setViewId(a.id)}>View</Button></td>
                </tr>
              ))}
              {loading && !data && (
                <tr><td colSpan={9} style={{ padding: 0 }}><SkeletonTable rows={8} cols={6} /></td></tr>
              )}
              {!loading && data && data.applicants.length === 0 && (
                <tr>
                  <td colSpan={9} style={{ textAlign: "center", padding: "32px 0", color: COLORS.mutedText }}>
                    No applicants found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {data && data.lastPage > 1 && (
          <div style={{ display: "flex", justifyContent: "center", alignItems: "center", gap: 14, padding: 16 }}>
            <Button kind="ghost" small disabled={page <= 1 || loading} onClick={() => setPage(p => p - 1)}>Previous</Button>
            <span style={{ color: COLORS.navy, fontSize: "0.82rem", fontWeight: 700 }}>Page {data.page} of {data.lastPage}</span>
            <Button kind="ghost" small disabled={page >= data.lastPage || loading} onClick={() => setPage(p => p + 1)}>Next</Button>
          </div>
        )}
      </Panel>

      {viewId !== null && (
        <ApplicantDetailModal id={viewId} onClose={() => setViewId(null)} onChanged={refresh} toast={show} />
      )}
      {exporting && <ExportDialog count={total} filters={applied} onClose={() => setExporting(false)} toast={show} />}
    </>
  );
}