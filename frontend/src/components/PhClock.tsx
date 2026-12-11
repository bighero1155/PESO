/* eslint-disable react-refresh/only-export-components */
import { useEffect, useState } from "react";

/**
 * Philippine Standard Time, always shown in Asia/Manila time whatever the
 * device's own time zone is.
 *
 * The time comes from the website's server (the "Date" header of one small
 * request), not from the device, so a phone with a wrong clock still shows the
 * right time. If that request fails, the device clock is used.
 */

let offsetMs = 0;                       // server time - device time
let synced: Promise<void> | null = null;

function syncWithServer(): Promise<void> {
  if (!synced) {
    synced = fetch(`/?ts=${Date.now()}`, { method: "HEAD", cache: "no-store" })
      .then(res => {
        const header = res.headers.get("date");
        const server = header ? Date.parse(header) : NaN;
        if (!Number.isNaN(server)) offsetMs = server - Date.now();
      })
      .catch(() => { /* keep the device clock */ });
  }
  return synced;
}

const ZONE = "Asia/Manila";
// Date and time are formatted separately and joined with ", " so it always reads
// "Friday, December 11, 2026, 9:49:34 AM" (some browsers would otherwise write "… 2026 at 9:49").
const FULL_DATE  = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, weekday: "long", year: "numeric", month: "long", day: "numeric" });
const SHORT_DATE = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, weekday: "short", year: "numeric", month: "short", day: "numeric" });
const SECONDS    = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit", second: "2-digit", hour12: true });
const FULL  = { format: (d: Date) => `${FULL_DATE.format(d)}, ${SECONDS.format(d)}` };
const SHORT = { format: (d: Date) => `${SHORT_DATE.format(d)}, ${SECONDS.format(d)}` };
const TIME_ONLY = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, hour: "numeric", minute: "2-digit", hour12: true });
const DATE_ONLY = new Intl.DateTimeFormat("en-US", { timeZone: ZONE, weekday: "short", month: "short", day: "numeric" });

function useNow(): Date {
  const [now, setNow] = useState(() => new Date(Date.now() + offsetMs));
  useEffect(() => {
    void syncWithServer().then(() => setNow(new Date(Date.now() + offsetMs)));
    const id = setInterval(() => setNow(new Date(Date.now() + offsetMs)), 1000);
    return () => clearInterval(id);
  }, []);
  return now;
}

/** "full": two lines, like the PAGASA clock. "short": abbreviated. "compact": time + day only (phone top bar). */
export default function PhClock({ variant = "full", color = "white" }: { variant?: "full" | "short" | "compact"; color?: string }) {
  const now = useNow();

  if (variant === "compact") {
    return (
      <div aria-label={`Philippine Standard Time: ${FULL.format(now)}`} style={{ color, textAlign: "right", lineHeight: 1.1, fontFamily: "'Source Sans 3', sans-serif" }}>
        <div style={{ fontWeight: 700, fontSize: "0.86rem", whiteSpace: "nowrap" }}>{TIME_ONLY.format(now)}</div>
        <div style={{ fontSize: "0.62rem", opacity: 0.75, whiteSpace: "nowrap" }}>{DATE_ONLY.format(now)} · PST</div>
      </div>
    );
  }

  return (
    <div role="timer" aria-live="off" style={{ color, textAlign: "right", lineHeight: 1.15, fontFamily: "'Source Sans 3', sans-serif" }}>
      <div style={{ fontSize: "0.66rem", opacity: 0.8, letterSpacing: 0.3, whiteSpace: "nowrap" }}>Philippine Standard Time:</div>
      <div style={{ fontSize: variant === "full" ? "0.86rem" : "0.8rem", fontWeight: 600, whiteSpace: "nowrap", fontVariantNumeric: "tabular-nums" }}>
        {(variant === "full" ? FULL : SHORT).format(now)}
      </div>
    </div>
  );
}
