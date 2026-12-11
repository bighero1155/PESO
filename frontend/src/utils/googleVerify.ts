// "Continue with Google" on the applicant forms (Job Matching, Job Fair, LRA, SRA).
// Sends Google's credential to the server, which checks it with Google and answers with
// the same verified-email token a correct 6-digit code gives. Nothing is stored in the
// browser: the token lives in the page's memory only, like the code flow.

const API_BASE = `${(
  (import.meta.env.VITE_API_URL as string | undefined) ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "").replace(/\/api$/, "")}/api`;

export type GoogleForm = "jobs" | "fair" | "lra" | "sra" | "cdsp" | "contact";

export interface GoogleVerifyResult {
  success: boolean;
  error?: string;
  token?: string;
  email?: string;
  firstName?: string;
  lastName?: string;
  returningApplicant?: unknown;   // same shape as the code check's answer for that form
}

export async function verifyEmailWithGoogle(credential: string, form: GoogleForm): Promise<GoogleVerifyResult> {
  try {
    const res = await fetch(`${API_BASE}/google/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Accept: "application/json" },
      body: JSON.stringify({ credential, form }),
    });
    const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (res.ok && data?.success && typeof data.token === "string" && typeof data.email === "string") {
      return {
        success: true,
        token: data.token,
        email: data.email,
        firstName: typeof data.firstName === "string" ? data.firstName : "",
        lastName: typeof data.lastName === "string" ? data.lastName : "",
        returningApplicant: data.returningApplicant ?? null,
      };
    }
    if (res.status === 429) return { success: false, error: "Too many attempts. Please wait a minute and try again." };
    const msg = data && typeof data.error === "string" ? data.error
      : data && typeof data.message === "string" ? data.message
      : "Google sign-in failed. Please try again, or verify your email with a code instead.";
    return { success: false, error: msg };
  } catch {
    return { success: false, error: "Cannot reach the server. Please check your connection and try again." };
  }
}
