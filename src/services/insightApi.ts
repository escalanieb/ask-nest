import { sessionFetch, assertSession, sessionGeneration } from "../lib/session";
import { useAuthStore } from "../stores/useAuthStore";
/**
 * insightApi.ts
 *
 * API client for the INSIGHT backend (Laravel Sanctum).
 * INSIGHT uses its own separate Sanctum token stored under the
 * "insight_auth_token" localStorage key — completely independent
 * from ask-nest's JWT token.
 */

export interface InsightApiError extends Error {
  status?: number;
  error?: string;
  errors?: string[];
}

const STORAGE_KEY = "insight_auth_token";

function getBaseUrl(): string {
  return import.meta.env.VITE_INSIGHT_API_URL ?? "http://127.0.0.1:8080/api";
}

export function getInsightToken(): string | null {
  return localStorage.getItem(STORAGE_KEY);
}

export function setInsightToken(token: string): void {
  localStorage.setItem(STORAGE_KEY, token);
}

export function clearInsightToken(): void {
  localStorage.removeItem(STORAGE_KEY);
}

let insightTokenRequest: Promise<string> | null = null;

/**
 * Reuse an existing INSIGHT token or exchange the signed-in user's TALA token.
 * This lets INSIGHT-backed screens authenticate without requiring a prior visit
 * to the main INSIGHT page.
 */
export async function ensureInsightToken(): Promise<string> {
  const existing = getInsightToken();
  if (existing) return existing;

  if (insightTokenRequest) return insightTokenRequest;

  const talaToken = useAuthStore.getState().talaToken;
  if (!talaToken) {
    throw new Error("Sign in to INSIGHT to manage automatic analysis.");
  }

  insightTokenRequest = sessionFetch(`${getBaseUrl()}/auth/tala/token`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify({ tala_token: talaToken }),
  })
    .then(async (res) => {
      if (res.status === 403) {
        window.dispatchEvent(new Event("insight-access-denied"));
      }
      if (!res.ok) {
        const errorBody = await readErrorResponse(res);
        throw new Error(errorBody.message || "INSIGHT authentication failed.");
      }

      const json = await res.json();
      const token = json?.data?.token;
      if (!token) throw new Error("INSIGHT authentication returned no access token.");
      setInsightToken(token);
      return token;
    })
    .finally(() => {
      insightTokenRequest = null;
    });

  return insightTokenRequest;
}

async function readErrorResponse(res: Response) {
  const contentType = res.headers.get("content-type") ?? "";
  if (contentType.includes("application/json")) {
    return res.json();
  }
  const text = await res.text();
  return { message: text || "An unknown API error occurred" };
}

export async function insightFetch<T>(
  url: string,
  method: "GET" | "POST" | "PUT" | "PATCH" | "DELETE" = "GET",
  body?: Record<string, unknown> | FormData,
  options?: { responseType?: "json" | "blob" },
): Promise<T> {
  if (!useAuthStore.getState().user?.capabilities?.includes("insight.use"))
    throw new Error("INSIGHT is not enabled for your team.");
  const expected = sessionGeneration();
  const headers: HeadersInit = {
    Accept: options?.responseType === "blob" ? "*/*" : "application/json",
  };

  // Use INSIGHT's own Sanctum token, not ask-nest's JWT
  const token = getInsightToken();
  if (token) {
    headers["Authorization"] = `Bearer ${token}`;
  }

  const config: RequestInit = { method, headers };

  if (body) {
    if (body instanceof FormData) {
      config.body = body;
    } else {
      (headers as Record<string, string>)["Content-Type"] = "application/json";
      config.body = JSON.stringify(body);
    }
  }

  const res = await sessionFetch(`${getBaseUrl()}${url}`, config);

  if (res.status === 403) {
    clearInsightToken();
    window.dispatchEvent(new Event("insight-access-denied"));
  }
  // Only a request that sent a token can have an expired session; a wrong password is not one.
  if (res.status === 401 && token) {
    clearInsightToken();
    window.dispatchEvent(new Event("insight-session-expired"));
  }
  if (!res.ok) {
    const errorBody = await readErrorResponse(res);
    const error: InsightApiError = new Error(errorBody.message || "An unknown API error occurred");
    error.status = res.status;
    error.error = errorBody.error;
    error.errors = errorBody.errors;
    throw error;
  }

  if (options?.responseType === "blob") {
    return res.blob() as T;
  }

  const contentType = res.headers.get("content-type");
  if (contentType && contentType.includes("application/json")) {
    const data = await res.json();
    assertSession(expected);
    return data;
  }

  return null as T;
}
