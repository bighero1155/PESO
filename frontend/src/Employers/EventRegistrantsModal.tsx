// Read-only list of people registered for an event. Employers can VIEW only; editing is admin-only.
// Deliberately shows limited fields (no email, phone, address or birthday) — R.A. 10173 data minimization.
import { useEffect, useState } from "react";
import type { ActionResult, EventRegistrant } from "./Employer";

interface Props {
  eventName: string;
  load: () => Promise<ActionResult>;
  onClose: () => void;
}

const NAVY = "#1a1d5e";

export default function EventRegistrantsModal({ eventName, load, onClose }: Props) {
  const [rows, setRows] = useState<EventRegistrant[] | null>(null);
  const [error, setError] = useState("");
  const [q, setQ] = useState("");

  useEffect(() => {
    let alive = true;
    load()
      .then((r) => {
        if (!alive) return;
        if (r.success) setRows(r.registrants ?? []);
        else setError(r.error || r.message || "Could not load registrants.");
      })
      .catch(() => alive && setError("Could not load registrants."));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const needle = q.trim().toLowerCase();
  const shown = (rows ?? []).filter(
    (r) =>
      !needle ||
      [r.name, r.education, r.degree, r.preferredOccupation, r.preferredWorkLocation, r.skills.join(" ")]
        .join(" ")
        .toLowerCase()
        .includes(needle),
  );

  const th: React.CSSProperties = { textAlign: "left", padding: "8px 10px", fontSize: 12, color: "#475569", borderBottom: "1px solid #e2e8f0", whiteSpace: "nowrap" };
  const td: React.CSSProperties = { padding: "8px 10px", fontSize: 13, color: "#0f172a", borderBottom: "1px solid #f1f5f9", verticalAlign: "top" };

  return (
    <div
      role="dialog"
      aria-modal="true"
      onClick={onClose}
      style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 1000, padding: 16 }}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        style={{ background: "#fff", fontFamily: "'Source Sans 3', sans-serif", borderRadius: 14, width: "min(1000px, 100%)", maxHeight: "88vh", display: "flex", flexDirection: "column", overflow: "hidden" }}
      >
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #e2e8f0", display: "flex", justifyContent: "space-between", gap: 12 }}>
          <div>
            <div style={{ fontWeight: 700, fontSize: 17, color: NAVY }}>Registered jobseekers</div>
            <div style={{ fontSize: 13, color: "#64748b" }}>
              {eventName} · view only{rows ? ` · ${rows.length} registered` : ""}
            </div>
          </div>
          <button onClick={onClose} aria-label="Close" style={{ border: 0, background: "transparent", fontSize: 22, cursor: "pointer", color: "#64748b" }}>
            ×
          </button>
        </div>

        <div style={{ padding: "12px 20px" }}>
          <input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Search name, course, skill, occupation…"
            style={{ width: "100%", padding: "9px 12px", border: "1px solid #cbd5e1", borderRadius: 8, fontSize: 14, boxSizing: "border-box" }}
          />
        </div>

        <div style={{ overflow: "auto", padding: "0 20px 8px" }}>
          {error ? (
            <div style={{ padding: 16, color: "#b91c1c", background: "#fef2f2", borderRadius: 8 }}>{error}</div>
          ) : rows === null ? (
            <div style={{ padding: 24, color: "#64748b" }}>Loading…</div>
          ) : shown.length === 0 ? (
            <div style={{ padding: 24, color: "#64748b" }}>{rows.length === 0 ? "No one has registered yet." : "No matches."}</div>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  {["Name", "Age", "Gender", "Education", "Employment", "Preferred job", "Location", "Languages", "Skills", "Registered"].map((h) => (
                    <th key={h} style={th}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {shown.map((r, i) => (
                  <tr key={`${r.name}-${i}`}>
                    <td style={{ ...td, fontWeight: 600 }}>{r.name}</td>
                    <td style={td}>{r.age ?? "—"}</td>
                    <td style={td}>{r.gender || "—"}</td>
                    <td style={td}>
                      {r.education || "—"}
                      {r.degree ? <div style={{ color: "#64748b", fontSize: 12 }}>{r.degree}</div> : null}
                      {r.school ? <div style={{ color: "#94a3b8", fontSize: 12 }}>{r.school}</div> : null}
                    </td>
                    <td style={td}>{r.employmentStatus || "—"}</td>
                    <td style={td}>{r.preferredOccupation || "—"}</td>
                    <td style={td}>{r.preferredWorkLocation || "—"}</td>
                    <td style={td}>{r.languages || "—"}</td>
                    <td style={td}>{r.skills.length ? r.skills.join(", ") : "—"}</td>
                    <td style={{ ...td, whiteSpace: "nowrap" }}>{r.registeredOn ? new Date(r.registeredOn).toLocaleDateString() : "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div style={{ padding: "10px 20px", borderTop: "1px solid #e2e8f0", fontSize: 12, color: "#64748b" }}>
          Contact details are not shown. Applicant records can only be edited by PESO administrators.
        </div>
      </div>
    </div>
  );
}