import { sessionFetch, sessionQueryHash } from "../../lib/session";
import { useState, useEffect, useCallback, useRef } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
import { TalaLoginButton } from "@tala/sso-react";
import NewsWorkspace from "@/components/insight/NewsWorkspace";
import {
  getInsightToken,
  setInsightToken,
  clearInsightToken,
  insightFetch,
  type InsightApiError,
} from "@/services/insightApi";

const INSIGHT_API_BASE = import.meta.env.VITE_INSIGHT_API_URL ?? "http://127.0.0.1:8080/api";

// Dedicated QueryClient for INSIGHT — isolated from ask-nest's cache
const insightQueryClient = new QueryClient({
  defaultOptions: {
    queries: { queryKeyHashFn: sessionQueryHash, staleTime: 30_000, retry: 1 },
  },
});

interface InsightUser {
  id: number;
  name: string;
  email: string;
}

window.addEventListener("ask-nest-session-reset", () => {
  void insightQueryClient.cancelQueries();
  insightQueryClient.clear();
});

// ── Helper to find parent TALA token ──────────────────────────────────────────
function getParentTalaToken(): string | null {
  try {
    const raw = localStorage.getItem("commsdash-auth");
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    return parsed?.state?.talaToken ?? null;
  } catch {
    return null;
  }
}

// ── Login Gate ────────────────────────────────────────────────────────────────

function InsightLoginGate({
  onAuthenticated,
  notice,
  autoSignIn,
}: {
  onAuthenticated: () => void;
  notice: string;
  autoSignIn: boolean;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(() => autoSignIn && Boolean(getParentTalaToken()));
  const [error, setError] = useState("");

  // Attempt auto-login using parent token on mount
  useEffect(() => {
    const parentToken = getParentTalaToken();
    if (!autoSignIn || !parentToken) return;

    sessionFetch(`${INSIGHT_API_BASE}/auth/tala/token`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json",
      },
      body: JSON.stringify({ tala_token: parentToken }),
    })
      .then((res) => {
        if (res.status === 403) {
          window.dispatchEvent(new Event("insight-access-denied"));
          throw new Error("INSIGHT is for the communications team.");
        }
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then((json) => {
        if (json?.success && json?.data?.token) {
          setInsightToken(json.data.token);
          onAuthenticated();
        }
      })
      .catch(() => {
        // Silent failure — do nothing, show regular login gate
      })
      .finally(() => setLoading(false));
  }, [onAuthenticated, autoSignIn]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      const res = await insightFetch<{
        success: boolean;
        data: { token: string; user: InsightUser };
      }>("/auth/login", "POST", { email, password });
      setInsightToken(res.data.token);
      toast.success(`Welcome, ${res.data.user.name}`);
      onAuthenticated();
    } catch (err) {
      const apiErr = err as InsightApiError;
      setError(apiErr.message || "Could not sign in. Check your email and password.");
    } finally {
      setLoading(false);
    }
  }

  function handleTalaSuccess(code: string, state: string) {
    setError("");
    setLoading(true);
    sessionFetch(`${INSIGHT_API_BASE}/auth/tala/callback?code=${code}&state=${state}`, {
      headers: { Accept: "application/json" },
    })
      .then((res) => {
        if (!res.ok) {
          throw new Error("TALA sign-in did not work. Try again.");
        }
        return res.json();
      })
      .then((json) => {
        if (json?.success && json?.data?.token) {
          setInsightToken(json.data.token);
          toast.success(`Welcome via TALA, ${json.data.user?.name || "User"}`);
          onAuthenticated();
        } else {
          setError(json?.error ?? "TALA sign-in did not work. Try again.");
        }
      })
      .catch((err) =>
        setError(err instanceof Error ? err.message : "Could not reach INSIGHT. Check your connection."),
      )
      .finally(() => setLoading(false));
  }

  if (loading) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center bg-[#f0f8ff] gap-3">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-emerald-500 border-t-transparent" />
        <p className="text-sm font-semibold text-[#6b7280]">Signing you in...</p>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto bg-[#f0f8ff] px-3 py-4">
      <div className="mx-auto flex min-h-full w-full max-w-sm flex-col justify-center">
        {/* Card */}
        <div className="rounded-3xl border border-[#e5e7eb] bg-white p-4 shadow-lg sm:p-8">
          {/* Icon + heading */}
          <div className="mb-6 flex flex-col items-center gap-3 text-center">
            <div className="flex size-12 items-center justify-center rounded-2xl bg-emerald-500/10">
              <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth={1.75}
                strokeLinecap="round"
                strokeLinejoin="round"
                className="size-6 text-emerald-600"
              >
                <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
              </svg>
            </div>
            <div>
              <h2 className="text-base font-semibold text-[#374151]">Sign in to INSIGHT</h2>
              <p className="mt-0.5 text-xs text-[#6b7280]">See how people are reacting to posts.</p>
            </div>
          </div>

          {notice && !error && (
            <p
              role="status"
              className="mb-4 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-800"
            >
              {notice}
            </p>
          )}

          {error && (
            <p className="mb-4 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-600">
              {error}
            </p>
          )}

          {/* TALA SSO Button - Make it primary and prominent */}
          <TalaLoginButton
            loginUrl={`${INSIGHT_API_BASE}/auth/tala/redirect`}
            onSuccess={handleTalaSuccess}
            onLoginError={(err) => setError(err)}
            className="min-h-[44px] w-full justify-center rounded-xl bg-emerald-600 text-white hover:bg-emerald-700 font-semibold py-2 px-4 shadow transition-colors"
          />

          {/* Divider */}
          <div className="relative my-6">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs">
              <span className="bg-white px-2 text-slate-400">or use your email</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6b7280]">
                Email
              </label>
              <input
                type="email"
                required
                autoComplete="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full rounded-xl border border-[#e5e7eb] bg-[#f3f4f6]/60 px-3 py-2 text-sm text-[#374151] outline-none placeholder:text-[#9ca3af] focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold uppercase tracking-wide text-[#6b7280]">
                Password
              </label>
              <input
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="w-full rounded-xl border border-[#e5e7eb] bg-[#f3f4f6]/60 px-3 py-2 text-sm text-[#374151] outline-none placeholder:text-[#9ca3af] focus:border-emerald-500 focus:ring-2 focus:ring-emerald-500/20"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="min-h-[44px] w-full rounded-lg border border-[#e5e7eb] py-2 text-sm font-semibold text-[#374151] transition-colors hover:bg-slate-50 disabled:opacity-50"
            >
              {loading ? "Signing in…" : "Sign in"}
            </button>
          </form>
        </div>

        <p className="mt-4 text-center text-xs text-[#6b7280]">Authorized personnel only.</p>
      </div>
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────────

export default function InsightPage() {
  // Track whether we currently have a valid INSIGHT token
  const [hasToken, setHasToken] = useState(() => Boolean(getInsightToken()));

  const [denied, setDenied] = useState(false);
  const [expiry, setExpiry] = useState({ notice: "", autoSignIn: true });
  const lastExpiry = useRef(0);
  const handleAuthenticated = useCallback(() => {
    setExpiry({ notice: "", autoSignIn: true });
    setHasToken(true);
  }, []);
  useEffect(() => {
    const onExpired = () => {
      // Automatic sign-in is skipped if the session expired moments ago,
      // so a server that keeps refusing the token cannot cause a loop.
      const repeated = Date.now() - lastExpiry.current < 60_000;
      lastExpiry.current = Date.now();
      insightQueryClient.clear();
      setExpiry({ notice: "Please sign in again.", autoSignIn: !repeated });
      setHasToken(false);
    };
    window.addEventListener("insight-session-expired", onExpired);
    return () => window.removeEventListener("insight-session-expired", onExpired);
  }, []);
  useEffect(() => {
    const onDenied = () => {
      clearInsightToken();
      insightQueryClient.clear();
      setHasToken(false);
      setDenied(true);
    };
    window.addEventListener("insight-access-denied", onDenied);
    return () => window.removeEventListener("insight-access-denied", onDenied);
  }, []);

  function handleLogout() {
    clearInsightToken();
    setHasToken(false);
    insightQueryClient.clear();
  }

  if (denied)
    return (
      <div className="p-8 text-sm">
        INSIGHT is for the communications team. Ask your administrator for access.
      </div>
    );

  return (
    <QueryClientProvider client={insightQueryClient}>
      <Toaster position="top-right" richColors />

      <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-[#f0f8ff]">
        {/* Page header */}
        <header className="shrink-0 sticky top-0 z-10 border-b border-[#e5e7eb] bg-white/80 backdrop-blur-sm px-3 py-2 sm:px-8 sm:py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-3">
              <div className="flex size-8 items-center justify-center rounded-xl bg-emerald-500/10">
                <svg
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth={1.75}
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="size-4 text-emerald-600"
                >
                  <path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z" />
                  <path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z" />
                </svg>
              </div>
              <div>
                <h1 className="text-sm font-semibold text-[#374151] leading-none">INSIGHT</h1>
                <p className="text-xs text-[#6b7280] mt-0.5">
                  See how people are reacting to posts
                </p>
              </div>
            </div>

            {hasToken && (
              <button
                onClick={handleLogout}
                className="text-xs text-[#6b7280] hover:text-red-500 transition-colors"
              >
                Sign out of INSIGHT
              </button>
            )}
          </div>
        </header>

        {/* Body */}
        {hasToken ? (
          <main className="min-h-0 min-w-0 flex-1 overflow-y-auto px-3 py-4 sm:px-8 sm:py-8">
            <NewsWorkspace />
          </main>
        ) : (
          <InsightLoginGate
            onAuthenticated={handleAuthenticated}
            notice={expiry.notice}
            autoSignIn={expiry.autoSignIn}
          />
        )}
      </div>
    </QueryClientProvider>
  );
}
