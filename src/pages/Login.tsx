import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TalaLoginButton } from "@tala/sso-react";
import { useAuthStore } from "../stores/useAuthStore";
import NestLogo from "../components/NestLogo";
import { sessionFetch } from "../lib/session";

const API_BASE = import.meta.env.VITE_API_URL ?? "http://localhost:8000/api";

export default function Login() {
  const login = useAuthStore((s) => s.login);
  const loginWithTala = useAuthStore((s) => s.loginWithTala);
  const navigate = useNavigate();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  // null = still checking. The password form stays hidden unless the server allows it.
  const [passwordLogin, setPasswordLogin] = useState<boolean | null>(null);

  useEffect(() => {
    let cancelled = false;
    fetch(`${API_BASE}/auth/config`, { headers: { Accept: "application/json" } })
      .then((res) => (res.ok ? res.json() : { password_login: false }))
      .then((json) => !cancelled && setPasswordLogin(json?.password_login === true))
      .catch(() => !cancelled && setPasswordLogin(false));
    return () => {
      cancelled = true;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await login(email, password);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Login failed.");
    } finally {
      setLoading(false);
    }
  }

  function handleTalaSuccess(code: string, state: string) {
    sessionFetch(`${API_BASE}/auth/tala/callback?code=${code}&state=${state}`, {
      headers: { Accept: "application/json" },
    })
      .then((res) => res.json())
      .then((json) => {
        if (json?.success && json?.data) {
          loginWithTala(json.data);
          navigate("/");
        } else {
          setError(json?.error ?? "TALA login failed.");
        }
      })
      .catch(() => setError("Network error during TALA login."));
  }

  return (
    <div className="app-frame overflow-y-auto bg-slate-100">
      <main className="flex min-h-full items-center justify-center px-4 py-4 sm:py-8">
        <div className="w-full max-w-sm rounded-2xl bg-white p-5 shadow-lg sm:p-8">
          {/* Logo / Title */}
          <div className="mb-5 flex flex-col items-center gap-3 sm:mb-8">
            <NestLogo width={140} />
            <p className="text-sm text-slate-500">Sign in to continue</p>
          </div>

          {passwordLogin && (
            <>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-email"
                    className="block text-xs font-semibold text-slate-600 mb-1 uppercase tracking-wide"
                  >
                    Email
                  </label>
                  <input
                    id="login-email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    className="min-h-[44px] w-full rounded-lg border border-slate-200 px-3 py-2 text-[16px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 sm:text-sm"
                  />
                </div>

                <div>
                  <label
                    htmlFor="login-password"
                    className="block text-xs font-semibold text-slate-600 mb-1 uppercase tracking-wide"
                  >
                    Password
                  </label>
                  <input
                    id="login-password"
                    type="password"
                    required
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="min-h-[44px] w-full rounded-lg border border-slate-200 px-3 py-2 text-[16px] text-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-500 sm:text-sm"
                  />
                </div>

                {error && (
                  <p
                    role="alert"
                    className="break-words text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
                  >
                    {error}
                  </p>
                )}

                <button
                  type="submit"
                  disabled={loading}
                  className="min-h-[44px] w-full py-2 rounded-lg bg-team hover:bg-team-strong text-white text-sm font-semibold transition-colors disabled:opacity-50"
                >
                  {loading ? "Signing in…" : "Sign in"}
                </button>
              </form>

              {/* Divider */}
              <div className="relative my-5">
                <div className="absolute inset-0 flex items-center">
                  <span className="w-full border-t border-slate-200" />
                </div>
                <div className="relative flex justify-center text-xs">
                  <span className="bg-white px-2 text-slate-400">or</span>
                </div>
              </div>
            </>
          )}

          {error && !passwordLogin && (
            <p
              role="alert"
              className="mb-3 break-words text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2"
            >
              {error}
            </p>
          )}

          {/* TALA SSO */}
          <TalaLoginButton
            loginUrl={`${API_BASE}/auth/tala/redirect`}
            onSuccess={handleTalaSuccess}
            onLoginError={(err) => setError(err)}
            className="min-h-[44px] w-full justify-center border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
          />

          {passwordLogin && (
            <p className="mt-6 text-center text-xs text-slate-400">
              Use your admin or viewer account credentials.
            </p>
          )}
        </div>
      </main>
    </div>
  );
}
