import { canManageDatasets } from "../../lib/datasetPermissions";
import { Link } from "react-router-dom";
import { useTrayStore } from "../../stores/useTrayStore";
import { useActiveTrayTab, useTrayTabs } from "../../hooks/useActiveTrayTab";
import { useAuthStore } from "../../stores/useAuthStore";
import NestLogo from "../NestLogo";
import type { RefObject } from "react";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "../ui/dropdown-menu";

export default function CommandBar({
  panelTrigger,
}: {
  panelTrigger: RefObject<HTMLElement | null>;
}) {
  const toggle = useTrayStore((s) => s.toggle);
  const open = useTrayStore((s) => s.open);
  const activeTab = useActiveTrayTab();
  const tabs = useTrayTabs();
  const user = useAuthStore((s) => s.user);
  const manager = canManageDatasets(user);

  return (
    <>
      <header className="flex min-w-0 shrink-0 items-center justify-between gap-2 border-b border-slate-200 bg-white px-3 xl:hidden">
        <h1 className="text-sm font-semibold text-slate-800">Map dashboard</h1>
        <DropdownMenu>
          <DropdownMenuTrigger
            id="dashboard-tools"
            className="min-h-[44px] rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Tools
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-44">
            {tabs.map((tab) => (
              <DropdownMenuItem
                key={tab.id}
                className="min-h-[44px]"
                onClick={() => {
                  panelTrigger.current = document.getElementById("dashboard-tools");
                  toggle(tab.id);
                }}
              >
                {tab.label}
                {open && activeTab === tab.id && (
                  <span className="ml-auto text-xs text-team">Open</span>
                )}
              </DropdownMenuItem>
            ))}
            {manager && (
              <>
                <DropdownMenuItem className="min-h-[44px]" render={<Link to="/datasets" />}>
                  Datasets
                </DropdownMenuItem>
                <DropdownMenuItem className="min-h-[44px]" render={<Link to="/datasets/import" />}>
                  Import dataset
                </DropdownMenuItem>
              </>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      </header>
      <header className="hidden h-14 shrink-0 items-center gap-4 border-b border-slate-200 bg-white px-5 shadow-sm xl:flex">
        {/* Brand */}
        <div className="flex shrink-0 items-center">
          <NestLogo width={88} className="p-2" />
        </div>

        <div className="flex-1" />

        <>
          <div className="mx-1 h-6 w-px bg-slate-200" />

          <nav aria-label="Tools" className="flex shrink-0 items-center gap-1">
            {tabs.map((t) => {
              const pressed = open && activeTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={pressed}
                  data-map-panel={t.id}
                  onClick={(event) => {
                    panelTrigger.current = event.currentTarget;
                    toggle(t.id);
                  }}
                  className={`rounded-lg px-2.5 py-2 text-sm font-semibold ${
                    pressed ? "bg-team-soft text-team" : "text-slate-600 hover:bg-slate-50"
                  }`}
                >
                  {t.label}
                </button>
              );
            })}
          </nav>

          <div className="mx-1 h-6 w-px bg-slate-200" />
        </>

        {manager && (
          <Link
            to="/datasets"
            className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Datasets
          </Link>
        )}
        {manager && (
          <Link
            to="/datasets/import"
            className="flex shrink-0 items-center gap-2 rounded-lg bg-team px-4 py-2 text-sm font-semibold text-team-foreground shadow-sm"
          >
            <span aria-hidden="true">↑</span> Import dataset
          </Link>
        )}
        <div className="mx-1 h-6 w-px bg-slate-200" />

        {/* User badge */}
        {user && (
          <div
            className="flex min-w-0 items-center gap-1.5 rounded-lg border border-team bg-team-soft px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-team"
            title={`${user.name} · ${user.team?.name ?? "Team unavailable"}`}
          >
            <svg
              className="h-3 w-3 shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z"
              />
            </svg>
            <span className="truncate">
              {user.name} · {user.team?.name ?? "Team unavailable"}
            </span>
          </div>
        )}
      </header>
    </>
  );
}
