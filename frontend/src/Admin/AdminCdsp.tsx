import { useCallback, useEffect, useState } from "react";
import { api, CDSP_GROUPS } from "./adminApi";
import type { AdminCdsp as Activity, CdspInput, CdspList, CdspPeriod, CdspStatus, CdspUnavailable } from "./adminApi";
import { Badge, Button, COLORS, ErrorBox, Field, Modal, Panel, fmtDateTime, inputStyle, useToast } from "./adminUi";
import type { ToastFn } from "./adminUi";
import { SkeletonCards } from "../components/Skeleton";

// ── Helpers ──────────────────────────────────────────────────────────────────

const TABS: { key: CdspStatus | "all"; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "cancelled", label: "Cancelled" },
  { key: "all", label: "All" },
];

const STATUS_TONE: Record<CdspStatus, "gray" | "green" | "red" | "amber"> = {
  pending: "amber",
  approved: "green",
  rejected: "red",
  cancelled: "gray",
};

const STATUS_LABEL: Record<CdspStatus, string> = {
  pending: "Pending",
  approved: "Approved",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const PERIOD_LABEL: Record<CdspPeriod, string> = { full: "Whole day", am: "Morning", pm: "Afternoon" };

function fmtDate(iso: string): string {
  if (!iso) return "—";
  return new Date(iso + "T12:00:00+08:00").toLocaleDateString("en-PH", {
    year: "numeric", month: "short", day: "numeric", timeZone: "Asia/Manila",
  });
}

const DRIVE_RE = /^https:\/\/(drive|docs)\.google\.com\/.*(\/d\/[A-Za-z0-9_-]+|[?&]id=[A-Za-z0-9_-]+)/i;

function totalHeadcount(a: Activity): number {
  return a.headcounts.reduce((s, h) => s + h.female + h.male, 0);
}

// ── Small pieces ─────────────────────────────────────────────────────────────

function DangerButton({ children, onClick, disabled }: { children: React.ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      onClick={onClick}
      style={{
        background: "white", color: COLORS.red, border: `1.5px solid ${COLORS.red}`, borderRadius: 8,
        padding: "5px 12px", fontWeight: 700, fontSize: "0.78rem", cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.5 : 1, fontFamily: "inherit",
      }}
    >
      {children}
    </button>
  );
}

function Confirm({
  title, message, confirmLabel, busy, danger = true, onConfirm, onCancel,
}: {
  title: string; message: string; confirmLabel: string; busy: boolean; danger?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Modal title={title} width={460} onClose={onCancel}>
      <p style={{ margin: "0 0 20px", color: COLORS.navy, fontSize: "0.9rem", lineHeight: 1.5 }}>{message}</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <Button kind="ghost" onClick={onCancel}>Cancel</Button>
        {danger
          ? <DangerButton onClick={onConfirm} disabled={busy}>{busy ? "Working…" : confirmLabel}</DangerButton>
          : <Button kind="success" disabled={busy} onClick={onConfirm}>{busy ? "Working…" : confirmLabel}</Button>}
      </div>
    </Modal>
  );
}

/** Reject (reason optional) and cancel (reason required): the teacher is emailed this reason. */
function ReasonModal({
  title, intro, required, confirmLabel, busy, onConfirm, onCancel,
}: {
  title: string; intro: string; required: boolean; confirmLabel: string; busy: boolean;
  onConfirm: (reason: string) => void; onCancel: () => void;
}) {
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);

  const submit = () => {
    if (required && !reason.trim()) return setError("Please enter a reason. The teacher will be emailed this.");
    onConfirm(reason.trim());
  };

  return (
    <Modal title={title} width={500} onClose={onCancel}>
      <p style={{ margin: "0 0 14px", color: COLORS.navy, fontSize: "0.88rem", lineHeight: 1.5 }}>{intro}</p>
      <Field label={required ? "Reason" : "Reason (optional)"} required={required}>
        <textarea
          style={{ ...inputStyle, minHeight: 80, resize: "vertical" }}
          value={reason}
          maxLength={300}
          autoFocus
          onChange={e => { setReason(e.target.value); setError(null); }}
          placeholder="e.g. The date conflicts with another scheduled activity."
        />
      </Field>
      {error && <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.84rem", margin: "10px 0 0" }}>{error}</p>}
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18 }}>
        <Button kind="ghost" onClick={onCancel}>Back</Button>
        <DangerButton onClick={submit} disabled={busy}>{busy ? "Working…" : confirmLabel}</DangerButton>
      </div>
    </Modal>
  );
}

// ── Add / edit form ──────────────────────────────────────────────────────────

interface GroupRow { on: boolean; female: string; male: string }

function ActivityFormModal({
  activity, onClose, onSaved, toast,
}: {
  activity: Activity | null; onClose: () => void; onSaved: () => void; toast: ToastFn;
}) {
  const [institution, setInstitution] = useState(activity?.institution ?? "");
  const [eventDate, setEventDate] = useState(activity?.eventDate ?? "");
  const [timeRange, setTimeRange] = useState(activity?.timeRange ?? "");
  const [teacherName, setTeacherName] = useState(activity?.teacherName ?? "");
  const [teacherEmail, setTeacherEmail] = useState(activity?.teacherEmail ?? "");
  const [teacherContact, setTeacherContact] = useState(activity?.teacherContact ?? "");
  const [teacherPosition, setTeacherPosition] = useState(activity?.teacherPosition ?? "");
  const [topics, setTopics] = useState<string[]>(activity?.topics.length ? activity.topics : [""]);
  const [photos, setPhotos] = useState((activity?.photos ?? []).join("\n"));
  const [groups, setGroups] = useState<Record<string, GroupRow>>(() => {
    const init: Record<string, GroupRow> = {};
    for (const g of CDSP_GROUPS) {
      const h = activity?.headcounts.find(x => x.label === g);
      init[g] = { on: !!h, female: h ? String(h.female) : "0", male: h ? String(h.male) : "0" };
    }
    return init;
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const setGroup = (label: string, patch: Partial<GroupRow>) =>
    setGroups(prev => ({ ...prev, [label]: { ...prev[label], ...patch } }));

  const save = async () => {
    setError(null);
    if (!institution.trim()) return setError("Institution is required.");
    if (!eventDate) return setError("Date is required.");
    if (!timeRange.trim()) return setError("Time is required.");

    const chosen = CDSP_GROUPS.filter(g => groups[g].on);
    if (!chosen.length) return setError("Select at least one participant group.");

    const cleanTopics = topics.map(t => t.trim()).filter(Boolean);
    if (!cleanTopics.length) return setError("Add at least one topic.");

    const photoList = photos.split(/\r?\n/).map(p => p.trim()).filter(Boolean);
    const badPhoto = photoList.findIndex(p => !DRIVE_RE.test(p));
    if (badPhoto >= 0) return setError(`Photo ${badPhoto + 1} must be a Google Drive share link (one link per line).`);

    const headcounts = chosen.map(g => ({
      label: g,
      female: Math.max(0, Math.floor(Number(groups[g].female)) || 0),
      male: Math.max(0, Math.floor(Number(groups[g].male)) || 0),
    }));

    const body: CdspInput = {
      institution: institution.trim(),
      event_date: eventDate,
      time_range: timeRange.trim(),
      teacher_name: teacherName.trim(),
      teacher_email: teacherEmail.trim(),
      teacher_contact: teacherContact.trim(),
      teacher_position: teacherPosition.trim(),
      headcounts,
      topics: cleanTopics,
      photos: photoList,
    };

    setBusy(true);
    try {
      if (activity) await api.cdspUpdate(activity.id, body);
      else await api.cdspCreate(body);
      toast(activity ? "Activity updated." : "Activity added. It is now on the public calendar.");
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal title={activity ? "Edit CDSP activity" : "Add CDSP activity"} subtitle={activity ? undefined : "Recorded by you: goes live straight away, no emails are sent."} width={720} onClose={onClose}>
      <div className="adm-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        <div style={{ gridColumn: "1 / -1" }}>
          <Field label="Institution" required>
            <input style={inputStyle} value={institution} maxLength={250} onChange={e => setInstitution(e.target.value)} placeholder="e.g. Bungsuan National High School, Dumarao, Capiz" />
          </Field>
        </div>
        <Field label="Date" required>
          <input style={inputStyle} type="date" value={eventDate} onChange={e => setEventDate(e.target.value)} />
        </Field>
        <Field label="Time" required>
          <input style={inputStyle} value={timeRange} maxLength={60} onChange={e => setTimeRange(e.target.value)} placeholder="8:00 a.m. – 11:00 a.m." />
        </Field>
        <Field label="Teacher name">
          <input style={inputStyle} value={teacherName} maxLength={150} onChange={e => setTeacherName(e.target.value)} />
        </Field>
        <Field label="Position">
          <input style={inputStyle} value={teacherPosition} maxLength={100} onChange={e => setTeacherPosition(e.target.value)} />
        </Field>
        <Field label="Teacher email">
          <input style={inputStyle} type="email" value={teacherEmail} maxLength={254} onChange={e => setTeacherEmail(e.target.value)} />
        </Field>
        <Field label="Contact number">
          <input style={inputStyle} value={teacherContact} maxLength={40} onChange={e => setTeacherContact(e.target.value)} />
        </Field>
      </div>

      <p style={{ margin: "18px 0 8px", fontSize: "0.78rem", fontWeight: 700, color: COLORS.navy }}>Participants (tick the groups, then enter the headcount)</p>
      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {CDSP_GROUPS.map(g => {
          const row = groups[g];
          return (
            <div key={g} style={{ display: "flex", gap: 12, alignItems: "center", flexWrap: "wrap", padding: "8px 12px", border: "1.5px solid rgba(26,29,94,0.12)", borderRadius: 8, background: row.on ? "#fafbff" : "white" }}>
              <label style={{ display: "flex", gap: 8, alignItems: "center", flex: "1 1 180px", cursor: "pointer", fontWeight: 600, fontSize: "0.86rem", color: COLORS.navy }}>
                <input type="checkbox" checked={row.on} onChange={e => setGroup(g, { on: e.target.checked })} />
                {g}
              </label>
              <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "0.78rem", color: COLORS.bodyText }}>
                Female
                <input style={{ ...inputStyle, width: 84 }} type="number" min={0} disabled={!row.on} value={row.female} onChange={e => setGroup(g, { female: e.target.value })} />
              </label>
              <label style={{ display: "flex", gap: 6, alignItems: "center", fontSize: "0.78rem", color: COLORS.bodyText }}>
                Male
                <input style={{ ...inputStyle, width: 84 }} type="number" min={0} disabled={!row.on} value={row.male} onChange={e => setGroup(g, { male: e.target.value })} />
              </label>
            </div>
          );
        })}
      </div>

      <p style={{ margin: "18px 0 8px", fontSize: "0.78rem", fontWeight: 700, color: COLORS.navy }}>Topics</p>
      {topics.map((t, i) => (
        <div key={i} style={{ display: "flex", gap: 8, marginBottom: 8 }}>
          <input style={inputStyle} value={t} maxLength={200} onChange={e => setTopics(prev => prev.map((x, j) => (j === i ? e.target.value : x)))} placeholder="e.g. Programs and Core Services of PESO" />
          {topics.length > 1 && (
            <button type="button" aria-label="Remove topic" onClick={() => setTopics(prev => prev.filter((_, j) => j !== i))}
              style={{ background: "transparent", border: "none", color: COLORS.red, cursor: "pointer", fontSize: "0.8rem", fontWeight: 700, padding: "0 6px", fontFamily: "inherit" }}>Remove</button>
          )}
        </div>
      ))}
      {topics.length < 20 && <Button kind="ghost" small onClick={() => setTopics(prev => [...prev, ""])}>+ Add topic</Button>}

      <div style={{ marginTop: 18 }}>
        <Field label="Photos (Google Drive share links, one per line)">
          <textarea style={{ ...inputStyle, minHeight: 80, resize: "vertical" }} value={photos} onChange={e => setPhotos(e.target.value)} placeholder="https://drive.google.com/file/d/…" />
        </Field>
      </div>

      {error && <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.84rem", margin: "14px 0 0" }}>{error}</p>}

      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind="navy" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</Button>
      </div>
    </Modal>
  );
}

// ── Blocked dates ────────────────────────────────────────────────────────────

function UnavailableModal({ onClose, onChanged, toast }: { onClose: () => void; onChanged: () => void; toast: ToastFn }) {
  const [rows, setRows] = useState<CdspUnavailable[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [date, setDate] = useState("");
  const [period, setPeriod] = useState<CdspPeriod>("full");
  const [label, setLabel] = useState("");
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<CdspUnavailable | null>(null);

  const load = useCallback(async () => {
    setError(null);
    try {
      setRows((await api.cdspUnavailable()).dates);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const reset = () => { setEditingId(null); setDate(""); setPeriod("full"); setLabel(""); setFormError(null); };

  const startEdit = (u: CdspUnavailable) => {
    setEditingId(u.id); setDate(u.date); setPeriod(u.period); setLabel(u.label); setFormError(null);
  };

  const save = async () => {
    setFormError(null);
    if (!date) return setFormError("Pick a date.");
    const body = { date, period, label: label.trim() };

    setBusy(true);
    try {
      if (editingId !== null) await api.cdspUpdateUnavailable(editingId, body);
      else await api.cdspAddUnavailable(body);
      toast(editingId !== null ? "Blocked date updated." : "Date blocked.");
      reset();
      await load();
      onChanged();
    } catch (e) {
      setFormError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api.cdspRemoveUnavailable(removing.id);
      toast("Blocked date removed.");
      setRemoving(null);
      await load();
      onChanged();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Blocked dates" subtitle="Days or half-days PESO is unavailable. Teachers can't request them and the public calendar shows them greyed out." width={760} onClose={onClose}>
      <div style={{ border: "1.5px solid rgba(26,29,94,0.12)", borderRadius: 10, padding: 14, marginBottom: 16, background: "#fafbff" }}>
        <div className="adm-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))" }}>
          <Field label="Date" required>
            <input style={inputStyle} type="date" value={date} onChange={e => setDate(e.target.value)} />
          </Field>
          <Field label="Period">
            <select style={inputStyle} value={period} onChange={e => setPeriod(e.target.value as CdspPeriod)}>
              <option value="full">Whole day</option>
              <option value="am">Morning only</option>
              <option value="pm">Afternoon only</option>
            </select>
          </Field>
          <div style={{ gridColumn: "1 / -1" }}>
            <Field label="Reason (shown to the public)">
              <input style={inputStyle} value={label} maxLength={200} onChange={e => setLabel(e.target.value)} placeholder="e.g. Regional meeting" />
            </Field>
          </div>
        </div>
        {formError && <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.84rem", margin: "10px 0 0" }}>{formError}</p>}
        <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 12 }}>
          {editingId !== null && <Button kind="ghost" onClick={reset}>Cancel edit</Button>}
          <Button kind="navy" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : editingId !== null ? "Save changes" : "+ Block date"}</Button>
        </div>
      </div>

      {error && <ErrorBox message={error} onRetry={() => void load()} />}
      {!rows && !error && <SkeletonCards count={3} lines={3} />}

      {rows && (
        <div style={{ overflowX: "auto" }}>
          <table className="adm-table">
            <thead><tr><th>Date</th><th>Period</th><th>Reason</th><th /></tr></thead>
            <tbody>
              {rows.map(u => (
                <tr key={u.id}>
                  <td style={{ whiteSpace: "nowrap", fontWeight: 700 }}>{fmtDate(u.date)}</td>
                  <td><Badge tone={u.period === "full" ? "navy" : "amber"}>{PERIOD_LABEL[u.period]}</Badge></td>
                  <td>{u.label || <span style={{ color: COLORS.mutedText }}>—</span>}</td>
                  <td style={{ whiteSpace: "nowrap" }}>
                    <div style={{ display: "flex", gap: 6 }}>
                      <Button kind="ghost" small onClick={() => startEdit(u)}>Edit</Button>
                      <DangerButton onClick={() => setRemoving(u)}>Remove</DangerButton>
                    </div>
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr><td colSpan={4} style={{ textAlign: "center", padding: "26px 0", color: COLORS.mutedText }}>No blocked dates.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      {removing && (
        <Confirm
          title="Remove blocked date"
          message={`Remove the block on ${fmtDate(removing.date)} (${PERIOD_LABEL[removing.period]})? Teachers will be able to request it again.`}
          confirmLabel="Remove"
          busy={busy}
          onConfirm={() => void remove()}
          onCancel={() => setRemoving(null)}
        />
      )}
    </Modal>
  );
}

// ── Details (read-only) ──────────────────────────────────────────────────────

function DetailsModal({ a, onClose }: { a: Activity; onClose: () => void }) {
  const row = (label: string, value: React.ReactNode) => (
    <div style={{ display: "flex", gap: 12, padding: "7px 0", borderBottom: "1px solid rgba(26,29,94,0.06)", fontSize: "0.86rem" }}>
      <div style={{ flex: "0 0 140px", color: COLORS.mutedText, fontWeight: 700 }}>{label}</div>
      <div style={{ flex: 1, color: COLORS.navy, wordBreak: "break-word" }}>{value || "—"}</div>
    </div>
  );

  return (
    <Modal title={a.institution} subtitle={`${fmtDate(a.eventDate)} · ${a.timeRange}`} width={640} onClose={onClose}>
      {row("Status", <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>)}
      {a.statusReason && row(a.status === "cancelled" ? "Cancel reason" : "Reject reason", a.statusReason)}
      {row("Submitted", a.submittedAt ? fmtDateTime(a.submittedAt) : "")}
      {a.reviewedAt && row("Reviewed", `${fmtDateTime(a.reviewedAt)}${a.reviewedBy ? ` by ${a.reviewedBy}` : ""}`)}
      {row("Teacher", a.teacherName)}
      {row("Position", a.teacherPosition)}
      {row("Email", a.teacherEmail)}
      {row("Contact", a.teacherContact)}
      {row("Participants", a.headcounts.length
        ? a.headcounts.map(h => `${h.label}: ${h.female} F / ${h.male} M`).join(" · ")
        : "")}
      {row("Topics", a.topics.length ? <ul style={{ margin: 0, paddingLeft: 18 }}>{a.topics.map((t, i) => <li key={i}>{t}</li>)}</ul> : "")}
      {row("Photos", a.photos.length
        ? a.photos.map((p, i) => <div key={i}><a href={p} target="_blank" rel="noreferrer" style={{ color: COLORS.red }}>Photo {i + 1}</a></div>)
        : "")}
      <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 16 }}>
        <Button kind="ghost" onClick={onClose}>Close</Button>
      </div>
    </Modal>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

type Dialog =
  | { kind: "form"; activity: Activity | null }
  | { kind: "details"; id: number }
  | { kind: "approve"; activity: Activity }
  | { kind: "reject"; activity: Activity }
  | { kind: "cancel"; activity: Activity }
  | { kind: "delete"; activity: Activity }
  | { kind: "blocked" };

/** Admin → CDSP: review teachers' requests, record activities, headcounts, photos, and PESO's blocked dates. */
export default function AdminCdsp() {
  const { node: toastNode, show } = useToast();

  const [tab, setTab] = useState<CdspStatus | "all">("pending");
  const [data, setData] = useState<CdspList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      setData(await api.cdspList(tab === "all" ? "" : tab));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [tab]);

  useEffect(() => { void load(); }, [load]);

  /** Runs one action, reports the result (including an email that failed to send) and reloads. */
  const act = async (run: () => Promise<{ emailError?: string } | unknown>, okMessage: string) => {
    setBusy(true);
    try {
      const res = (await run()) as { emailError?: string } | undefined;
      if (res?.emailError) show(`${okMessage} But the email to the teacher failed: ${res.emailError}`, "error");
      else show(okMessage);
      setDialog(null);
      await load();
    } catch (e) {
      show((e as Error).message, "error");
      setDialog(null);
    } finally {
      setBusy(false);
    }
  };

  const total = data ? Object.values(data.counts).reduce((s, n) => s + n, 0) : 0;
  const countFor = (k: CdspStatus | "all") => (!data ? null : k === "all" ? total : data.counts[k]);

  const detailsActivity = dialog?.kind === "details" ? data?.activities.find(a => a.id === dialog.id) ?? null : null;

  return (
    <>
      {toastNode}

      <Panel
        title="CDSP (Career Development Support Program)"
        actions={
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button kind="ghost" onClick={() => setDialog({ kind: "blocked" })}>Blocked dates</Button>
            <Button kind="navy" onClick={() => setDialog({ kind: "form", activity: null })}>+ Add activity</Button>
          </div>
        }
      >
        <p style={{ margin: 0, color: COLORS.bodyText, fontSize: "0.84rem", lineHeight: 1.5 }}>
          Teachers request a visit from the public CDSP page. Approve a request to put it on the public calendar and email the teacher;
          enter the headcounts and photos afterwards by editing it. Cancel an approved activity if the teacher should be told why; delete it to remove it without a message.
        </p>
      </Panel>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", margin: "4px 0 14px" }}>
        {TABS.map(t => {
          const n = countFor(t.key);
          return (
            <Button key={t.key} kind={tab === t.key ? "navy" : "ghost"} small onClick={() => setTab(t.key)}>
              {t.label}{n !== null ? ` (${n})` : ""}
            </Button>
          );
        })}
      </div>

      {error && <ErrorBox message={error} onRetry={() => void load()} />}
      {!data && !error && <SkeletonCards count={3} lines={3} />}

      {data && (
        <Panel pad={false}>
          <div style={{ overflowX: "auto" }}>
            <table className="adm-table">
              <thead>
                <tr><th>Date</th><th>Institution</th><th>Requested by</th><th>Participants</th><th>Status</th><th /></tr>
              </thead>
              <tbody>
                {data.activities.map(a => (
                  <tr key={a.id}>
                    <td style={{ whiteSpace: "nowrap" }}>
                      {fmtDate(a.eventDate)}
                      <div style={{ color: COLORS.mutedText, fontSize: "0.74rem" }}>{a.timeRange}</div>
                    </td>
                    <td style={{ fontWeight: 700, minWidth: 200 }}>{a.institution}</td>
                    <td style={{ minWidth: 150 }}>
                      {a.teacherName || <span style={{ color: COLORS.mutedText }}>—</span>}
                      {a.teacherEmail && <div style={{ color: COLORS.mutedText, fontSize: "0.74rem", wordBreak: "break-all" }}>{a.teacherEmail}</div>}
                      {a.teacherContact && <div style={{ color: COLORS.mutedText, fontSize: "0.74rem" }}>{a.teacherContact}</div>}
                    </td>
                    <td style={{ minWidth: 150 }}>
                      {a.hasHeadcounts ? <strong>{totalHeadcount(a)}</strong> : <span style={{ color: COLORS.mutedText }}>No counts yet</span>}
                      <div style={{ color: COLORS.mutedText, fontSize: "0.74rem" }}>{a.groups.join(", ")}</div>
                    </td>
                    <td>
                      <Badge tone={STATUS_TONE[a.status]}>{STATUS_LABEL[a.status]}</Badge>
                      {a.statusReason && <div style={{ color: COLORS.mutedText, fontSize: "0.74rem", marginTop: 4, maxWidth: 200 }}>{a.statusReason}</div>}
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                        {(a.status === "pending" || a.status === "rejected") && (
                          <Button kind="success" small onClick={() => setDialog({ kind: "approve", activity: a })}>Approve</Button>
                        )}
                        {a.status === "pending" && <DangerButton onClick={() => setDialog({ kind: "reject", activity: a })}>Reject</DangerButton>}
                        {a.status === "approved" && <DangerButton onClick={() => setDialog({ kind: "cancel", activity: a })}>Cancel</DangerButton>}
                        <Button kind="navy" small onClick={() => setDialog({ kind: "details", id: a.id })}>Details</Button>
                        <Button kind="ghost" small onClick={() => setDialog({ kind: "form", activity: a })}>Edit</Button>
                        <DangerButton onClick={() => setDialog({ kind: "delete", activity: a })}>Delete</DangerButton>
                      </div>
                    </td>
                  </tr>
                ))}
                {data.activities.length === 0 && (
                  <tr><td colSpan={6} style={{ textAlign: "center", padding: "32px 0", color: COLORS.mutedText }}>
                    {tab === "pending" ? "No requests waiting for approval." : "Nothing here yet."}
                  </td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {dialog?.kind === "form" && (
        <ActivityFormModal activity={dialog.activity} onClose={() => setDialog(null)} onSaved={() => void load()} toast={show} />
      )}
      {detailsActivity && <DetailsModal a={detailsActivity} onClose={() => setDialog(null)} />}
      {dialog?.kind === "blocked" && <UnavailableModal onClose={() => setDialog(null)} onChanged={() => void load()} toast={show} />}

      {dialog?.kind === "approve" && (
        <Confirm
          title="Approve request"
          message={`Approve "${dialog.activity.institution}" on ${fmtDate(dialog.activity.eventDate)}? It goes on the public calendar${dialog.activity.teacherEmail ? " and the teacher is emailed" : ""}.`}
          confirmLabel="Approve"
          danger={false}
          busy={busy}
          onConfirm={() => void act(() => api.cdspApprove(dialog.activity.id), "Request approved.")}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "reject" && (
        <ReasonModal
          title="Reject request"
          intro={`Reject "${dialog.activity.institution}" on ${fmtDate(dialog.activity.eventDate)}? The teacher is emailed${dialog.activity.teacherEmail ? "" : " (no email on file)"}. You can add a reason.`}
          required={false}
          confirmLabel="Reject request"
          busy={busy}
          onConfirm={reason => void act(() => api.cdspReject(dialog.activity.id, reason), "Request rejected.")}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "cancel" && (
        <ReasonModal
          title="Cancel activity"
          intro={`Cancel "${dialog.activity.institution}" on ${fmtDate(dialog.activity.eventDate)}? It stays on the public calendar marked as cancelled and the teacher is emailed the reason.`}
          required
          confirmLabel="Cancel activity"
          busy={busy}
          onConfirm={reason => void act(() => api.cdspCancel(dialog.activity.id, reason), "Activity cancelled.")}
          onCancel={() => setDialog(null)}
        />
      )}
      {dialog?.kind === "delete" && (
        <Confirm
          title="Delete"
          message={
            dialog.activity.status === "approved"
              ? `Delete "${dialog.activity.institution}" (${fmtDate(dialog.activity.eventDate)})? It is on the public calendar and will disappear from it. The teacher is NOT emailed (use Cancel if they should be told). This can't be undone.`
              : `Delete "${dialog.activity.institution}" (${fmtDate(dialog.activity.eventDate)})? This can't be undone.`
          }
          confirmLabel="Delete"
          busy={busy}
          onConfirm={() => void act(() => api.cdspDelete(dialog.activity.id), "Deleted.")}
          onCancel={() => setDialog(null)}
        />
      )}
    </>
  );
}