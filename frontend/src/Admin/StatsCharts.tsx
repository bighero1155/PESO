// Dashboard charts for the admin Applicants page. Pure SVG + CSS: no chart library to install.
import { useEffect, useMemo, useState } from "react";
import { COLORS } from "./adminUi";

const PALETTE = ["#1a1d5e", "#c0151a", "#f5c842", "#3fae5a", "#6b7bd6", "#e07a5f", "#2a9d8f", "#8d99ae"];

const MUTED_TRACK = "rgba(26,29,94,0.08)";

function Empty() {
  return <p style={{ margin: 0, color: COLORS.mutedText, fontSize: "0.82rem" }}>No data yet.</p>;
}

/** True one frame after mount, so bars and rings can animate from zero. */
function useGrow(): boolean {
  const [grown, setGrown] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setGrown(true)));
    return () => cancelAnimationFrame(id);
  }, []);
  return grown;
}

const pct = (n: number, total: number): number => (total > 0 ? Math.round((n * 100) / total) : 0);

// ── Trend: smooth area chart with a hover tooltip ────────────────────────────

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

function parseDay(s: string): number {
  const [y, m, d] = s.split("-").map(Number);
  return Date.UTC(y, (m || 1) - 1, d || 1);
}

function dayLabel(ms: number): string {
  const d = new Date(ms);
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}`;
}

/** Fills the days with no applicants (as zero) between the first and last day, newest 45 days at most. */
function fillDays(byDay: Record<string, number>): { ms: number; n: number }[] {
  const keys = Object.keys(byDay).sort();
  if (!keys.length) return [];
  const first = parseDay(keys[0]);
  const last = parseDay(keys[keys.length - 1]);
  const DAY = 86_400_000;
  const start = Math.max(first, last - 44 * DAY);
  const out: { ms: number; n: number }[] = [];
  for (let t = start; t <= last; t += DAY) {
    const d = new Date(t);
    const key = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}-${String(d.getUTCDate()).padStart(2, "0")}`;
    out.push({ ms: t, n: byDay[key] ?? 0 });
  }
  return out;
}

export function TrendChart({ byDay }: { byDay: Record<string, number> }) {
  const [hover, setHover] = useState<number | null>(null);
  const days = useMemo(() => fillDays(byDay), [byDay]);
  if (!days.length) return <Empty />;

  const W = 600;
  const H = 190;
  const padT = 16;
  const padB = 6;
  const peak = Math.max(...days.map(d => d.n), 1);
  const top = peak <= 4 ? 4 : Math.ceil(peak * 1.15);
  const total = days.reduce((s, d) => s + d.n, 0);
  const best = days.reduce((a, b) => (b.n > a.n ? b : a), days[0]);
  const avg = total / days.length;

  const x = (i: number) => (days.length === 1 ? W / 2 : (i / (days.length - 1)) * W);
  const y = (n: number) => padT + (1 - n / top) * (H - padT - padB);

  let line = `M ${x(0)} ${y(days[0].n)}`;
  for (let i = 1; i < days.length; i++) {
    const cx = (x(i - 1) + x(i)) / 2;
    line += ` C ${cx} ${y(days[i - 1].n)} ${cx} ${y(days[i].n)} ${x(i)} ${y(days[i].n)}`;
  }
  const area = `${line} L ${x(days.length - 1)} ${H} L ${x(0)} ${H} Z`;

  const ticks = [0, 0.5, 1].map(f => Math.round(top * f));
  const hv = hover !== null ? days[hover] : null;
  const hx = hover !== null ? (x(hover) / W) * 100 : 0;
  const hy = hv ? y(hv.n) : 0;

  const onMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    if (!r.width) return;
    const f = Math.min(1, Math.max(0, (e.clientX - r.left) / r.width));
    setHover(days.length === 1 ? 0 : Math.round(f * (days.length - 1)));
  };

  const mid = days[Math.floor((days.length - 1) / 2)];

  return (
    <div>
      <div style={{ display: "flex", gap: 22, flexWrap: "wrap", marginBottom: 14 }}>
        {[
          ["In this period", String(total)],
          ["Busiest day", best.n ? `${dayLabel(best.ms)} · ${best.n}` : "—"],
          ["Daily average", avg.toFixed(1)],
        ].map(([label, value]) => (
          <div key={label}>
            <div style={{ fontSize: "0.62rem", fontWeight: 800, letterSpacing: 1.8, textTransform: "uppercase", color: COLORS.mutedText }}>{label}</div>
            <div style={{ fontSize: "1.05rem", fontWeight: 800, color: COLORS.navy }}>{value}</div>
          </div>
        ))}
      </div>

      <div style={{ paddingLeft: 30 }}>
        <div
          style={{ position: "relative", height: H }}
          onMouseMove={onMove}
          onMouseLeave={() => setHover(null)}
        >
          <svg width="100%" height={H} viewBox={`0 0 ${W} ${H}`} preserveAspectRatio="none" style={{ display: "block", overflow: "visible" }}>
            <defs>
              <linearGradient id="trendFill" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor={COLORS.red} stopOpacity="0.28" />
                <stop offset="100%" stopColor={COLORS.red} stopOpacity="0.02" />
              </linearGradient>
            </defs>
            {[0, 0.5, 1].map(f => (
              <line key={f} x1="0" x2={W} y1={y(top * f)} y2={y(top * f)} stroke="rgba(26,29,94,0.1)" strokeDasharray="4 4" vectorEffect="non-scaling-stroke" />
            ))}
            <path d={area} fill="url(#trendFill)" />
            <path d={line} fill="none" stroke={COLORS.red} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
            {hover !== null && (
              <line x1={x(hover)} x2={x(hover)} y1="0" y2={H} stroke="rgba(26,29,94,0.25)" vectorEffect="non-scaling-stroke" />
            )}
          </svg>

          {ticks.map((t, i) => (
            <span
              key={i}
              style={{ position: "absolute", left: -30, width: 24, textAlign: "right", top: y(t) - 7, fontSize: "0.66rem", color: COLORS.mutedText }}
            >
              {t}
            </span>
          ))}

          {days.length <= 31 && days.map((d, i) => (
            <span
              key={d.ms}
              style={{ position: "absolute", left: `${(x(i) / W) * 100}%`, top: y(d.n), width: 8, height: 8, marginLeft: -4, marginTop: -4, borderRadius: "50%", background: "white", border: `2px solid ${COLORS.red}`, pointerEvents: "none" }}
            />
          ))}

          {hv && (
            <>
              <span
                style={{ position: "absolute", left: `${hx}%`, top: hy, width: 14, height: 14, marginLeft: -7, marginTop: -7, borderRadius: "50%", background: COLORS.red, border: "3px solid white", boxShadow: "0 2px 8px rgba(0,0,0,0.25)", pointerEvents: "none" }}
              />
              <div
                style={{
                  position: "absolute",
                  left: `${hx}%`,
                  top: Math.max(hy - 52, 0),
                  transform: `translateX(${hx > 80 ? "-100%" : hx < 20 ? "0" : "-50%"})`,
                  background: COLORS.navy,
                  color: "white",
                  borderRadius: 8,
                  padding: "6px 10px",
                  fontSize: "0.74rem",
                  whiteSpace: "nowrap",
                  pointerEvents: "none",
                  boxShadow: "0 6px 18px rgba(26,29,94,0.3)",
                }}
              >
                <div style={{ opacity: 0.7 }}>{dayLabel(hv.ms)}</div>
                <strong>{hv.n} applicant{hv.n === 1 ? "" : "s"}</strong>
              </div>
            </>
          )}
        </div>

        <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.7rem", color: COLORS.mutedText, marginTop: 6 }}>
          <span>{dayLabel(days[0].ms)}</span>
          {days.length > 4 && <span>{dayLabel(mid.ms)}</span>}
          <span>{dayLabel(days[days.length - 1].ms)}</span>
        </div>
      </div>
    </div>
  );
}

// ── Donut (pie) with a legend ────────────────────────────────────────────────

export function Donut({
  entries,
  colors = PALETTE,
  centerLabel = "Total",
}: {
  entries: [string, number][];
  colors?: string[];
  centerLabel?: string;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const grown = useGrow();
  const items = entries.filter(([, n]) => n > 0);
  const total = items.reduce((s, [, n]) => s + n, 0);
  if (!total) return <Empty />;

  const SIZE = 148;
  const STROKE = 20;
  const R = (SIZE - STROKE) / 2;
  const CIRC = 2 * Math.PI * R;
  const GAP = items.length > 1 ? 3 : 0;

  let offset = 0;
  const arcs = items.map(([label, n], i) => {
    const len = (n / total) * CIRC;
    const arc = { label, n, i, len: Math.max(len - GAP, 0.5), offset };
    offset += len;
    return arc;
  });

  const active = hover !== null ? items[hover] : null;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 20, flexWrap: "wrap", justifyContent: "center" }}>
      <div style={{ position: "relative", width: SIZE, height: SIZE, flexShrink: 0 }}>
        <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ transform: "rotate(-90deg)" }}>
          <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke={MUTED_TRACK} strokeWidth={STROKE} />
          {arcs.map(a => (
            <circle
              key={a.label}
              cx={SIZE / 2}
              cy={SIZE / 2}
              r={R}
              fill="none"
              stroke={colors[a.i % colors.length]}
              strokeWidth={hover === a.i ? STROKE + 4 : STROKE}
              strokeDasharray={`${grown ? a.len : 0} ${CIRC}`}
              strokeDashoffset={-a.offset}
              opacity={hover === null || hover === a.i ? 1 : 0.35}
              style={{ transition: "stroke-dasharray .7s ease, opacity .15s, stroke-width .15s", cursor: "pointer" }}
              onMouseEnter={() => setHover(a.i)}
              onMouseLeave={() => setHover(null)}
            />
          ))}
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", pointerEvents: "none", textAlign: "center", padding: 24 }}>
          <div style={{ fontSize: "1.55rem", fontWeight: 900, color: COLORS.navy, lineHeight: 1 }}>{active ? active[1] : total}</div>
          <div style={{ fontSize: "0.64rem", color: COLORS.mutedText, marginTop: 4, lineHeight: 1.2 }}>
            {active ? `${active[0]} · ${pct(active[1], total)}%` : centerLabel}
          </div>
        </div>
      </div>

      <ul style={{ listStyle: "none", margin: 0, padding: 0, flex: "1 1 120px", minWidth: 120 }}>
        {items.map(([label, n], i) => (
          <li
            key={label}
            onMouseEnter={() => setHover(i)}
            onMouseLeave={() => setHover(null)}
            style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0", fontSize: "0.8rem", color: COLORS.navy, opacity: hover === null || hover === i ? 1 : 0.45, transition: "opacity .15s" }}
          >
            <span style={{ width: 10, height: 10, borderRadius: 3, background: colors[i % colors.length], flexShrink: 0 }} />
            <span style={{ flex: 1, minWidth: 0, wordBreak: "break-word" }}>{label}</span>
            <strong>{n}</strong>
            <span style={{ color: COLORS.mutedText, width: 34, textAlign: "right" }}>{pct(n, total)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Column chart (vertical bars) ─────────────────────────────────────────────

export function ColumnChart({ entries, height = 150 }: { entries: [string, number][]; height?: number }) {
  const grown = useGrow();
  if (!entries.length || entries.every(([, n]) => n === 0)) return <Empty />;
  const max = Math.max(...entries.map(e => e[1]), 1);
  const topIndex = entries.reduce((best, e, i) => (e[1] > entries[best][1] ? i : best), 0);

  return (
    <div style={{ display: "flex", gap: 8, alignItems: "flex-end", height: height + 40 }}>
      {entries.map(([label, n], i) => (
        <div key={label} title={`${label}: ${n}`} style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-end", height: "100%" }}>
          <span style={{ fontSize: "0.74rem", fontWeight: 800, color: n ? COLORS.navy : COLORS.mutedText, marginBottom: 4 }}>{n}</span>
          <div
            style={{
              width: "100%",
              maxWidth: 38,
              height: grown ? Math.max((n / max) * height, n ? 6 : 3) : 3,
              borderRadius: "6px 6px 2px 2px",
              background: n === 0 ? MUTED_TRACK : i === topIndex ? `linear-gradient(180deg, ${COLORS.red}, #e2575b)` : `linear-gradient(180deg, #4a52b8, ${COLORS.navy})`,
              transition: "height .7s ease",
            }}
          />
          <span style={{ fontSize: "0.66rem", color: COLORS.mutedText, marginTop: 6, textAlign: "center", lineHeight: 1.2 }}>{label}</span>
        </div>
      ))}
    </div>
  );
}

// ── Horizontal bars with percentages ─────────────────────────────────────────

export function HBars({ entries, color = COLORS.navy, showPercent = true }: { entries: [string, number][]; color?: string; showPercent?: boolean }) {
  const grown = useGrow();
  if (!entries.length) return <Empty />;
  const max = Math.max(...entries.map(e => e[1]), 1);
  const total = entries.reduce((s, e) => s + e[1], 0);

  return (
    <div>
      {entries.map(([label, n]) => (
        <div key={label} style={{ marginBottom: 12 }}>
          <div style={{ display: "flex", justifyContent: "space-between", gap: 10, fontSize: "0.8rem", color: COLORS.navy, marginBottom: 4 }}>
            <span style={{ minWidth: 0, wordBreak: "break-word" }}>{label}</span>
            <span style={{ whiteSpace: "nowrap" }}>
              <strong>{n}</strong>
              {showPercent && <span style={{ color: COLORS.mutedText }}> · {pct(n, total)}%</span>}
            </span>
          </div>
          <div style={{ height: 9, background: MUTED_TRACK, borderRadius: 5, overflow: "hidden" }}>
            <div style={{ width: grown ? `${(n / max) * 100}%` : 0, height: "100%", background: `linear-gradient(90deg, ${color}, ${color}bb)`, borderRadius: 5, transition: "width .7s ease" }} />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Ranked list (top positions) ──────────────────────────────────────────────

const MEDALS = ["#f5c842", "#b8bcc8", "#d9955a"];

export function RankedList({ entries }: { entries: [string, number][] }) {
  const grown = useGrow();
  if (!entries.length) return <Empty />;
  const max = Math.max(...entries.map(e => e[1]), 1);

  return (
    <ol style={{ listStyle: "none", margin: 0, padding: 0 }}>
      {entries.map(([label, n], i) => (
        <li key={label} style={{ display: "flex", alignItems: "center", gap: 12, marginBottom: 12 }}>
          <span
            style={{
              width: 26,
              height: 26,
              borderRadius: "50%",
              flexShrink: 0,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              fontSize: "0.74rem",
              fontWeight: 900,
              background: i < 3 ? MEDALS[i] : MUTED_TRACK,
              color: i < 3 ? COLORS.navy : COLORS.bodyText,
            }}
          >
            {i + 1}
          </span>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ display: "flex", justifyContent: "space-between", gap: 8, fontSize: "0.8rem", color: COLORS.navy, marginBottom: 4 }}>
              <span style={{ minWidth: 0, wordBreak: "break-word" }}>{label}</span>
              <strong>{n}</strong>
            </div>
            <div style={{ height: 6, background: MUTED_TRACK, borderRadius: 4, overflow: "hidden" }}>
              <div style={{ width: grown ? `${(n / max) * 100}%` : 0, height: "100%", background: `linear-gradient(90deg, ${COLORS.red}, #e2575b)`, borderRadius: 4, transition: "width .7s ease" }} />
            </div>
          </div>
        </li>
      ))}
    </ol>
  );
}

// ── One stacked bar (referral email results) ─────────────────────────────────

export function StackedBar({ entries }: { entries: { label: string; n: number; color: string }[] }) {
  const grown = useGrow();
  const items = entries.filter(e => e.n > 0);
  const total = items.reduce((s, e) => s + e.n, 0);
  if (!total) return <Empty />;

  return (
    <div>
      <div style={{ display: "flex", height: 18, borderRadius: 9, overflow: "hidden", gap: 2, background: MUTED_TRACK }}>
        {items.map(e => (
          <div
            key={e.label}
            title={`${e.label}: ${e.n}`}
            style={{ width: grown ? `${(e.n / total) * 100}%` : 0, background: e.color, transition: "width .7s ease" }}
          />
        ))}
      </div>
      <ul style={{ listStyle: "none", margin: "16px 0 0", padding: 0 }}>
        {items.map(e => (
          <li key={e.label} style={{ display: "flex", alignItems: "center", gap: 8, padding: "5px 0", fontSize: "0.8rem", color: COLORS.navy }}>
            <span style={{ width: 10, height: 10, borderRadius: 3, background: e.color, flexShrink: 0 }} />
            <span style={{ flex: 1 }}>{e.label}</span>
            <strong>{e.n}</strong>
            <span style={{ color: COLORS.mutedText, width: 34, textAlign: "right" }}>{pct(e.n, total)}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

// ── Ring gauges (share of applicants, e.g. OFW / 4Ps / PWD) ──────────────────

export function RingGauges({ items, total }: { items: { label: string; n: number; color: string }[]; total: number }) {
  const grown = useGrow();
  const SIZE = 84;
  const STROKE = 9;
  const R = (SIZE - STROKE) / 2;
  const CIRC = 2 * Math.PI * R;

  return (
    <div style={{ display: "flex", gap: 18, flexWrap: "wrap", justifyContent: "space-around" }}>
      {items.map(it => {
        const p = pct(it.n, total);
        return (
          <div key={it.label} style={{ textAlign: "center", minWidth: 84 }}>
            <div style={{ position: "relative", width: SIZE, height: SIZE, margin: "0 auto" }}>
              <svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ transform: "rotate(-90deg)" }}>
                <circle cx={SIZE / 2} cy={SIZE / 2} r={R} fill="none" stroke={MUTED_TRACK} strokeWidth={STROKE} />
                <circle
                  cx={SIZE / 2}
                  cy={SIZE / 2}
                  r={R}
                  fill="none"
                  stroke={it.color}
                  strokeWidth={STROKE}
                  strokeLinecap={p > 0 ? "round" : "butt"}
                  strokeDasharray={`${grown ? (p / 100) * CIRC : 0} ${CIRC}`}
                  style={{ transition: "stroke-dasharray .8s ease" }}
                />
              </svg>
              <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", fontSize: "1.05rem", fontWeight: 900, color: COLORS.navy }}>
                {p}%
              </div>
            </div>
            <div style={{ fontSize: "0.78rem", fontWeight: 700, color: COLORS.navy, marginTop: 8 }}>{it.label}</div>
            <div style={{ fontSize: "0.7rem", color: COLORS.mutedText }}>{it.n} of {total}</div>
          </div>
        );
      })}
    </div>
  );
}