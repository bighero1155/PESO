import { useCallback, useEffect, useState } from "react";
import { api } from "./adminApi";
import type { ContactMessage, ContactPage, ContactStatus } from "./adminApi";
import { Badge, Button, COLORS, ConfirmModal, ErrorBox, Modal, Panel, inputStyle, useToast } from "./adminUi";
import type { ToastFn } from "./adminUi";
import { SkeletonTable } from "../components/Skeleton";

/** Admin → Contact Us: read the messages visitors sent, mark them read / replied, delete them. */

const STATUS_LABEL: Record<ContactStatus, string> = { new: "New", read: "Read", replied: "Replied" };
const STATUS_TONE: Record<ContactStatus, "red" | "gray" | "green"> = { new: "red", read: "gray", replied: "green" };
const TABS: ("" | ContactStatus)[] = ["", "new", "read", "replied"];

/** "Dec 3, 2026, 1:45 PM" in Philippine time. */
function fmtWhen(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-PH", {
    timeZone: "Asia/Manila", year: "numeric", month: "short", day: "numeric", hour: "numeric", minute: "2-digit",
  });
}

export default function AdminContact() {
  const { show, node: toastNode } = useToast();
  const [status, setStatus] = useState<"" | ContactStatus>("");
  const [search, setSearch] = useState("");
  const [appliedSearch, setAppliedSearch] = useState("");
  const [page, setPage] = useState(1);
  const [data, setData] = useState<ContactPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [viewing, setViewing] = useState<ContactMessage | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      setData(await api.contactMessages(status, appliedSearch, page));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [status, appliedSearch, page]);

  useEffect(() => { void load(); }, [load]);

  const counts = data?.counts ?? { new: 0, read: 0, replied: 0 };
  const all = counts.new + counts.read + counts.replied;
  const total = data?.total ?? 0;

  const pickTab = (s: "" | ContactStatus) => { setStatus(s); setPage(1); };
  const runSearch = () => { setAppliedSearch(search.trim()); setPage(1); };

  return (
    <>
      {toastNode}

      <Panel title="Contact messages">
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap", marginBottom: 16 }} role="tablist" aria-label="Filter by status">
          {TABS.map(t => {
            const on = status === t;
            const n = t === "" ? all : counts[t];
            return (
              <button
                key={t || "all"}
                type="button"
                role="tab"
                aria-selected={on}
                onClick={() => pickTab(t)}
                style={{
                  padding: "7px 14px", borderRadius: 99, cursor: "pointer", fontFamily: "inherit",
                  fontSize: "0.82rem", fontWeight: 700,
                  border: `1.5px solid ${on ? COLORS.navy : COLORS.border}`,
                  background: on ? COLORS.navy : "white",
                  color: on ? "white" : COLORS.navy,
                }}
              >
                {t === "" ? "All" : STATUS_LABEL[t]} ({n})
              </button>
            );
          })}
        </div>

        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center" }}>
          <input
            style={{ ...inputStyle, maxWidth: 360 }}
            value={search}
            onChange={e => setSearch(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") runSearch(); }}
            placeholder="Search name, email, subject or message"
          />
          <Button kind="navy" onClick={runSearch}>Search</Button>
          {appliedSearch && <Button kind="ghost" onClick={() => { setSearch(""); setAppliedSearch(""); setPage(1); }}>Clear</Button>}
          <span style={{ color: COLORS.mutedText, fontSize: "0.8rem" }}>
            {loading ? "Loading…" : `${total} message${total === 1 ? "" : "s"}`}
          </span>
        </div>
      </Panel>

      {error && <ErrorBox message={error} onRetry={() => void load()} />}

      <Panel pad={false}>
        <div style={{ overflowX: "auto" }}>
          <table className="adm-table">
            <thead>
              <tr>
                <th>Received</th>
                <th>Name</th>
                <th>Email</th>
                <th>Subject</th>
                <th>Status</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {data?.messages.map(m => {
                const unread = m.status === "new";
                return (
                  <tr key={m.id} style={unread ? { background: "rgba(192,21,26,0.03)" } : undefined}>
                    <td style={{ whiteSpace: "nowrap" }}>{fmtWhen(m.receivedAt)}</td>
                    <td style={{ fontWeight: unread ? 800 : 600, whiteSpace: "nowrap" }}>{m.name}</td>
                    <td style={{ wordBreak: "break-all" }}>{m.email}</td>
                    <td style={{ fontWeight: unread ? 700 : 400, maxWidth: 320 }}>
                      {m.subject}
                      <div style={{ color: COLORS.mutedText, fontSize: "0.76rem", fontWeight: 400, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap", maxWidth: 320 }}>
                        {m.message}
                      </div>
                    </td>
                    <td><Badge tone={STATUS_TONE[m.status]}>{STATUS_LABEL[m.status]}</Badge></td>
                    <td><Button kind="navy" small onClick={() => setViewing(m)}>View</Button></td>
                  </tr>
                );
              })}
              {loading && !data && (
                <tr><td colSpan={6} style={{ padding: 0 }}><SkeletonTable rows={6} cols={5} /></td></tr>
              )}
              {!loading && data && data.messages.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: "center", padding: "32px 0", color: COLORS.mutedText }}>
                    No messages found.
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

      {viewing && (
        <MessageModal
          message={viewing}
          toast={show}
          onClose={() => setViewing(null)}
          onChanged={updated => {
            setViewing(updated);
            void load();
          }}
          onDeleted={() => {
            setViewing(null);
            void load();
          }}
        />
      )}
    </>
  );
}

function MessageModal({ message, toast, onClose, onChanged, onDeleted }: {
  message: ContactMessage;
  toast: ToastFn;
  onClose: () => void;
  onChanged: (m: ContactMessage) => void;
  onDeleted: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [m, setM] = useState(message);

  const change = useCallback(async (status: ContactStatus, quiet = false) => {
    setBusy(true);
    try {
      const res = await api.setContactStatus(m.id, status);
      setM(res.message);
      onChanged(res.message);
      if (!quiet) toast(`Marked as ${STATUS_LABEL[status].toLowerCase()}.`);
    } catch (e) {
      toast((e as Error).message, "error");
    } finally {
      setBusy(false);
    }
  }, [m.id, onChanged, toast]);

  // Opening a new message marks it as read, like an inbox.
  useEffect(() => {
    if (message.status === "new") void change("read", true);
    // Run once, when the message is opened.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const remove = async () => {
    setBusy(true);
    try {
      await api.deleteContactMessage(m.id);
      toast("Message deleted.");
      onDeleted();
    } catch (e) {
      toast((e as Error).message, "error");
      setBusy(false);
      setConfirmDelete(false);
    }
  };

  const replyHref =
    `mailto:${encodeURIComponent(m.email)}?subject=${encodeURIComponent(`Re: ${m.subject}`)}` +
    `&body=${encodeURIComponent(`\n\n---\nOn ${fmtWhen(m.receivedAt)}, ${m.name} wrote:\n${m.message}`)}`;

  return (
    <Modal title={m.subject} subtitle={`${m.name} · ${m.email}`} width={640} onClose={onClose}>
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", marginBottom: 14, fontSize: "0.82rem", color: COLORS.bodyText }}>
        <Badge tone={STATUS_TONE[m.status]}>{STATUS_LABEL[m.status]}</Badge>
        <span>Received {fmtWhen(m.receivedAt)}</span>
        {m.repliedAt && <span>· Replied {fmtWhen(m.repliedAt)}{m.handledBy ? ` by ${m.handledBy}` : ""}</span>}
      </div>

      <div style={{ background: "#f6f7fb", borderRadius: 10, padding: "16px 18px", color: COLORS.navy, fontSize: "0.92rem", lineHeight: 1.7, whiteSpace: "pre-wrap", wordBreak: "break-word", maxHeight: "50vh", overflowY: "auto" }}>
        {m.message}
      </div>

      <p style={{ color: COLORS.mutedText, fontSize: "0.76rem", margin: "10px 0 0" }}>
        The sender's email was verified with a code before the message was sent.
      </p>

      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 20, alignItems: "center" }}>
        <a
          href={replyHref}
          style={{ background: COLORS.navy, color: "white", padding: "10px 20px", borderRadius: 7, fontWeight: 700, fontSize: "0.86rem", textDecoration: "none" }}
        >
          Reply by email
        </a>
        {m.status !== "replied" && (
          <Button kind="success" disabled={busy} onClick={() => void change("replied")}>Mark as replied</Button>
        )}
        {m.status !== "new" && (
          <Button kind="ghost" disabled={busy} onClick={() => void change("new")}>Mark as unread</Button>
        )}
        <Button kind="ghost" disabled={busy} onClick={() => setConfirmDelete(true)} style={{ marginLeft: "auto", color: COLORS.red, borderColor: "rgba(192,21,26,0.35)" }}>
          Delete
        </Button>
      </div>

      {confirmDelete && (
        <ConfirmModal
          title="Delete this message?"
          message={<>The message from <strong>{m.name}</strong> will be permanently removed. This cannot be undone.</>}
          confirmText="Delete"
          danger
          busy={busy}
          onConfirm={() => void remove()}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </Modal>
  );
}
