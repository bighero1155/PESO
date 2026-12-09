import { useCallback, useEffect, useState } from "react";
import { api, EDUCATION_LEVELS, educationLabel } from "./adminApi";
import type { AdminEvent, AdminEventPosition, EventInput, EventPositionInput, EventRegistrant } from "./adminApi";
import { Badge, Button, COLORS, ErrorBox, Field, Modal, Panel, inputStyle, useToast } from "./adminUi";
import type { ToastFn } from "./adminUi";
import { SkeletonCards } from "../components/Skeleton";

type EventKind = "fair" | "lra" | "sra";

interface KindLabels {
  label: string;     // "Job fair" / "LRA": used in sentences and titles
  plural: string;    // "job fairs" / "LRAs"
  page: string;      // name of the public page
  example: string;   // placeholder for the name field
  csv: string;       // CSV file name prefix
}

const KINDS: Record<EventKind, KindLabels> = {
  fair: { label: "Job fair", plural: "job fairs", page: "Job Fair", example: "Capiz Job Fair 2026", csv: "JobFair" },
  lra:  { label: "LRA",      plural: "LRAs",      page: "LRA",      example: "Capiz LRA 2026",      csv: "LRA" },
  sra:  { label: "SRA",      plural: "SRAs",      page: "SRA",      example: "Capiz SRA 2026",      csv: "SRA" },
};

function fmtDate(iso: string): string {
  if (!iso) return "—";
  return new Date(iso + "T12:00:00+08:00").toLocaleDateString("en-PH", {
    year: "numeric", month: "short", day: "numeric", timeZone: "Asia/Manila",
  });
}

function todayManila(): string {
  return new Date().toLocaleDateString("en-CA", { timeZone: "Asia/Manila" });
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
  title, message, confirmLabel, busy, onConfirm, onCancel,
}: {
  title: string; message: string; confirmLabel: string; busy: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  return (
    <Modal title={title} width={440} onClose={onCancel}>
      <p style={{ margin: "0 0 20px", color: COLORS.navy, fontSize: "0.9rem", lineHeight: 1.5 }}>{message}</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end" }}>
        <Button kind="ghost" onClick={onCancel}>Cancel</Button>
        <DangerButton onClick={onConfirm} disabled={busy}>{busy ? "Working…" : confirmLabel}</DangerButton>
      </div>
    </Modal>
  );
}

// ── Event form (create / edit) ───────────────────────────────────────────────

function EventFormModal({
  kind, L, event, onClose, onSaved, toast,
}: {
  kind: EventKind; L: KindLabels; event: AdminEvent | null; onClose: () => void; onSaved: () => void; toast: ToastFn;
}) {
  const [f, setF] = useState<EventInput>({
    name: event?.name ?? "",
    imageLink: event?.imageLink ?? "",
    date: event?.date ?? "",
    time: event?.time ?? "",
    venue: event?.venue ?? "",
    deadline: event?.deadline ?? "",
    active: event?.active ?? true,
  });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const set = (p: Partial<EventInput>) => setF(prev => ({ ...prev, ...p }));

  const save = async () => {
    setError(null);
    if (!f.name.trim()) return setError("Name is required.");
    if (!f.date) return setError("Event date is required.");
    if (f.deadline && f.deadline > f.date) return setError("The registration deadline must be on or before the event date.");

    setBusy(true);
    try {
      if (event) await api.updateEvent(kind, event.id, f);
      else await api.createEvent(kind, f);
      toast(event ? `${L.label} updated.` : `${L.label} created.`);
      onSaved();
      onClose();
    } catch (e) {
      setError((e as Error).message);
      setBusy(false);
    }
  };

  return (
    <Modal title={event ? `Edit ${L.label}` : `New ${L.label}`} width={620} onClose={onClose}>
      <div className="adm-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))" }}>
        <div style={{ gridColumn: "1 / -1" }}>
          <Field label="Name" required>
            <input style={inputStyle} value={f.name} maxLength={200} onChange={e => set({ name: e.target.value })} placeholder={`e.g. ${L.example}`} />
          </Field>
        </div>
        <Field label="Event date" required>
          <input style={inputStyle} type="date" value={f.date} onChange={e => set({ date: e.target.value })} />
        </Field>
        <Field label="Time">
          <input style={inputStyle} value={f.time} maxLength={60} onChange={e => set({ time: e.target.value })} placeholder="8:00 AM – 4:00 PM" />
        </Field>
        <div style={{ gridColumn: "1 / -1" }}>
          <Field label="Venue">
            <input style={inputStyle} value={f.venue} maxLength={250} onChange={e => set({ venue: e.target.value })} />
          </Field>
        </div>
        <Field label="Registration deadline">
          <input style={inputStyle} type="date" value={f.deadline} onChange={e => set({ deadline: e.target.value })} />
        </Field>
        <Field label="Poster (Google Drive link)">
          <input style={inputStyle} value={f.imageLink} maxLength={500} onChange={e => set({ imageLink: e.target.value })} placeholder="https://drive.google.com/…" />
        </Field>
      </div>

      <label style={{ display: "flex", gap: 10, alignItems: "center", marginTop: 16, fontSize: "0.86rem", color: COLORS.navy, cursor: "pointer" }}>
        <input type="checkbox" checked={f.active} onChange={e => set({ active: e.target.checked })} />
        Active (shown on the public page and open to employers)
      </label>

      {error && <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.84rem", margin: "14px 0 0" }}>{error}</p>}

      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
        <Button kind="ghost" onClick={onClose}>Cancel</Button>
        <Button kind="navy" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save"}</Button>
      </div>
    </Modal>
  );
}

// ── Positions ────────────────────────────────────────────────────────────────

interface PosForm {
  company: string;
  position: string;
  employerEmail: string;
  minEducationRank: string;
  skills: string;
  description: string;
}

const EMPTY_POS: PosForm = { company: "", position: "", employerEmail: "", minEducationRank: "0", skills: "", description: "" };

function PositionsModal({
  kind, L, event, onClose, onChanged, toast,
}: {
  kind: EventKind; L: KindLabels; event: AdminEvent; onClose: () => void; onChanged: () => void; toast: ToastFn;
}) {
  const [editingId, setEditingId] = useState<number | "new" | null>(null);
  const [f, setF] = useState<PosForm>(EMPTY_POS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [removing, setRemoving] = useState<AdminEventPosition | null>(null);
  const set = (p: Partial<PosForm>) => setF(prev => ({ ...prev, ...p }));

  const startNew = () => { setF(EMPTY_POS); setError(null); setEditingId("new"); };
  const startEdit = (p: AdminEventPosition) => {
    setF({
      company: p.company,
      position: p.position,
      employerEmail: p.employerEmail,
      minEducationRank: String(p.minEducationRank),
      skills: p.requiredSkills.join(", "),
      description: p.description,
    });
    setError(null);
    setEditingId(p.id);
  };

  const save = async () => {
    setError(null);
    if (!f.company.trim()) return setError("Company is required.");
    if (!f.position.trim()) return setError("Position is required.");

    const body: EventPositionInput = {
      company: f.company.trim(),
      position: f.position.trim(),
      employerEmail: f.employerEmail.trim(),
      minEducationRank: Number(f.minEducationRank) || 0,
      requiredSkills: f.skills.split(",").map(s => s.trim()).filter(Boolean),
      description: f.description.trim(),
    };

    setBusy(true);
    try {
      if (editingId === "new") await api.addEventPosition(kind, event.id, body);
      else if (editingId !== null) await api.updateEventPosition(kind, event.id, editingId, body);
      toast("Position saved.");
      setEditingId(null);
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!removing) return;
    setBusy(true);
    try {
      await api.removeEventPosition(kind, event.id, removing.id);
      toast("Position removed.");
      setRemoving(null);
      onChanged();
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal title="Positions" subtitle={event.name} width={860} onClose={onClose}>
      {editingId === null && (
        <div style={{ marginBottom: 14 }}>
          <Button kind="navy" onClick={startNew}>+ Add position</Button>
        </div>
      )}

      {editingId !== null && (
        <div style={{ border: "1.5px solid rgba(26,29,94,0.12)", borderRadius: 10, padding: 16, marginBottom: 16, background: "#fafbff" }}>
          <div className="adm-grid" style={{ gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))" }}>
            <Field label="Company" required>
              <input style={inputStyle} value={f.company} maxLength={150} onChange={e => set({ company: e.target.value })} />
            </Field>
            <Field label="Position" required>
              <input style={inputStyle} value={f.position} maxLength={150} onChange={e => set({ position: e.target.value })} />
            </Field>
            <Field label="Employer email">
              <input style={inputStyle} type="email" value={f.employerEmail} maxLength={254} onChange={e => set({ employerEmail: e.target.value })} />
            </Field>
            <Field label="Minimum education">
              <select style={inputStyle} value={f.minEducationRank} onChange={e => set({ minEducationRank: e.target.value })}>
                <option value="0">Any</option>
                {EDUCATION_LEVELS.map(l => <option key={l.rank} value={l.rank}>{l.label}</option>)}
              </select>
            </Field>
            <div style={{ gridColumn: "1 / -1" }}>
              <Field label="Required skills (comma-separated)">
                <input style={inputStyle} value={f.skills} onChange={e => set({ skills: e.target.value })} placeholder="e.g. Customer service, MS Excel" />
              </Field>
            </div>
            <div style={{ gridColumn: "1 / -1" }}>
              <Field label="Description">
                <textarea style={{ ...inputStyle, minHeight: 70, resize: "vertical" }} value={f.description} maxLength={1000} onChange={e => set({ description: e.target.value })} />
              </Field>
            </div>
          </div>
          {error && <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.84rem", margin: "12px 0 0" }}>{error}</p>}
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 14 }}>
            <Button kind="ghost" onClick={() => setEditingId(null)}>Cancel</Button>
            <Button kind="navy" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save position"}</Button>
          </div>
        </div>
      )}

      <div style={{ overflowX: "auto" }}>
        <table className="adm-table">
          <thead>
            <tr>
              <th>Company</th><th>Position</th><th>Min. education</th><th>Employer email</th><th>Registrants</th><th />
            </tr>
          </thead>
          <tbody>
            {event.positions.map(p => (
              <tr key={p.id}>
                <td style={{ fontWeight: 700 }}>{p.company}</td>
                <td>{p.position}</td>
                <td>{p.minEducationRank ? educationLabel(p.minEducationRank) : "Any"}</td>
                <td style={{ wordBreak: "break-all" }}>{p.employerEmail || <span style={{ color: COLORS.mutedText }}>—</span>}</td>
                <td>{p.registrantCount}</td>
                <td style={{ whiteSpace: "nowrap" }}>
                  <div style={{ display: "flex", gap: 6 }}>
                    <Button kind="navy" small onClick={() => startEdit(p)}>Edit</Button>
                    <DangerButton onClick={() => setRemoving(p)}>Remove</DangerButton>
                  </div>
                </td>
              </tr>
            ))}
            {event.positions.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign: "center", padding: "26px 0", color: COLORS.mutedText }}>No positions yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>

      {removing && (
        <Confirm
          title="Remove position"
          message={`Remove "${removing.position}" (${removing.company}) from this ${L.label}? People already registered for it keep their registration.`}
          confirmLabel="Remove"
          busy={busy}
          onConfirm={() => void remove()}
          onCancel={() => setRemoving(null)}
        />
      )}
    </Modal>
  );
}

// ── Registrants + CSV ────────────────────────────────────────────────────────

function csvCell(v: unknown): string {
  let s = Array.isArray(v) ? v.join("; ") : String(v ?? "");
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;       // stop spreadsheet formula injection
  return `"${s.replace(/"/g, '""')}"`;
}

function downloadRegistrantsCsv(prefix: string, eventName: string, rows: EventRegistrant[]): void {
  const cols: [string, (r: EventRegistrant) => unknown][] = [
    ["Registered", r => r.registeredAt],
    ["Name", r => r.name],
    ["Email", r => r.email],
    ["Contact", r => r.contact],
    ["Address", r => r.address],
    ["Birthday", r => r.birthday],
    ["Sex", r => r.gender],
    ["Civil status", r => r.civilStatus],
    ["Disability", r => r.disability],
    ["Employment", r => r.employmentStatus],
    ["Employment type", r => r.employmentType],
    ["OFW", r => r.ofw],
    ["4Ps", r => r.fourPs],
    ["Education", r => r.education],
    ["School", r => r.school],
    ["Degree", r => r.degree],
    ["Preferred occupation", r => r.preferredOccupation],
    ["Preferred work location", r => r.preferredWorkLocation],
    ["Languages", r => r.languages],
    ["Positions of interest", r => r.positions],
  ];
  const lines = [cols.map(c => csvCell(c[0])).join(",")];
  for (const r of rows) lines.push(cols.map(c => csvCell(c[1](r))).join(","));

  const blob = new Blob(["﻿" + lines.join("\r\n")], { type: "text/csv;charset=utf-8" });
  const safe = eventName.replace(/[^\w-]+/g, "_").slice(0, 60) || "event";
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${prefix}_${safe}_${todayManila()}.csv`;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => { document.body.removeChild(a); URL.revokeObjectURL(url); }, 1000);
}

function RegistrantsModal({ kind, L, event, onClose, toast }: { kind: EventKind; L: KindLabels; event: AdminEvent; onClose: () => void; toast: ToastFn }) {
  const [rows, setRows] = useState<EventRegistrant[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ack, setAck] = useState(false);

  useEffect(() => {
    let live = true;
    api.eventRegistrants(kind, event.id)
      .then(res => { if (live) setRows(res.registrants); })
      .catch(e => { if (live) setError((e as Error).message); });
    return () => { live = false; };
  }, [event.id]);

  return (
    <Modal title="Registrants" subtitle={event.name} width={980} onClose={onClose}>
      {error && <ErrorBox message={error} />}
      {!rows && !error && <SkeletonCards count={3} lines={3} />}

      {rows && (
        <>
          <div style={{ display: "flex", gap: 14, alignItems: "center", flexWrap: "wrap", marginBottom: 14 }}>
            <strong style={{ color: COLORS.navy }}>{rows.length} registrant{rows.length === 1 ? "" : "s"}</strong>
            <label style={{ display: "flex", gap: 8, alignItems: "center", fontSize: "0.78rem", color: COLORS.navy, cursor: "pointer" }}>
              <input type="checkbox" checked={ack} onChange={e => setAck(e.target.checked)} />
              The CSV contains personal data; I will handle it under R.A. 10173.
            </label>
            <div style={{ marginLeft: "auto" }}>
              <Button
                kind="success"
                disabled={!rows.length || !ack}
                onClick={() => { downloadRegistrantsCsv(L.csv, event.name, rows); toast("CSV downloaded."); }}
              >
                Download CSV
              </Button>
            </div>
          </div>

          <div style={{ overflowX: "auto" }}>
            <table className="adm-table">
              <thead>
                <tr><th>Registered</th><th>Name</th><th>Email</th><th>Contact</th><th>Education</th><th>Employment</th><th>Positions of interest</th></tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.registrationId}>
                    <td style={{ whiteSpace: "nowrap" }}>{r.registeredAt}</td>
                    <td style={{ fontWeight: 700, whiteSpace: "nowrap" }}>{r.name}</td>
                    <td style={{ wordBreak: "break-all" }}>{r.email}</td>
                    <td style={{ whiteSpace: "nowrap" }}>{r.contact}</td>
                    <td>{r.education || "—"}</td>
                    <td><Badge tone={r.employmentStatus === "Employed" ? "green" : "amber"}>{r.employmentStatus}</Badge></td>
                    <td style={{ maxWidth: 280 }}>
                      {r.positions.length
                        ? r.positions.map((p, i) => <Badge key={i} tone="navy">{p}</Badge>)
                        : <span style={{ color: COLORS.mutedText }}>—</span>}
                    </td>
                  </tr>
                ))}
                {rows.length === 0 && (
                  <tr><td colSpan={7} style={{ textAlign: "center", padding: "26px 0", color: COLORS.mutedText }}>No registrants yet.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </>
      )}
    </Modal>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

type Dialog =
  | { kind: "form"; event: AdminEvent | null }
  | { kind: "positions"; id: string }
  | { kind: "registrants"; id: string }
  | { kind: "delete"; event: AdminEvent };

function AdminEventsPage({ kind }: { kind: EventKind }) {
  const L = KINDS[kind];
  const { node: toastNode, show } = useToast();

  const [events, setEvents] = useState<AdminEvent[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const res = await api.events(kind);
      setEvents(res.events);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [kind]);

  useEffect(() => { setEvents(null); void load(); }, [load]);

  const toggle = async (ev: AdminEvent) => {
    try {
      await api.setEventActive(kind, ev.id, !ev.active);
      show(ev.active ? `${L.label} switched off.` : `${L.label} switched on.`);
      await load();
    } catch (e) {
      show((e as Error).message, "error");
    }
  };

  const doDelete = async (ev: AdminEvent) => {
    setBusy(true);
    try {
      await api.deleteEvent(kind, ev.id);
      show(`${L.label} deleted.`);
      setDialog(null);
      await load();
    } catch (e) {
      show((e as Error).message, "error");
      setDialog(null);
    } finally {
      setBusy(false);
    }
  };

  const byId = (id: string) => events?.find(e => e.id === id) ?? null;
  const posEvent = dialog?.kind === "positions" ? byId(dialog.id) : null;
  const regEvent = dialog?.kind === "registrants" ? byId(dialog.id) : null;

  return (
    <>
      {toastNode}

      <Panel
        title={L.label === "LRA" ? "LRA (Local Recruitment Activity)" : L.label === "SRA" ? "SRA (Special Recruitment Activity)" : "Job fairs"}
        actions={<Button kind="navy" onClick={() => setDialog({ kind: "form", event: null })}>+ New {L.label}</Button>}
      >
        <p style={{ margin: 0, color: COLORS.bodyText, fontSize: "0.84rem", lineHeight: 1.5 }}>
          Active events appear on the public {L.page} page and are open to approved employers, who can add their own positions.
          One that already has registrations can't be deleted; switch it off instead.
        </p>
      </Panel>

      {error && <ErrorBox message={error} onRetry={() => void load()} />}
      {!events && !error && <SkeletonCards count={3} lines={3} />}

      {events && (
        <Panel pad={false}>
          <div style={{ overflowX: "auto" }}>
            <table className="adm-table">
              <thead>
                <tr>
                  <th>{L.label}</th><th>Date</th><th>Venue</th><th>Deadline</th><th>Positions</th><th>Registrants</th><th>Status</th><th />
                </tr>
              </thead>
              <tbody>
                {events.map(ev => {
                  const past = ev.date < todayManila();
                  return (
                    <tr key={ev.id}>
                      <td style={{ fontWeight: 700, minWidth: 180 }}>{ev.name}</td>
                      <td style={{ whiteSpace: "nowrap" }}>
                        {fmtDate(ev.date)}
                        {ev.time && <div style={{ color: COLORS.mutedText, fontSize: "0.74rem" }}>{ev.time}</div>}
                      </td>
                      <td>{ev.venue || "—"}</td>
                      <td style={{ whiteSpace: "nowrap" }}>{fmtDate(ev.deadline)}</td>
                      <td>{ev.positions.length}</td>
                      <td>{ev.registrantCount}</td>
                      <td>
                        {past ? <Badge tone="gray">Past</Badge>
                          : !ev.active ? <Badge tone="gray">Off</Badge>
                          : ev.closed ? <Badge tone="amber">Registration closed</Badge>
                          : <Badge tone="green">Open</Badge>}
                      </td>
                      <td>
                        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
                          <Button kind="navy" small onClick={() => setDialog({ kind: "positions", id: ev.id })}>Positions</Button>
                          <Button kind="navy" small onClick={() => setDialog({ kind: "registrants", id: ev.id })}>Registrants</Button>
                          <Button kind="ghost" small onClick={() => setDialog({ kind: "form", event: ev })}>Edit</Button>
                          <Button kind="ghost" small onClick={() => void toggle(ev)}>{ev.active ? "Switch off" : "Switch on"}</Button>
                          <DangerButton onClick={() => setDialog({ kind: "delete", event: ev })}>Delete</DangerButton>
                        </div>
                      </td>
                    </tr>
                  );
                })}
                {events.length === 0 && (
                  <tr><td colSpan={8} style={{ textAlign: "center", padding: "32px 0", color: COLORS.mutedText }}>No {L.plural} yet. Create one to get started.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>
      )}

      {dialog?.kind === "form" && (
        <EventFormModal kind={kind} L={L} event={dialog.event} onClose={() => setDialog(null)} onSaved={() => void load()} toast={show} />
      )}
      {posEvent && (
        <PositionsModal kind={kind} L={L} event={posEvent} onClose={() => setDialog(null)} onChanged={() => void load()} toast={show} />
      )}
      {regEvent && <RegistrantsModal kind={kind} L={L} event={regEvent} onClose={() => setDialog(null)} toast={show} />}
      {dialog?.kind === "delete" && (
        <Confirm
          title={`Delete ${L.label}`}
          message={`Delete "${dialog.event.name}" and all its positions? This can't be undone.`}
          confirmLabel="Delete"
          busy={busy}
          onConfirm={() => void doDelete(dialog.event)}
          onCancel={() => setDialog(null)}
        />
      )}
    </>
  );
}

/** Admin → Job Fairs. */
export default function AdminJobFairs() {
  return <AdminEventsPage kind="fair" />;
}

/** Admin → LRA. Same page, same backend (admin/events/lra). */
export function AdminLra() {
  return <AdminEventsPage kind="lra" />;
}

/** Admin → SRA. Same page, same backend (admin/events/sra). */
export function AdminSra() {
  return <AdminEventsPage kind="sra" />;
}