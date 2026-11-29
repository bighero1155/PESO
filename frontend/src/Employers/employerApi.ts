// One request helper for the Laravel employer API (/api/employer/*).
// It never throws: every call resolves to { success, ... } so the pages can show the message.
// Uses the same VITE_API_URL as the admin side (adminApi.ts).

const API_BASE = `${(
  (import.meta.env.VITE_API_URL as string | undefined) ?? "http://127.0.0.1:8000"
).replace(/\/+$/, "").replace(/\/api$/, "")}/api`;

const FALLBACK_ERROR = "Something went wrong. Please try again.";

export interface ApiResult {
  success: boolean;
  error?: string;
  /** HTTP status (0 = the server could not be reached). Named so it never clashes with the account "status" the server sends. */
  httpStatus?: number;
  /** True when the token is no longer valid (expired, replaced, or the account was changed by PESO). */
  unauthorized?: boolean;
  [key: string]: unknown;
}

/** Laravel answers { error } for our messages, { errors } for validation, { message } for the framework. */
function errorMessage(data: unknown): string {
  const d = data as { error?: unknown; message?: unknown; errors?: unknown } | null;
  if (!d) return FALLBACK_ERROR;
  if (typeof d.error === "string" && d.error) return d.error;
  if (d.errors && typeof d.errors === "object") {
    const first = Object.values(d.errors as Record<string, unknown>)[0];
    if (Array.isArray(first) && typeof first[0] === "string") return first[0];
  }
  if (typeof d.message === "string" && d.message) return d.message;
  return FALLBACK_ERROR;
}

export async function employerRequest(
  method: "GET" | "POST" | "PUT" | "PATCH",
  path: string,
  body?: unknown,
  token?: string | null
): Promise<ApiResult> {
  const headers: Record<string, string> = { Accept: "application/json" };
  if (body !== undefined) headers["Content-Type"] = "application/json";
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${API_BASE}/employer${path}`, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    return { success: false, httpStatus: 0, error: "Cannot reach the server. Please check your connection and try again." };
  }

  const data = (await res.json().catch(() => null)) as Record<string, unknown> | null;

  if (res.status === 401 && token) {
    return {
      success: false,
      httpStatus: 401,
      unauthorized: true,
      error: "Your session has expired. Please sign in again.",
    };
  }

  if (!res.ok || !data || data.success === false) {
    return { ...(data ?? {}), success: false, httpStatus: res.status, error: errorMessage(data) };
  }

  return { ...data, success: true, httpStatus: res.status };
}