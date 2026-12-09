import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "../Admin/adminApi";
import type { AdminEmployer, EmployerStatus, EmployersPage } from "../Admin/adminApi";
import { Badge, Button, ConfirmModal, ErrorBox, Modal, Panel, COLORS, fmtDateTime, inputStyle, useToast } from "../Admin/adminUi";
import { SkeletonTable } from "../components/Skeleton";

type Tab = EmployerStatus | "all";
type ActionKind = "approve" | "reject" | "disable" | "enable" | "delete";

const TABS: { key: Tab; label: string }[] = [
  { key: "pending", label: "Pending" },
  { key: "approved", label: "Approved" },
  { key: "rejected", label: "Rejected" },
  { key: "disabled", label: "Disabled" },
  { key: "all", label: "All" },
];

const TONE: Record<EmployerStatus, "amber" | "green" | "red" | "gray"> = {
  pending: "amber",
  approved: "green",
  rejected: "red",
  disabled: "gray",
};

const fmtSize = (bytes: number): string =>
  bytes <= 0 ? "" : bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;

export default function AdminEmployers() {
  const { node: toastNode, show } = useToast();

  const [tab, setTab] = useState<Tab>("pending");
  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [data, setData] = useState<EmployersPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [selected, setSelected] = useState<AdminEmployer | null>(null);
  const [action, setAction] = useState<{ kind: ActionKind; employer: AdminEmployer } | null>(null);
  const [note, setNote] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const requestId = useRef(0);

  const load = useCallback(async () => {
    const id = ++requestId.current;
    setLoading(true);
    setError(null);
    try {
      const res = await api.employers(tab, search);
      if (id === requestId.current) setData(res);
    } catch (e) {
      if (id === requestId.current) setError((e as Error).message);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, [tab, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const openAction = (kind: ActionKind, employer: AdminEmployer) => {
    setNote("");
    setActionError(null);
    setAction({ kind, employer });
  };

  const closeAction = () => {
    if (busy) return;
    setAction(null);
    setActionError(null);
  };

  const run = async () => {
    if (!action) return;
    const { kind, employer } = action;
    const text = note.trim();

    if (kind === "reject" && !text) {
      setActionError("Please write a reason. The employer will see it.");
      return;
    }

    setBusy(true);
    setActionError(null);
    try {
      if (kind === "delete") {
        await api.deleteEmployer(employer.userId);
        show(`${employer.name || employer.email} was permanently deleted.`);
        setAction(null);
        setSelected(null);
        await load();
        return;
      }

      const res =
        kind === "approve" ? await api.approveEmployer(employer.userId)
        : kind === "reject" ? await api.rejectEmployer(employer.userId, text)
        : kind === "disable" ? await api.disableEmployer(employer.userId, text)
        : await api.enableEmployer(employer.userId);

      const verb = { approve: "approved", reject: "rejected", disable: "disabled", enable: "re-enabled" }[kind];
      show(`${employer.name || employer.email} was ${verb}.`);
      if (res.emailSent === false) {
        show(`The email was not sent: ${res.emailError ?? "unknown error"}. Tell the employer yourself.`, "error");
      }

      setAction(null);
      setSelected(null);
      await load();
    } catch (e) {
      setActionError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const employers = data?.employers ?? [];
  const counts = data?.counts ?? {};

  return (
    <div>
      {toastNode}

      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, flexWrap: "wrap", marginBottom: 16 }}>
        <h1 style={{ margin: 0, fontFamily: "'Playfair Display', serif", color: COLORS.navy, fontSize: "1.6rem" }}>Employers</h1>
        <form
          onSubmit={e => { e.preventDefault(); setSearch(searchInput.trim()); }}
          style={{ display: "flex", gap: 8, flexWrap: "wrap" }}
        >
          <input
            value={searchInput}
            onChange={e => setSearchInput(e.target.value)}
            placeholder="Search name or email"
            maxLength={100}
            style={{ ...inputStyle, width: 240 }}
          />
          <Button kind="navy" type="submit">Search</Button>
          {search && (
            <Button kind="ghost" onClick={() => { setSearchInput(""); setSearch(""); }}>Clear</Button>
          )}
        </form>
      </div>

      <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }}>
        {TABS.map(t => (
          <Button key={t.key} kind={tab === t.key ? "navy" : "ghost"} small onClick={() => setTab(t.key)}>
            {t.label} ({counts[t.key] ?? 0})
          </Button>
        ))}
      </div>

      {error && <ErrorBox message={error} onRetry={() => void load()} />}

      <Panel pad={false}>
        <div style={{ overflowX: "auto" }}>
          <table className="adm-table">
            <thead>
              <tr>
                <th>NAME</th>
                <th>EMAIL</th>
                <th>POSITION</th>
                <th>DOCUMENTS</th>
                <th>REGISTERED</th>
                <th>STATUS</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {loading && employers.length === 0 && (
                <tr><td colSpan={7} style={{ padding: 0 }}><SkeletonTable rows={6} cols={6} /></td></tr>
              )}
              {!loading && !error && employers.length === 0 && (
                <tr><td colSpan={7} style={{ textAlign: "center", color: COLORS.mutedText, padding: 28 }}>No employers here.</td></tr>
              )}
              {employers.map(emp => (
                <tr key={emp.userId}>
                  <td style={{ fontWeight: 700 }}>{emp.name || "—"}</td>
                  <td>{emp.email}</td>
                  <td>{emp.position || "—"}</td>
                  <td>{emp.documents.length}</td>
                  <td>{fmtDateTime(emp.registeredAt)}</td>
                  <td><Badge tone={TONE[emp.status]}>{emp.status}</Badge></td>
                  <td style={{ textAlign: "right" }}>
                    <Button kind="navy" small onClick={() => setSelected(emp)}>Review</Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      {selected && (
        <Modal title={selected.name || selected.email} subtitle={selected.email} onClose={() => setSelected(null)}>
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <div style={{ display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center" }}>
              <Badge tone={TONE[selected.status]}>{selected.status}</Badge>
              <span style={{ color: COLORS.bodyText, fontSize: "0.84rem" }}>
                Position: <strong style={{ color: COLORS.navy }}>{selected.position || "—"}</strong>
              </span>
              <span style={{ color: COLORS.bodyText, fontSize: "0.84rem" }}>
                Registered: {fmtDateTime(selected.registeredAt)}
              </span>
              {selected.reviewedAt && (
                <span style={{ color: COLORS.bodyText, fontSize: "0.84rem" }}>Last review: {fmtDateTime(selected.reviewedAt)}</span>
              )}
            </div>

            {selected.reviewNote && (
              <div style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "10px 14px", fontSize: "0.86rem", color: COLORS.navy }}>
                <strong>Note:</strong> {selected.reviewNote}
              </div>
            )}

            <div>
              <div style={{ fontSize: "0.7rem", fontWeight: 800, letterSpacing: 2, textTransform: "uppercase", color: COLORS.red, marginBottom: 8 }}>
                Documents ({selected.documents.length})
              </div>
              {selected.documents.length === 0 ? (
                <p style={{ margin: 0, color: COLORS.mutedText, fontSize: "0.86rem" }}>
                  No documents added yet. Don't approve an employer without documents.
                </p>
              ) : (
                <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
                  {selected.documents.map(d => (
                    <li
                      key={d.id}
                      style={{ display: "flex", gap: 10, alignItems: "center", flexWrap: "wrap", border: `1.5px solid ${COLORS.border}`, borderRadius: 8, padding: "8px 12px", fontSize: "0.86rem", color: COLORS.navy }}
                    >
                      <span style={{ flex: 1, minWidth: 160, wordBreak: "break-word" }}>
                        {d.name}
                        {fmtSize(d.size) && <span style={{ color: COLORS.mutedText }}> · {fmtSize(d.size)}</span>}
                      </span>
                      <a href={d.url} target="_blank" rel="noopener noreferrer" style={{ color: COLORS.red, fontWeight: 700, textDecoration: "none" }}>
                        Open
                      </a>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div>
              <div style={{ fontSize: "0.7rem", fontWeight: 800, letterSpacing: 2, textTransform: "uppercase", color: COLORS.red, marginBottom: 8 }}>
                Companies
              </div>
              <p style={{ margin: 0, color: COLORS.bodyText, fontSize: "0.86rem" }}>
                {selected.companies.length ? selected.companies.join(", ") : "None yet."}
              </p>
            </div>

            <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", flexWrap: "wrap", borderTop: "1.5px solid #f0f2f8", paddingTop: 16 }}>
              <Button kind="ghost" onClick={() => setSelected(null)}>Close</Button>
              {selected.status === "pending" && (
                <>
                  <Button kind="danger" onClick={() => openAction("reject", selected)}>Reject…</Button>
                  <Button kind="success" onClick={() => openAction("approve", selected)}>Approve</Button>
                </>
              )}
              {selected.status === "rejected" && (
                <>
                  <Button kind="danger" onClick={() => openAction("delete", selected)}>Delete…</Button>
                  <Button kind="success" onClick={() => openAction("approve", selected)}>Approve</Button>
                </>
              )}
              {selected.status === "approved" && (
                <Button kind="danger" onClick={() => openAction("disable", selected)}>Disable…</Button>
              )}
              {selected.status === "disabled" && (
                <Button kind="success" onClick={() => openAction("enable", selected)}>Re-enable</Button>
              )}
            </div>
          </div>
        </Modal>
      )}

      {action && (action.kind === "approve" || action.kind === "enable") && (
        <ConfirmModal
          title={action.kind === "approve" ? "Approve this employer?" : "Re-enable this employer?"}
          message={
            action.kind === "approve"
              ? <>
                  <strong>{action.employer.name || action.employer.email}</strong> will get access to the Employer Dashboard and an approval email.
                  {actionError && <span style={{ display: "block", color: COLORS.red, fontWeight: 700, marginTop: 10 }}>{actionError}</span>}
                </>
              : <>
                  <strong>{action.employer.name || action.employer.email}</strong> will be able to sign in again.
                  {actionError && <span style={{ display: "block", color: COLORS.red, fontWeight: 700, marginTop: 10 }}>{actionError}</span>}
                </>
          }
          confirmText={action.kind === "approve" ? "Approve" : "Re-enable"}
          busy={busy}
          onConfirm={() => void run()}
          onCancel={closeAction}
        />
      )}

      {action && (action.kind === "reject" || action.kind === "disable") && (
        <Modal
          title={action.kind === "reject" ? "Reject this employer" : "Disable this employer"}
          subtitle={action.employer.name || action.employer.email}
          width={480}
          onClose={closeAction}
        >
          <p style={{ color: COLORS.bodyText, lineHeight: 1.6, marginTop: 0, fontSize: "0.9rem" }}>
            {action.kind === "reject"
              ? "The employer receives this reason by email and can add new documents to be reviewed again."
              : "They are signed out right away and can't sign in until you re-enable them. The note is for you only."}
          </p>
          <textarea
            value={note}
            onChange={e => setNote(e.target.value)}
            maxLength={300}
            rows={4}
            placeholder={action.kind === "reject" ? "Reason (required)" : "Note (optional)"}
            style={{ ...inputStyle, resize: "vertical" }}
          />
          <div style={{ color: COLORS.mutedText, fontSize: "0.72rem", textAlign: "right", marginTop: 4 }}>{note.length}/300</div>
          {actionError && <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.85rem", margin: "8px 0 0" }}>{actionError}</p>}
          <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 18 }}>
            <Button kind="ghost" onClick={closeAction}>Cancel</Button>
            <Button kind="danger" disabled={busy} onClick={() => void run()}>
              {busy ? "Please wait…" : action.kind === "reject" ? "Reject" : "Disable"}
            </Button>
          </div>
        </Modal>
      )}

      {action && action.kind === "delete" && (
        <ConfirmModal
          title="Delete this employer permanently?"
          message={
            <>
              <strong>{action.employer.name || action.employer.email}</strong>'s account and documents will be removed for good.
              This can't be undone. They can register again with the same email.
              {actionError && <span style={{ display: "block", color: COLORS.red, fontWeight: 700, marginTop: 10 }}>{actionError}</span>}
            </>
          }
          confirmText="Delete"
          busy={busy}
          onConfirm={() => void run()}
          onCancel={closeAction}
        />
      )}
    </div>
  );
}