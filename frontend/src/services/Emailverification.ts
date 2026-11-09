import { useState, useRef, useCallback } from "react";

export type EmailVerificationStatus =
  | "idle"
  | "sending"
  | "sent"
  | "verifying"
  | "verified"
  | "error";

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
  returningApplicant: TSummary | null;
  cooldown: number;
  sendCode: (email: string, formLabel: string, turnstileToken?: string) => Promise<void>;
  verifyCode: (email: string, code: string) => Promise<string | null>;
  reset: () => void;
}

async function postOtp(
  otpUrl: string,
  scope: string | undefined,
  action: "sendOtp" | "verifyOtp",
  payload: Record<string, unknown>
) {
  if (scope) {
    const path = action === "sendOtp" ? "send" : "verify";
    const res = await fetch(`${otpUrl}/${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ scope, ...payload }),
    });
    return res.json();
  }

  const res = await fetch(otpUrl, {
    method: "POST",
    headers: { "Content-Type": "text/plain;charset=utf-8" },
    body: JSON.stringify({ action, ...payload }),
  });
  return res.json();
}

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
      const data = await postOtp(otpUrl, scope, "sendOtp", { email, formLabel, turnstileToken });

      if (data.success) {
        setStatus("sent");
        startCooldown(60);
      } else {
        setStatus("error");
        setError(data.error || data.message || "Could not send verification code. Please try again.");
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
      const data = await postOtp(otpUrl, scope, "verifyOtp", { email, code });

      if (data.success && data.token) {
        setReturningApplicant(
          data.returningApplicant && typeof data.returningApplicant === "object"
            ? (data.returningApplicant as TSummary)
            : null
        );
        setStatus("verified");
        setToken(data.token as string);
        return data.token as string;
      }

      setStatus("sent");
      setError(data.error || data.message || "Incorrect code. Please try again.");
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