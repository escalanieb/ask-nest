import { NavLink, useLocation } from "react-router-dom";
import { useAuthStore } from "../../stores/useAuthStore";
import NestLogo from "../NestLogo";
import { HomeIcon } from "./AppIcons";

interface NavItem {
  to: string;
  label: string;
  icon: React.ReactNode;
  end?: boolean;
}

const LogoutIcon = () => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    strokeLinejoin="round"
    className="h-5 w-5"
  >
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

// Tools live on the launcher (/); the sidebar only leads back to it.
const NAV_ITEMS: NavItem[] = [{ to: "/", label: "Home", icon: <HomeIcon />, end: true }];

export default function AppSidebar() {
  const logout = useAuthStore((s) => s.logout);
  const location = useLocation();

  const visible = NAV_ITEMS;

  return (
    <nav
      aria-label="App navigation"
      className="z-40 flex shrink-0 items-center gap-2 border-b border-slate-800 bg-slate-900 px-3 lg:w-14 lg:flex-col lg:gap-0 lg:border-r lg:border-b-0 lg:px-0 lg:py-3"
    >
      {/* Logo */}
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-800 lg:mb-4">
        <NestLogo width={28} />
      </div>

      <div aria-hidden="true" className="my-2 hidden h-px w-8 bg-slate-700 lg:block" />

      {/* Nav items */}
      <div className="flex flex-1 items-center gap-1 lg:flex-col lg:pt-1">
        {visible.map((item) => {
          const isActive = item.end
            ? location.pathname === item.to
            : location.pathname.startsWith(item.to);

          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={item.label}
              aria-label={item.label}
              className={[
                "group relative flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold transition-colors lg:h-10 lg:min-h-0 lg:w-10 lg:px-0",
                isActive
                  ? "bg-team text-team-foreground"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white",
              ].join(" ")}
            >
              {item.icon}
              <span className="lg:hidden">{item.label}</span>
            </NavLink>
          );
        })}
      </div>

      {/* Logout */}
      <button
        type="button"
        onClick={logout}
        title="Logout"
        aria-label="Logout"
        className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-300 transition-colors hover:bg-slate-800 hover:text-red-400 lg:h-10 lg:min-h-0 lg:w-10 lg:px-0 lg:text-slate-500"
      >
        <LogoutIcon />
        <span className="lg:hidden">Logout</span>
      </button>
    </nav>
  );
}
