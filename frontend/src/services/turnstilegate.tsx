import { useState, type ReactNode } from "react";
import { Turnstile } from "@marsidev/react-turnstile";
import pesoLogo from "/assets/peso-logo.png";

// ── Page-load Turnstile gate ──────────────────────────────────────────────────
// Wraps the app and only renders its children once the visitor has passed a
// Cloudflare Turnstile check. This is a COSMETIC layer: it keeps casual bots
// and scrapers from loading the pages, but it does not protect the Apps Script
// endpoints (those are protected server-side by the Turnstile check in
// handleSendOtp_, the rate limits, and the signed OTP token).
//
// The pass is remembered in sessionStorage for PASS_TTL_MS so refreshing or
// navigating doesn't re-challenge the visitor. sessionStorage is client-side
// and can be forged, which is fine for a cosmetic gate.
//
// If VITE_TURNSTILE_SITE_KEY is missing, the gate fails OPEN (renders the app)
// so a config mistake can never lock every visitor out of the site.

const SITE_KEY    = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
const PASS_KEY    = "peso_gate_passed_at";
const PASS_TTL_MS = 30 * 60 * 1000; // 30 minutes

const TURNSTILE_OPTIONS = { theme: "light", size: "flexible" } as const;

function hasValidPass(): boolean {
  try {
    const raw = sessionStorage.getItem(PASS_KEY);
    if (!raw) return false;
    return Date.now() - Number(raw) < PASS_TTL_MS;
  } catch {
    return false;
  }
}

function savePass(): void {
  try {
    sessionStorage.setItem(PASS_KEY, String(Date.now()));
  } catch {
    /* silent */
  }
}

export default function TurnstileGate({ children }: { children: ReactNode }) {
  const [passed, setPassed]   = useState<boolean>(() => !SITE_KEY || hasValidPass());
  const [failed, setFailed]   = useState(false);

  if (passed) return <>{children}</>;

  return (
    <>
      <link
        href="https://fonts.googleapis.com/css2?family=Playfair+Display:wght@700;900&family=Source+Sans+3:wght@300;400;600;700&display=swap"
        rel="stylesheet"
      />
      <div
        style={{
          minHeight: "100vh",
          background: "#fdf8f0",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          padding: 24,
          fontFamily: "'Source Sans 3', sans-serif",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            background: "white",
            borderRadius: 16,
            boxShadow: "0 12px 48px rgba(26,29,94,0.10)",
            padding: "40px 32px 32px",
            maxWidth: 420,
            width: "100%",
            textAlign: "center",
            boxSizing: "border-box",
          }}
        >
          <img
            src={pesoLogo}
            alt="PESO Capiz"
            style={{ width: 72, height: 72, objectFit: "contain", marginBottom: 16 }}
          />
          <p
            style={{
              fontSize: "0.72rem",
              fontWeight: 800,
              letterSpacing: 3,
              textTransform: "uppercase",
              color: "#c0151a",
              margin: "0 0 8px",
            }}
          >
            P.E.S.O. Capiz — Roxas City
          </p>
          <h1
            style={{
              fontFamily: "'Playfair Display', serif",
              fontSize: "1.4rem",
              color: "#1a1d5e",
              margin: "0 0 8px",
            }}
          >
            Checking your browser…
          </h1>
          <p style={{ color: "#5a5a7a", fontSize: "0.9rem", lineHeight: 1.6, margin: "0 0 20px" }}>
            This only takes a moment. You'll be taken to the site automatically.
          </p>

          <div style={{ display: "flex", justifyContent: "center" }}>
            <Turnstile
              siteKey={SITE_KEY!}
              options={TURNSTILE_OPTIONS}
              onSuccess={() => {
                savePass();
                setPassed(true);
              }}
              onError={() => setFailed(true)}
            />
          </div>

          {failed && (
            <div style={{ marginTop: 16 }}>
              <p style={{ color: "#c0151a", fontSize: "0.82rem", margin: "0 0 10px", lineHeight: 1.5 }}>
                ⚠️ The security check couldn't load. Please check your connection and try again.
              </p>
              <button
                type="button"
                onClick={() => window.location.reload()}
                style={{
                  background: "#c0151a",
                  color: "white",
                  border: "none",
                  padding: "10px 24px",
                  borderRadius: 8,
                  fontWeight: 700,
                  fontSize: "0.9rem",
                  cursor: "pointer",
                  fontFamily: "'Source Sans 3', sans-serif",
                }}
              >
                Reload
              </button>
            </div>
          )}
        </div>
      </div>
    </>
  );
}