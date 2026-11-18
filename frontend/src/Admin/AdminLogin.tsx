import { useEffect, useRef, useState } from "react";
import type { FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import { Turnstile } from "@marsidev/react-turnstile";
import { auth, login, resendLoginCode, verifyLoginCode } from "./adminApi";
import { AdminStyles, Button, COLORS, Field, inputStyle } from "./adminUi";

// Cloudflare Turnstile (public site key). If it is not set, the widget is
// skipped; the server only enforces it when OTP_REQUIRE_TURNSTILE=true.
const TURNSTILE_SITE_KEY = import.meta.env.VITE_TURNSTILE_SITE_KEY as string | undefined;
const TURNSTILE_OPTIONS = { theme: "light", size: "flexible" } as const;
const RESEND_SECONDS = 60;

export default function AdminLogin() {
  const navigate = useNavigate();
  const [stage, setStage] = useState<"password" | "code">("password");
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");
  const [challenge, setChallenge] = useState("");
  const [maskedEmail, setMaskedEmail] = useState("");
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);

  // Turnstile tokens work once, so a new widget is mounted after every attempt.
  const [turnstileToken, setTurnstileToken] = useState<string | null>(null);
  const [turnstileKey, setTurnstileKey] = useState(0);
  const needsTurnstile = !!TURNSTILE_SITE_KEY;

  const codeRef = useRef<HTMLInputElement>(null);

  // Already signed in: go straight to the dashboard.
  useEffect(() => {
    if (auth.token()) navigate("/admin", { replace: true });
  }, [navigate]);

  // Resend countdown.
  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn(s => s - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (stage === "code") codeRef.current?.focus();
  }, [stage]);

  const resetTurnstile = () => {
    setTurnstileToken(null);
    setTurnstileKey(k => k + 1);
  };

  const backToPassword = (message?: string) => {
    setStage("password");
    setChallenge("");
    setCode("");
    setInfo(null);
    setError(message ?? null);
    resetTurnstile();
  };

  const submitPassword = async (e: FormEvent) => {
    e.preventDefault();
    if (!identifier.trim() || !password) {
      setError("Enter your username (or email) and password.");
      return;
    }
    if (needsTurnstile && !turnstileToken) {
      setError("Please wait for the security check to finish.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      const result = await login(identifier.trim(), password, turnstileToken ?? undefined);
      setChallenge(result.challenge);
      setMaskedEmail(result.email);
      setCode("");
      setInfo(`We sent a 6-digit code to ${result.email}.`);
      setResendIn(RESEND_SECONDS);
      setStage("code");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      resetTurnstile();
      setBusy(false);
    }
  };

  const submitCode = async (e: FormEvent) => {
    e.preventDefault();
    if (!/^\d{6}$/.test(code.trim())) {
      setError("Enter the 6-digit code from your email.");
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await verifyLoginCode(challenge, code.trim());
      navigate("/admin", { replace: true });
    } catch (err) {
      const message = (err as Error).message;
      if (/sign in again/i.test(message)) backToPassword(message);
      else setError(message);
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    if (resendIn > 0 || busy) return;
    setBusy(true);
    setError(null);
    setInfo(null);
    try {
      await resendLoginCode(challenge);
      setInfo(`A new code was sent to ${maskedEmail}.`);
      setResendIn(RESEND_SECONDS);
    } catch (err) {
      const message = (err as Error).message;
      if (/sign in again/i.test(message)) backToPassword(message);
      else setError(message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="adm" style={{ minHeight: "100vh", display: "flex", alignItems: "center", justifyContent: "center", padding: 20, background: "#fdf8f0" }}>
      <AdminStyles />
      <form
        onSubmit={stage === "password" ? submitPassword : submitCode}
        style={{ background: "white", borderRadius: 16, boxShadow: "0 12px 48px rgba(26,29,94,0.12)", padding: "40px 36px", width: "100%", maxWidth: 400, animation: "admFade .3s ease both" }}
      >
        <p style={{ margin: "0 0 6px", fontSize: "0.72rem", fontWeight: 800, letterSpacing: 3, textTransform: "uppercase", color: COLORS.red }}>
          P.E.S.O. Capiz
        </p>
        <h1 style={{ margin: "0 0 24px", fontFamily: "'Playfair Display', serif", fontSize: "1.7rem", color: COLORS.navy }}>
          {stage === "password" ? "Admin Login" : "Check your email"}
        </h1>

        {stage === "password" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <Field label="Username or email" required>
              <input
                style={inputStyle}
                value={identifier}
                onChange={e => setIdentifier(e.target.value)}
                autoComplete="username"
                autoCapitalize="none"
                autoFocus
              />
            </Field>
            <Field label="Password" required>
              <input
                style={inputStyle}
                type="password"
                value={password}
                onChange={e => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </Field>

            {needsTurnstile && (
              <Turnstile
                key={turnstileKey}
                siteKey={TURNSTILE_SITE_KEY as string}
                options={TURNSTILE_OPTIONS}
                onSuccess={t => setTurnstileToken(t)}
                onExpire={() => setTurnstileToken(null)}
                onError={() => setTurnstileToken(null)}
              />
            )}

            {error && (
              <p style={{ margin: 0, color: COLORS.red, fontSize: "0.84rem", fontWeight: 600 }}>{error}</p>
            )}

            <Button
              kind="primary"
              type="submit"
              disabled={busy || (needsTurnstile && !turnstileToken)}
              style={{ width: "100%", minHeight: 46 }}
            >
              {busy ? "Signing in…" : "Sign in"}
            </Button>
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            {info && (
              <p style={{ margin: 0, color: COLORS.bodyText, fontSize: "0.88rem", lineHeight: 1.55 }}>{info}</p>
            )}

            <Field label="6-digit code" required>
              <input
                ref={codeRef}
                style={{ ...inputStyle, letterSpacing: 8, fontSize: "1.3rem", textAlign: "center", fontWeight: 700 }}
                value={code}
                onChange={e => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="••••••"
              />
            </Field>

            {error && (
              <p style={{ margin: 0, color: COLORS.red, fontSize: "0.84rem", fontWeight: 600 }}>{error}</p>
            )}

            <Button kind="primary" type="submit" disabled={busy || code.length !== 6} style={{ width: "100%", minHeight: 46 }}>
              {busy ? "Checking…" : "Verify and sign in"}
            </Button>

            <div style={{ display: "flex", justifyContent: "space-between", gap: 10, flexWrap: "wrap" }}>
              <Button kind="ghost" small disabled={busy || resendIn > 0} onClick={() => void resend()}>
                {resendIn > 0 ? `Resend code (${resendIn}s)` : "Resend code"}
              </Button>
              <Button kind="ghost" small disabled={busy} onClick={() => backToPassword()}>
                Back
              </Button>
            </div>
          </div>
        )}
      </form>
    </div>
  );
}