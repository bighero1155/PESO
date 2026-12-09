import { useCallback, useEffect, useMemo, useState } from "react";
import { api, EDUCATION_LEVELS, educationLabel, todayManila } from "./adminApi";
import type { AdminJob, Company, PositionInput } from "./adminApi";
import { Badge, Button, COLORS, ConfirmModal, ErrorBox, Field, Modal, Panel, inputStyle, useToast } from "./adminUi";
import { SkeletonCards } from "../components/Skeleton";

const MAX_POSITIONS = 20;

// ── Position drafts (what the form edits) ────────────────────────────────────

interface Draft {
  key: number;
  position: string;
  minEducationRank: string;
  expiresOn: string;
  skills: string; // one per line
  description: string;
}

let draftCounter = 0;

const blankDraft = (): Draft => ({
  key: ++draftCounter,
  position: "",
  minEducationRank: "",
  expiresOn: "",
  skills: "",
  description: "",
});

const draftFromJob = (j: AdminJob): Draft => ({
  key: ++draftCounter,
  position: j.position,
  minEducationRank: String(j.minEducationRank),
  expiresOn: j.expiresOn,
  skills: j.requiredSkills.join("\n"),
  description: j.description,
});

const toInput = (d: Draft): PositionInput => ({
  position: d.position.trim(),
  minEducationRank: d.minEducationRank ? Number(d.minEducationRank) : null,
  requiredSkills: d.skills.split(/\r?\n/).map(s => s.trim()).filter(Boolean),
  description: d.description.trim(),
  expiresOn: d.expiresOn,
});

function PositionEditor({
  draft,
  index,
  total,
  minDate,
  onChange,
  onRemove,
}: {
  draft: Draft;
  index: number;
  total: number;
  minDate?: string;
  onChange: (patch: Partial<Draft>) => void;
  onRemove: () => void;
}) {
  return (
    <div style={{ border: "1.5px solid rgba(26,29,94,0.12)", borderRadius: 10, padding: 14, marginBottom: 12, background: "#fafbfe" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10 }}>
        <span style={{ fontSize: "0.68rem", fontWeight: 800, letterSpacing: 2, textTransform: "uppercase", color: COLORS.red }}>
          Position {index + 1}
        </span>
        {total > 1 && <Button kind="danger" small onClick={onRemove}>Remove</Button>}
      </div>

      <div className="adm-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))" }}>
        <Field label="Position" required>
          <input style={inputStyle} value={draft.position} maxLength={150} onChange={e => onChange({ position: e.target.value })} placeholder="e.g. Cashier" />
        </Field>
        <Field label="Minimum education" required>
          <select style={inputStyle} value={draft.minEducationRank} onChange={e => onChange({ minEducationRank: e.target.value })}>
            <option value="">Select education…</option>
            {EDUCATION_LEVELS.map(l => <option key={l.rank} value={l.rank}>{l.label}</option>)}
          </select>
        </Field>
        <Field label="Expires on" hint="Blank = never">
          <input style={inputStyle} type="date" min={minDate} value={draft.expiresOn} onChange={e => onChange({ expiresOn: e.target.value })} />
        </Field>
      </div>

      <div style={{ marginTop: 14 }}>
        <Field label="Required skills" hint="One per line. Applicants tick these.">
          <textarea
            style={{ ...inputStyle, minHeight: 80, resize: "vertical", lineHeight: 1.5 }}
            value={draft.skills}
            onChange={e => onChange({ skills: e.target.value })}
            placeholder={"Basic Math\n1 year of customer service experience"}
          />
        </Field>
      </div>

      <div style={{ marginTop: 14 }}>
        <Field label="Description" hint="Optional">
          <textarea
            style={{ ...inputStyle, minHeight: 64, resize: "vertical", lineHeight: 1.5 }}
            value={draft.description}
            maxLength={2000}
            onChange={e => onChange({ description: e.target.value })}
            placeholder="What this position involves"
          />
        </Field>
      </div>
    </div>
  );
}

// ── Add / edit form ──────────────────────────────────────────────────────────

type Mode = "new" | "add" | "edit";

function JobForm({
  mode,
  job,
  companies,
  onClose,
  onSaved,
}: {
  mode: Mode;
  job?: AdminJob;
  companies: Company[];
  onClose: () => void;
  onSaved: (message: string) => void;
}) {
  const [company, setCompany] = useState(job?.company ?? "");
  const [location, setLocation] = useState(job?.location ?? "");
  const [email, setEmail] = useState(job?.employerEmail ?? "");
  const [drafts, setDrafts] = useState<Draft[]>(job ? [draftFromJob(job)] : [blankDraft()]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const picked = companies.find(c => c.company === company);
  const minDate = mode === "edit" ? undefined : todayManila();

  const patch = (key: number, p: Partial<Draft>) =>
    setDrafts(prev => prev.map(d => (d.key === key ? { ...d, ...p } : d)));

  const submit = async () => {
    setSaving(true);
    setError(null);
    try {
      const positions = drafts.map(toInput);

      if (mode === "new") {
        const r = await api.createCompany({ company, location, employerEmail: email, positions });
        onSaved(`${r.count} position${r.count !== 1 ? "s" : ""} added. They are live on the form now.`);
      } else if (mode === "add") {
        const r = await api.addPositions(company, positions);
        onSaved(`${r.count} position${r.count !== 1 ? "s" : ""} added to ${company}.`);
      } else if (job) {
        await api.updateJob(job.id, { company, location, employerEmail: email, positions: [positions[0]] });
        onSaved("Job updated.");
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  const title = mode === "new" ? "Add company" : mode === "add" ? "Add positions to a company" : "Edit position";

  return (
    <Modal title={title} subtitle={mode === "edit" ? `${job?.position} at ${job?.company}` : undefined} width={820} onClose={onClose}>
      {mode === "add" ? (
        <div style={{ marginBottom: 16 }}>
          <Field label="Company" required>
            <select style={inputStyle} value={company} onChange={e => setCompany(e.target.value)}>
              <option value="">Choose a company…</option>
              {companies.map(c => <option key={c.company} value={c.company}>{c.company}</option>)}
            </select>
          </Field>
          {picked && (
            <p style={{ color: COLORS.mutedText, fontSize: "0.76rem", margin: "6px 0 0", lineHeight: 1.5 }}>
              Location ({picked.location}) and employer email ({picked.employerEmail || "none"}) are copied from this company.
            </p>
          )}
        </div>
      ) : (
        <>
          <div className="adm-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
            <Field label="Company" required>
              <input style={inputStyle} value={company} maxLength={150} onChange={e => setCompany(e.target.value)} placeholder="e.g. ABC Company" />
            </Field>
            <Field label="Location" required>
              <input style={inputStyle} value={location} maxLength={100} onChange={e => setLocation(e.target.value)} placeholder="e.g. Roxas City, Capiz" />
            </Field>
            <Field label="Employer email" required hint="Private. Never shown to applicants.">
              <input style={inputStyle} type="email" value={email} maxLength={254} onChange={e => setEmail(e.target.value)} placeholder="hr@company.com" />
            </Field>
          </div>
          {mode === "edit" && (
            <p style={{ color: COLORS.mutedText, fontSize: "0.76rem", margin: "8px 0 0", lineHeight: 1.5 }}>
              Company, location and employer email apply to <strong>all positions of this company</strong>.
            </p>
          )}
          <div style={{ height: 16 }} />
        </>
      )}

      {drafts.map((d, i) => (
        <PositionEditor
          key={d.key}
          draft={d}
          index={i}
          total={drafts.length}
          minDate={minDate}
          onChange={p => patch(d.key, p)}
          onRemove={() => setDrafts(prev => prev.filter(x => x.key !== d.key))}
        />
      ))}

      {mode !== "edit" && (
        <Button
          kind="ghost"
          disabled={drafts.length >= MAX_POSITIONS}
          onClick={() => setDrafts(prev => [...prev, blankDraft()])}
        >
          + Add another position
        </Button>
      )}

      {error && <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.86rem", margin: "16px 0 0" }}>{error}</p>}

      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind="primary" disabled={saving} onClick={() => void submit()}>
          {saving ? "Saving…" : mode === "edit" ? "Save changes" : "Save"}
        </Button>
      </div>
    </Modal>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function AdminJobs() {
  const { node: toastNode, show } = useToast();

  const [jobs, setJobs] = useState<AdminJob[]>([]);
  const [companies, setCompanies] = useState<Company[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [form, setForm] = useState<{ mode: Mode; job?: AdminJob } | null>(null);
  const [confirm, setConfirm] = useState<AdminJob | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [j, c] = await Promise.all([api.jobs(), api.companies()]);
      setJobs(j.jobs);
      setCompanies(c.companies);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const groups = useMemo(() => {
    const q = search.trim().toLowerCase();
    const map = new Map<string, { key: string; company: string; location: string; employerEmail: string; items: AdminJob[] }>();
    for (const j of jobs) {
      if (q && !j.company.toLowerCase().includes(q) && !j.position.toLowerCase().includes(q)) continue;
      const key = j.company.toLowerCase();
      if (!map.has(key)) {
        map.set(key, { key, company: j.company, location: j.location, employerEmail: j.employerEmail, items: [] });
      }
      map.get(key)?.items.push(j);
    }
    return [...map.values()];
  }, [jobs, search]);

  const openCount = jobs.filter(j => j.open).length;

  const setActive = async (job: AdminJob, active: boolean) => {
    setBusyId(job.id);
    try {
      const res = await api.setJobActive(job.id, active);
      setJobs(prev => prev.map(j => (j.id === job.id ? res.job : j)));
      if (active && res.job.expired) {
        show("Switched on, but still hidden because its expiry date has passed. Edit it and choose a new Expires On date.", "error");
      } else {
        show(active ? "Job is live again." : "Job hidden from the public form.");
      }
    } catch (e) {
      show((e as Error).message, "error");
    } finally {
      setBusyId(null);
      setConfirm(null);
    }
  };

  const saved = (message: string) => {
    setForm(null);
    show(message);
    void load();
  };

  const statusBadge = (j: AdminJob) =>
    !j.active ? <Badge tone="amber">Inactive</Badge> : j.expired ? <Badge tone="red">Expired</Badge> : <Badge tone="green">Open</Badge>;

  return (
    <>
      {toastNode}

      <Panel
        title="Jobs"
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button kind="primary" onClick={() => setForm({ mode: "new" })}>+ Add company</Button>
            <Button kind="navy" disabled={!companies.length} onClick={() => setForm({ mode: "add" })}>+ Add positions</Button>
          </div>
        }
      >
        <div style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap" }}>
          <input
            style={{ ...inputStyle, maxWidth: 320 }}
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Search company or position…"
          />
          {!loading && !error && (
            <span style={{ color: COLORS.mutedText, fontSize: "0.8rem" }}>
              {companies.length} compan{companies.length === 1 ? "y" : "ies"} · {jobs.length} position{jobs.length === 1 ? "" : "s"} · {openCount} open
            </span>
          )}
        </div>
      </Panel>

      {error && <ErrorBox message={error} onRetry={() => void load()} />}
      {loading && <SkeletonCards count={3} lines={3} />}

      {!loading && !error && groups.length === 0 && (
        <Panel>
          <p style={{ margin: 0, color: COLORS.mutedText, textAlign: "center", padding: "24px 0" }}>
            {jobs.length === 0 ? "No jobs yet. Click “Add company” to create the first one." : "No jobs match your search."}
          </p>
        </Panel>
      )}

      {groups.map(g => {
        const isOpen = !!open[g.key] || search.trim() !== "";
        const openN = g.items.filter(i => i.open).length;
        return (
          <div key={g.key} style={{ background: "white", borderRadius: 12, boxShadow: "0 4px 18px rgba(26,29,94,0.07)", marginBottom: 12, overflow: "hidden" }}>
            <button
              type="button"
              onClick={() => setOpen(prev => ({ ...prev, [g.key]: !prev[g.key] }))}
              style={{ width: "100%", display: "flex", alignItems: "center", gap: 12, padding: "14px 20px", background: isOpen ? "rgba(26,29,94,0.04)" : "white", border: "none", cursor: "pointer", textAlign: "left", fontFamily: "'Source Sans 3', sans-serif", flexWrap: "wrap" }}
            >
              <span style={{ color: COLORS.navy, fontSize: "0.9rem" }}>{isOpen ? "▾" : "▸"}</span>
              <span style={{ color: COLORS.navy, fontWeight: 800, fontSize: "0.98rem" }}>{g.company}</span>
              <span style={{ color: COLORS.bodyText, fontSize: "0.8rem" }}>{g.location}</span>
              <span style={{ color: COLORS.mutedText, fontSize: "0.78rem", wordBreak: "break-all" }}>{g.employerEmail}</span>
              <span style={{ marginLeft: "auto" }}>
                <Badge tone="navy">{g.items.length} position{g.items.length === 1 ? "" : "s"}</Badge>
                <Badge tone={openN ? "green" : "amber"}>{openN} open</Badge>
              </span>
            </button>

            {isOpen && (
              <div style={{ overflowX: "auto" }}>
                <table className="adm-table">
                  <thead>
                    <tr>
                      <th>Position</th>
                      <th>Min education</th>
                      <th>Skills</th>
                      <th>Expires</th>
                      <th>Status</th>
                      <th>Applicants</th>
                      <th />
                    </tr>
                  </thead>
                  <tbody>
                    {g.items.map(j => (
                      <tr key={j.id}>
                        <td style={{ fontWeight: 700 }}>{j.position}</td>
                        <td>{educationLabel(j.minEducationRank)}</td>
                        <td style={{ maxWidth: 280 }}>
                          {j.requiredSkills.length
                            ? j.requiredSkills.map(s => <Badge key={s} tone="navy">{s}</Badge>)
                            : <span style={{ color: COLORS.mutedText }}>—</span>}
                        </td>
                        <td style={{ whiteSpace: "nowrap" }}>{j.expiresOn || <span style={{ color: COLORS.mutedText }}>Never</span>}</td>
                        <td>{statusBadge(j)}</td>
                        <td>{j.applicationCount}</td>
                        <td style={{ whiteSpace: "nowrap" }}>
                          <Button kind="navy" small onClick={() => setForm({ mode: "edit", job: j })}>Edit</Button>{" "}
                          {j.active ? (
                            <Button kind="danger" small disabled={busyId === j.id} onClick={() => setConfirm(j)}>Deactivate</Button>
                          ) : (
                            <Button kind="success" small disabled={busyId === j.id} onClick={() => void setActive(j, true)}>Activate</Button>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}

      {form && (
        <JobForm mode={form.mode} job={form.job} companies={companies} onClose={() => setForm(null)} onSaved={saved} />
      )}

      {confirm && (
        <ConfirmModal
          title="Deactivate job"
          message={<>Hide <strong>{confirm.position}</strong> at <strong>{confirm.company}</strong> from the public form? Existing applications are kept and you can activate it again later.</>}
          confirmText="Deactivate"
          danger
          busy={busyId === confirm.id}
          onConfirm={() => void setActive(confirm, false)}
          onCancel={() => setConfirm(null)}
        />
      )}
    </>
  );
}