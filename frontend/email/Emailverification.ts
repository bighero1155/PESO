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
 * Summary of an earlier application, sent by the Jobs form's server only when
 * the verified email is already in its sheet. Other forms never send it, so it
 * stays null for them. (Same shape as ReturningApplicant in Jobs.tsx; it is
 * repeated here so this shared hook doesn't import from a page file.)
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

export interface UseEmailVerificationResult {
  status: EmailVerificationStatus;
  error: string | null;
  token: string | null;
  // Only the Jobs form's server sends this. null for every other form.
  returningApplicant: ReturningApplicantSummary | null;
  cooldown: number;
  // turnstileToken is optional so forms that don't use Cloudflare Turnstile
  // (LRA, SRA, etc.) keep working unchanged.
  sendCode: (email: string, formLabel: string, turnstileToken?: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<string | null>;
  reset: () => void;
}

// ── Hook ─────────────────────────────────────────────────────────────────────
// otpUrl: the Apps Script Web App URL that handles the sendOtp / verifyOtp
// actions for THIS form. Each form now runs its own self-contained OTP logic
// in its own .gs file (no shared OTP-Service.gs), so the endpoint is passed
// in rather than hardcoded — e.g. JOBFAIR_SCHEDULES_SUBMIT_URL for this form,
// LRA_SCHEDULES_SUBMIT_URL for LRA, etc. Each form's token is only valid
// against that form's own signing secret.

export function useEmailVerification(otpUrl: string): UseEmailVerificationResult {
  const [status, setStatus]     = useState<EmailVerificationStatus>("idle");
  const [error, setError]       = useState<string | null>(null);
  const [token, setToken]       = useState<string | null>(null);
  const [returningApplicant, setReturningApplicant] =
    useState<ReturningApplicantSummary | null>(null);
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
      const res = await fetch(otpUrl, {
        method:  "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body:    JSON.stringify({ action: "sendOtp", email, formLabel, turnstileToken }),
      });
      const data = await res.json();

      if (data.success) {
        setStatus("sent");
        // Matches OTP_COOLDOWN_SECONDS (60) in the Apps Script.
        startCooldown(60);
      } else {
        setStatus("error");
        setError(data.error || "Could not send verification code. Please try again.");
      }
    } catch {
      setStatus("error");
      setError("Network error — please check your connection and try again.");
    }
  }, [otpUrl, startCooldown]);

  const verifyCode = useCallback(async (email: string, code: string): Promise<string | null> => {
    setStatus("verifying");
    setError(null);
    try {
      const res = await fetch(otpUrl, {
        method:  "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body:    JSON.stringify({ action: "verifyOtp", email, code }),
      });
      const data = await res.json();

      if (data.success && data.token) {
        // Set the summary before the status, so whoever reacts to "verified"
        // already has it. Anything that isn't an object counts as "new applicant".
        setReturningApplicant(
          data.returningApplicant && typeof data.returningApplicant === "object"
            ? (data.returningApplicant as ReturningApplicantSummary)
            : null
        );
        setStatus("verified");
        setToken(data.token as string);
        return data.token as string;
      }

      setStatus("sent");
      setError(data.error || "Incorrect code. Please try again.");
      return null;
    } catch {
      setStatus("sent");
      setError("Network error — please check your connection and try again.");
      return null;
    }
  }, [otpUrl]);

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