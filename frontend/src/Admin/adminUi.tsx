/* eslint-disable react-refresh/only-export-components */
import { useCallback, useEffect, useRef, useState } from "react";
import type { ButtonHTMLAttributes, CSSProperties, ReactNode } from "react";

// Shared look for the admin pages (same PESO palette as the public site).

export const COLORS = {
  red: "#c0151a",
  redHover: "#a01015",
  navy: "#1a1d5e",
  gold: "#f5c842",
  green: "#3fae5a",
  greenText: "#2f8a48",
  amberText: "#b8860b",
  bodyText: "#5a5a7a",
  mutedText: "#9a9ab0",
  border: "rgba(26,29,94,0.15)",
};

export const inputStyle: CSSProperties = {
  width: "100%",
  padding: "10px 14px",
  borderRadius: 8,
  border: `1.5px solid ${COLORS.border}`,
  fontSize: "0.92rem",
  fontFamily: "'Source Sans 3', sans-serif",
  color: COLORS.navy,
  outline: "none",
  background: "white",
};

export function fmtDateTime(s: string | null | undefined): string {
  return s ? s.slice(0, 16) : "—";
}

// ── Global styles (fonts + table + responsive) ───────────────────────────────

export function AdminStyles() {
  return (
    <>
      <link
        href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Source+Sans+3:wght@300;400;600;700&display=swap"
        rel="stylesheet"
      />
      <style>{`
        * { box-sizing: border-box; }
        body { margin: 0; font-family: 'Source Sans 3', sans-serif; background: #fdf8f0; }
        @keyframes admFade { from { opacity: 0; transform: translateY(8px); } to { opacity: 1; transform: translateY(0); } }
        @keyframes admSpin { to { transform: rotate(360deg); } }
        .adm-table { width: 100%; border-collapse: collapse; font-size: 0.84rem; }
        .adm-table th { background: ${COLORS.navy}; color: white; padding: 10px 14px; text-align: left; font-size: 0.68rem; letter-spacing: .5px; white-space: nowrap; }
        .adm-table td { padding: 10px 14px; border-bottom: 1px solid #f0f2f8; vertical-align: middle; color: ${COLORS.navy}; }
        .adm-table tbody tr:hover { background: rgba(26,29,94,0.025); }
        .adm-grid { display: grid; gap: 14px; }
        @media (max-width: 900px) {
          .adm input, .adm select, .adm textarea { font-size: 16px !important; }
        }
        @media (max-width: 600px) {
          .adm-main { padding: 16px 12px 60px !important; }
          .adm-modal { padding: 20px 16px !important; }
        }
      `}</style>
    </>
  );
}

// ── Buttons, fields, badges ──────────────────────────────────────────────────

type Kind = "primary" | "navy" | "ghost" | "danger" | "success";

const KIND_STYLE: Record<Kind, CSSProperties> = {
  primary: { background: COLORS.red, color: "white", border: "none" },
  navy: { background: COLORS.navy, color: "white", border: "none" },
  success: { background: COLORS.green, color: "white", border: "none" },
  danger: { background: COLORS.red, color: "white", border: "none" },
  ghost: { background: "white", color: COLORS.navy, border: `1.5px solid ${COLORS.border}` },
};

export function Button({
  kind = "primary",
  small,
  style,
  disabled,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { kind?: Kind; small?: boolean }) {
  return (
    <button
      type="button"
      disabled={disabled}
      style={{
        ...KIND_STYLE[kind],
        padding: small ? "6px 12px" : "10px 20px",
        minHeight: small ? 30 : 40,
        borderRadius: 7,
        fontWeight: 700,
        fontSize: small ? "0.75rem" : "0.86rem",
        fontFamily: "'Source Sans 3', sans-serif",
        cursor: disabled ? "not-allowed" : "pointer",
        opacity: disabled ? 0.6 : 1,
        whiteSpace: "nowrap",
        ...style,
      }}
      {...rest}
    />
  );
}

export function Field({
  label,
  required,
  hint,
  style,
  children,
}: {
  label: string;
  required?: boolean;
  hint?: string;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <div style={{ minWidth: 0, ...style }}>
      <label style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap", marginBottom: 6 }}>
        <span style={{ color: COLORS.navy, fontSize: "0.82rem", fontWeight: 700 }}>
          {label}
          {required && <span style={{ color: COLORS.red }}> *</span>}
        </span>
        {hint && <span style={{ color: COLORS.mutedText, fontSize: "0.72rem" }}>{hint}</span>}
      </label>
      {children}
    </div>
  );
}

type Tone = "green" | "red" | "amber" | "navy" | "gray";

const TONES: Record<Tone, { bg: string; fg: string }> = {
  green: { bg: "rgba(63,174,90,0.12)", fg: "#2a7d40" },
  red: { bg: "rgba(192,21,26,0.09)", fg: COLORS.red },
  amber: { bg: "rgba(245,200,66,0.2)", fg: "#8a6a00" },
  navy: { bg: "rgba(26,29,94,0.08)", fg: COLORS.navy },
  gray: { bg: "#eef0f6", fg: "#6a6a85" },
};

export function Badge({ tone = "navy", title, children }: { tone?: Tone; title?: string; children: ReactNode }) {
  return (
    <span
      title={title}
      style={{
        display: "inline-block",
        padding: "2px 9px",
        margin: "1px 3px 1px 0",
        borderRadius: 99,
        fontSize: "0.7rem",
        fontWeight: 700,
        background: TONES[tone].bg,
        color: TONES[tone].fg,
      }}
    >
      {children}
    </span>
  );
}

export function Panel({
  title,
  actions,
  pad = true,
  style,
  children,
}: {
  title?: string;
  actions?: ReactNode;
  pad?: boolean;
  style?: CSSProperties;
  children: ReactNode;
}) {
  return (
    <section style={{ background: "white", borderRadius: 12, boxShadow: "0 4px 18px rgba(26,29,94,0.07)", marginBottom: 18, overflow: "hidden", ...style }}>
      {(title || actions) && (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 10, flexWrap: "wrap", padding: "14px 20px", borderBottom: "1.5px solid #f0f2f8" }}>
          <span style={{ fontSize: "0.7rem", fontWeight: 800, letterSpacing: 2.5, textTransform: "uppercase", color: COLORS.red }}>{title}</span>
          {actions}
        </div>
      )}
      <div style={{ padding: pad ? "18px 20px" : 0 }}>{children}</div>
    </section>
  );
}

export function ErrorBox({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div style={{ background: "rgba(192,21,26,0.05)", border: "1.5px solid rgba(192,21,26,0.2)", borderRadius: 10, padding: "14px 18px", margin: "0 0 16px" }}>
      <p style={{ color: COLORS.red, fontWeight: 700, fontSize: "0.86rem", margin: onRetry ? "0 0 10px" : 0 }}>{message}</p>
      {onRetry && <Button kind="navy" small onClick={onRetry}>Try again</Button>}
    </div>
  );
}

// ── Modal + confirm ──────────────────────────────────────────────────────────

export function Modal({
  title,
  subtitle,
  width = 720,
  onClose,
  children,
}: {
  title: string;
  subtitle?: string;
  width?: number;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div
      onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}
      style={{ position: "fixed", inset: 0, background: "rgba(10,12,40,0.5)", zIndex: 200, display: "flex", alignItems: "flex-start", justifyContent: "center", padding: "4vh 16px", overflowY: "auto" }}
    >
      <div
        className="adm-modal"
        role="dialog"
        aria-modal="true"
        style={{ background: "white", borderRadius: 14, width: "100%", maxWidth: width, padding: "26px 30px", boxShadow: "0 24px 64px rgba(10,12,40,0.28)", animation: "admFade .2s ease both" }}
      >
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: 12, marginBottom: 18 }}>
          <div style={{ minWidth: 0 }}>
            <h2 style={{ margin: 0, fontFamily: "'Playfair Display', serif", fontSize: "1.3rem", color: COLORS.navy, wordBreak: "break-word" }}>{title}</h2>
            {subtitle && <p style={{ margin: "4px 0 0", color: COLORS.red, fontWeight: 700, fontSize: "0.82rem" }}>{subtitle}</p>}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            style={{ background: "none", border: "none", fontSize: "1.5rem", cursor: "pointer", color: COLORS.mutedText, lineHeight: 1 }}
          >
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmModal({
  title,
  message,
  confirmText,
  danger,
  busy,
  onConfirm,
  onCancel,
}: {
  title: string;
  message: ReactNode;
  confirmText: string;
  danger?: boolean;
  busy?: boolean;
  onConfirm: () => void;
  onCancel: () => void;
}) {
  return (
    <Modal title={title} width={440} onClose={onCancel}>
      <p style={{ color: COLORS.bodyText, lineHeight: 1.6, margin: 0 }}>{message}</p>
      <div style={{ display: "flex", gap: 10, justifyContent: "flex-end", marginTop: 20 }}>
        <Button kind="ghost" onClick={onCancel}>Cancel</Button>
        <Button kind={danger ? "danger" : "success"} disabled={busy} onClick={onConfirm}>
          {busy ? "Please wait…" : confirmText}
        </Button>
      </div>
    </Modal>
  );
}

// ── Toasts ───────────────────────────────────────────────────────────────────

export type ToastFn = (message: string, kind?: "success" | "error") => void;

export function useToast() {
  const [items, setItems] = useState<{ id: number; msg: string; kind: "success" | "error" }[]>([]);
  const counter = useRef(0);

  const show = useCallback<ToastFn>((msg, kind = "success") => {
    const id = ++counter.current;
    setItems(prev => [...prev, { id, msg, kind }]);
    setTimeout(() => setItems(prev => prev.filter(t => t.id !== id)), 5500);
  }, []);

  const node = (
    <div style={{ position: "fixed", top: 76, right: 16, zIndex: 400, display: "flex", flexDirection: "column", gap: 10, maxWidth: "calc(100vw - 32px)" }}>
      {items.map(t => (
        <div
          key={t.id}
          style={{
            background: "white",
            borderRadius: 10,
            padding: "12px 16px",
            minWidth: 240,
            maxWidth: 380,
            boxShadow: "0 8px 28px rgba(10,12,40,0.18)",
            borderLeft: `5px solid ${t.kind === "success" ? COLORS.green : COLORS.red}`,
            color: COLORS.navy,
            fontSize: "0.85rem",
            lineHeight: 1.45,
            animation: "admFade .2s ease both",
          }}
        >
          {t.msg}
        </div>
      ))}
    </div>
  );

  return { node, show };
}