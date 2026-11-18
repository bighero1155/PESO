import { useCallback, useEffect, useRef, useState } from "react";
import { api, downloadApplicantsCsv, EDUCATION_LEVELS, EMPTY_FILTERS, EXPORT_PURPOSES } from "./adminApi";
import type { ApplicantDetail, ApplicantsPage, ApplicationRow, Filters, ReferralStatus, Stats } from "./adminApi";
import { Badge, Button, COLORS, ErrorBox, Field, Modal, Panel, fmtDateTime, inputStyle, useToast } from "./adminUi";
import type { ToastFn } from "./adminUi";

const STATUS_LABEL: Record<ReferralStatus, string> = {
  pending: "Pending",
  sent: "Sent",
  failed: "Failed",
  "no-employer": "No employer email",
};

const STATUS_TONE: Record<ReferralStatus, "gray" | "green" | "red" | "amber"> = {
  pending: "gray",
  sent: "green",
  failed: "red",
  "no-employer": "amber",
};

// ── Small chart pieces (no chart library needed) ─────────────────────────────

function BarList({ entries, color = COLORS.navy }: { entries: [string, number][]; color?: string }) {
  if (!entries.length) return <p style={{ margin: 0, color: COLORS.mutedText, fontSize: "0.82rem" }}>No data yet.</p>;
  const max = Math.max(...entries.map(e => e[1]), 1);
  return (
    <div>
      {entries.map(([label, n]) => (
        <div key={label} style={{ marginBottom: 9 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: "0.8rem", color: COLORS.navy }}>
            <span style={{ minWidth: 0, wordBreak: "break-word" }}>{label}</span>
            <strong>{n}</strong>
          </div>
          <div style={{ height: 7, background: "rgba(26,29,94,0.08)", borderRadius: 4 }}>
            <div style={{ width: `${(n / max) * 100}%`, height: "100%", background: color, borderRadius: 4 }} />
          </div>
        </div>
      ))}
    </div>
  );
}

function DayChart({ byDay }: { byDay: Record<string, number> }) {
  const entries = Object.entries(byDay).slice(-31);
  if (!entries.length) return <p style={{ margin: 0, color: COLORS.mutedText, fontSize: "0.82rem" }}>No data yet.</p>;
  const max = Math.max(...entries.map(e => e[1]), 1);
  return (
    <div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 3, height: 110 }}>
        {entries.map(([d, n]) => (
          <div
            key={d}
            title={`${d}: ${n}`}
            style={{ flex: 1, minWidth: 3, height: `${Math.max((n / max) * 100, 4)}%`, background: COLORS.red, opacity: 0.85, borderRadius: "3px 3px 0 0" }}
          />
        ))}
      </div>
      <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.7rem", color: COLORS.mutedText, marginTop: 4 }}>
        <span>{entries[0][0]}</span>
        <span>{entries[entries.length - 1][0]}</span>
      </div>
    </div>
  );
}

function StatCard({ label, value, sub, accent }: { label: string; value: number | string; sub?: string; accent: string }) {
  return (
    <div style={{ background: "white", borderRadius: 12, padding: "18px 20px", boxShadow: "0 4px 18px rgba(26,29,94,0.07)", borderTop: `4px solid ${accent}` }}>
      <div style={{ fontSize: "0.65rem", fontWeight: 800, letterSpacing: 2.5, textTransform: "uppercase", color: COLORS.mutedText, marginBottom: 8 }}>{label}</div>
      <div style={{ fontSize: "2rem", fontWeight: 900, color: COLORS.navy, lineHeight: 1 }}>{value}</div>
      {sub && <div style={{ fontSize: "0.74rem", color: COLORS.mutedText, marginTop: 5 }}>{sub}</div>}
    </div>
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
      {!a && !error && <p style={{ color: COLORS.mutedText }}>Loading…</p>}

      {a && (
        <>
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
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <Badge tone={STATUS_TONE[app.status]}>{STATUS_LABEL[app.status]}</Badge>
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
            </div>
          ))}
        </>
      )}
    </Modal>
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
          <div className="adm-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", marginBottom: 18 }}>
            <StatCard label="Applicants" value={stats.total} sub={hasFilters ? "matching filters" : "all time"} accent={COLORS.navy} />
            <StatCard label="Applications" value={stats.applications} sub="positions applied for" accent={COLORS.red} />
            <StatCard label="Unemployed" value={stats.unemployed} sub={stats.total ? `${Math.round((stats.unemployed * 100) / stats.total)}% of applicants` : "—"} accent={COLORS.gold} />
            <StatCard label="Returning" value={stats.returning} sub="applied to 2+ positions" accent={COLORS.green} />
          </div>

          <Panel title="Applicants by day">
            <DayChart byDay={stats.byDay} />
          </Panel>

          <div className="adm-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))", marginBottom: 18 }}>
            <Panel title="Top positions applied">
              <BarList entries={stats.topPositions.map(p => [p.label, p.count])} color={COLORS.red} />
            </Panel>
            <Panel title="Referral emails">
              <BarList
                entries={Object.entries(stats.referralStatus).map(([k, v]) => [STATUS_LABEL[k as ReferralStatus] ?? k, v])}
                color={COLORS.green}
              />
            </Panel>
            <Panel title="Educational attainment">
              <BarList entries={Object.entries(stats.byEducation).sort((a, b) => b[1] - a[1])} />
            </Panel>
            <Panel title="Age group">
              <BarList entries={Object.entries(stats.byAgeGroup)} />
            </Panel>
            <Panel title="Sex & employment">
              <BarList entries={[...Object.entries(stats.byGender), ...Object.entries(stats.byEmployment)]} color={COLORS.gold} />
            </Panel>
            <Panel title="Sectors">
              <BarList entries={[["OFW", stats.ofw], ["4Ps beneficiary", stats.fourPs], ["PWD", stats.pwd]]} color="#6b7bd6" />
            </Panel>
          </div>
        </>
      )}

      {/* Filters + table */}
      <Panel
        title="Applicant records"
        actions={
          <Button kind="success" disabled={!total} onClick={() => setExporting(true)}>
            ⬇ Download CSV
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
                <th>Positions</th>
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
                  <td style={{ maxWidth: 300 }}>
                    {a.applications.map(app => (
                      <Badge key={app.id} tone={STATUS_TONE[app.status]} title={`${app.company} — referral: ${STATUS_LABEL[app.status]}`}>
                        {app.position}
                      </Badge>
                    ))}
                  </td>
                  <td>
                    {a.resumeLink ? (
                      <a href={a.resumeLink} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.red, fontWeight: 700, textDecoration: "none" }}>View ↗</a>
                    ) : (
                      <span style={{ color: COLORS.mutedText }}>—</span>
                    )}
                  </td>
                  <td><Button kind="navy" small onClick={() => setViewId(a.id)}>View</Button></td>
                </tr>
              ))}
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
            <Button kind="ghost" small disabled={page <= 1 || loading} onClick={() => setPage(p => p - 1)}>← Prev</Button>
            <span style={{ color: COLORS.navy, fontSize: "0.82rem", fontWeight: 700 }}>Page {data.page} of {data.lastPage}</span>
            <Button kind="ghost" small disabled={page >= data.lastPage || loading} onClick={() => setPage(p => p + 1)}>Next →</Button>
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