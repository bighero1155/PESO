import { useState, useRef, useCallback } from "react";

// ── Types ────────────────────────────────────────────────────────────────────

export type EmailVerificationStatus =
  | "idle"
  | "sending"
  | "sent"
  | "verifying"
  | "verified"
  | "error";

/**
 * Summary of an earlier application, sent by the Jobs server only when the
 * verified email already has an application. This is the DEFAULT summary type
 * (the Jobs form). Other forms pass their own type to useEmailVerification, for
 * example the Job Fair form's JobFairReturningApplicant. Forms whose server
 * never sends a summary just get null.
 */
export interface ReturningApplicantSummary {
  name: string;
  appliedOn: string;
  contactMasked: string;
  resumeLink: string;
  education: string;
  preferredOccupation: string;
  positions: { label: string; status: "sent" | "failed" | "no-employer" | "" }[];
  appliedJobIds: string[];
}

export interface UseEmailVerificationResult<TSummary = ReturningApplicantSummary> {
  status: EmailVerificationStatus;
  error: string | null;
  token: string | null;
  // Only forms whose server sends a summary after verify fill this in. null otherwise.
  // The hook does not check its shape: the form's own code normalizes it.
  returningApplicant: TSummary | null;
  cooldown: number;
  // turnstileToken is optional so forms that don't use Cloudflare Turnstile
  // (LRA, SRA, etc.) keep working unchanged.
  sendCode: (email: string, formLabel: string, turnstileToken?: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<string | null>;
  reset: () => void;
}

// ── Transport ────────────────────────────────────────────────────────────────
// Two modes, chosen by whether `scope` is passed to the hook:
//
//   scope given  -> Laravel:  POST {otpUrl}/send   and   POST {otpUrl}/verify
//                   JSON body, the scope ("jobs", ...) is included in the body.
//                   otpUrl is the API base, e.g. https://peso-sf2h.onrender.com/api/otp
//   scope absent -> legacy Apps Script: POST {otpUrl} with
//                   { action: "sendOtp" | "verifyOtp", ... } as text/plain.
//                   Forms that have not moved to Laravel yet keep working.

interface OtpResponse {
  success?: boolean;
  error?: string;
  message?: string;
  errors?: Record<string, string[] | string>;
  token?: string;
  returningApplicant?: unknown;
}

const LARAVEL_HEADERS = { "Content-Type": "application/json", Accept: "application/json" };
const LEGACY_HEADERS  = { "Content-Type": "text/plain;charset=utf-8" };

/** Best readable message from a Laravel / Apps Script response. */
function errorText(data: OtpResponse | null, fallback: string): string {
  if (!data) return fallback;
  if (data.error) return data.error;
  // Laravel validation errors: { message, errors: { field: ["text"] } }
  if (data.errors && typeof data.errors === "object") {
    const first = Object.values(data.errors)[0];
    const text  = Array.isArray(first) ? first[0] : first;
    if (typeof text === "string" && text) return text;
  }
  // Throttling and other framework errors only send { message }.
  if (data.message) return data.message;
  return fallback;
}

async function postOtp(
  otpUrl: string,
  scope: string | undefined,
  path: "send" | "verify",
  legacyAction: "sendOtp" | "verifyOtp",
  fields: Record<string, unknown>
): Promise<OtpResponse | null> {
  const laravel = !!scope;
  const url     = laravel ? `${otpUrl.replace(/\/+$/, "")}/${path}` : otpUrl;
  const body    = laravel ? { ...fields, scope } : { action: legacyAction, ...fields };

  const res = await fetch(url, {
    method:  "POST",
    headers: laravel ? LARAVEL_HEADERS : LEGACY_HEADERS,
    body:    JSON.stringify(body),
  });
  return (await res.json().catch(() => null)) as OtpResponse | null;
}

// ── Hook ─────────────────────────────────────────────────────────────────────
// otpUrl: for Laravel forms, the OTP API base (OTP_API in Jobs.tsx). For forms
// still on Apps Script, the Web App URL that handles sendOtp / verifyOtp.
// scope:  pass it (for example "jobs") to use the Laravel endpoints. Leave it
//         out to keep the old Apps Script behaviour.
//
// TSummary is the shape of the returning-applicant summary the form's server
// sends. It defaults to the Jobs summary, so existing one-argument calls such
// as useEmailVerification(SOME_URL) keep compiling unchanged.

export function useEmailVerification<TSummary = ReturningApplicantSummary>(
  otpUrl: string,
  scope?: string
): UseEmailVerificationResult<TSummary> {
  const [status, setStatus]     = useState<EmailVerificationStatus>("idle");
  const [error, setError]       = useState<string | null>(null);
  const [token, setToken]       = useState<string | null>(null);
  const [returningApplicant, setReturningApplicant] = useState<TSummary | null>(null);
  const [cooldown, setCooldown] = useState(0);
  const cooldownTimer           = useRef<ReturnType<typeof setInterval> | null>(null);

  const startCooldown = useCallback((seconds: number) => {
    setCooldown(seconds);
    if (cooldownTimer.current) clearInterval(cooldownTimer.current);
    cooldownTimer.current = setInterval(() => {
      setCooldown(prev => {
        if (prev <= 1) {
          if (cooldownTimer.current) clearInterval(cooldownTimer.current);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
  }, []);

  const sendCode = useCallback(async (email: string, formLabel: string, turnstileToken?: string) => {
    setStatus("sending");
    setError(null);
    setReturningApplicant(null);
    try {
      const data = await postOtp(otpUrl, scope, "send", "sendOtp", { email, formLabel, turnstileToken });

      if (data?.success) {
        setStatus("sent");
        // Keep in step with the server-side resend cooldown (60 seconds).
        startCooldown(60);
      } else {
        setStatus("error");
        setError(errorText(data, "Could not send verification code. Please try again."));
      }
    } catch {
      setStatus("error");
      setError("Network error — please check your connection and try again.");
    }
  }, [otpUrl, scope, startCooldown]);

  const verifyCode = useCallback(async (email: string, code: string): Promise<string | null> => {
    setStatus("verifying");
    setError(null);
    try {
      const data = await postOtp(otpUrl, scope, "verify", "verifyOtp", { email, code });

      if (data?.success && data.token) {
        // Set the summary before the status, so whoever reacts to "verified"
        // already has it. Anything that isn't an object counts as "new applicant".
        setReturningApplicant(
          data.returningApplicant && typeof data.returningApplicant === "object"
            ? (data.returningApplicant as TSummary)
            : null
        );
        setStatus("verified");
        setToken(data.token);
        return data.token;
      }

      setStatus("sent");
      setError(errorText(data, "Incorrect code. Please try again."));
      return null;
    } catch {
      setStatus("sent");
      setError("Network error — please check your connection and try again.");
      return null;
    }
  }, [otpUrl, scope]);

  const reset = useCallback(() => {
    setStatus("idle");
    setError(null);
    setToken(null);
    setReturningApplicant(null);
    setCooldown(0);
    if (cooldownTimer.current) clearInterval(cooldownTimer.current);
  }, []);

  return { status, error, token, returningApplicant, cooldown, sendCode, verifyCode, reset };
}