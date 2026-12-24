import { accessContext } from "../../lib/teamAccess";
import { useEffect, useState } from "react";
import TeamAccent from "./TeamAccent";
import { Navigate, Outlet } from "react-router-dom";
import { useAuthStore } from "../../stores/useAuthStore";
import AppSidebar from "./AppSidebar";

/**
 * AppShell — wraps every authenticated page.
 * Provides the shared navigation and a bounded area for route-owned scrolling.
 * Also acts as the auth guard (redirects to /login if no token).
 */
export default function AppShell() {
  const token = useAuthStore((s) => s.token);

  const hydrated = useAuthStore((s) => s.hydrated);
  const hydrate = useAuthStore((s) => s.hydrate);
  const identity = useAuthStore((s) => accessContext(s.user));
  const [error, setError] = useState("");
  useEffect(() => {
    if (!token) return;
    let active = true;
    const verify = () => {
      void hydrate().catch((e: Error) => {
        if (active && e.name !== "AbortError") setError(e.message);
      });
    };
    verify();
    const timer = window.setInterval(verify, 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [token, hydrate]);

  if (!token) return <Navigate to="/login" replace />;

  if (error)
    return (
      <div className="app-frame flex items-center justify-center overflow-y-auto text-sm">
        <div className="flex max-w-full flex-wrap items-center justify-center gap-3 px-4 text-center">
          <p role="alert" className="max-w-full [overflow-wrap:anywhere]">
            {error}
          </p>
          <button
            className="min-h-[44px] rounded-lg border px-4"
            onClick={() => {
              setError("");
              void hydrate().catch((e: Error) => setError(e.message));
            }}
          >
            Retry
          </button>
          <button
            className="min-h-[44px] rounded-lg border px-4"
            onClick={() => void useAuthStore.getState().logout()}
          >
            Sign out
          </button>
        </div>
      </div>
    );
  if (!hydrated)
    return (
      <div role="status" className="app-frame grid place-items-center text-sm">
        Verifying team membership…
      </div>
    );

  return (
    <div className="app-frame flex flex-col overflow-hidden bg-slate-50 lg:flex-row">
      <TeamAccent key={`accent-${identity}`} />
      <AppSidebar />
      <div key={identity} className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
        <Outlet />
      </div>
    </div>
  );
}
