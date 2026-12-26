import { lazy, Suspense, useRef, useState } from "react";
import CommandBar from "../components/dashboard/CommandBar";
import ExploreSidebar from "../components/explore/ExploreSidebar";
import DatasetWorkspaceSidebar from "../components/explore/DatasetWorkspaceSidebar";
import { useAuthStore } from "../stores/useAuthStore";
import { usesDatasetWorkspace } from "../lib/teamAccess";
import StatusBar from "../components/dashboard/StatusBar";
import SummaryBar from "../components/dashboard/SummaryBar";
import PanelDock from "../components/dashboard/PanelDock";
import MapStyleControl from "../components/map/MapStyleControl";
import { ElectionCountdown } from "../components/dashboard/SourceTools";
import { useTrayStore } from "../stores/useTrayStore";

// Lazy-load the map to avoid SSR issues with Leaflet
const MapCanvas = lazy(() => import("../components/map/MapCanvas"));

export default function Dashboard() {
  const user = useAuthStore((s) => s.user);
  const datasetWorkspace = usesDatasetWorkspace(user);
  const [view, setView] = useState(datasetWorkspace ? "workspace" : "map");
  const panelOpen = useTrayStore((s) => s.open);
  const closePanel = useTrayStore((s) => s.close);
  const panelTrigger = useRef<HTMLElement | null>(null);
  const showMap = !panelOpen && view === "map";
  const showWorkspace = !panelOpen && view === "workspace";
  const workspaceLabel = datasetWorkspace ? "Workspace" : "Explore";

  function selectView(next: "map" | "workspace") {
    setView(next);
    closePanel();
  }

  return (
    <div className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-slate-50">
      {/* Navigation Bar */}
      <CommandBar panelTrigger={panelTrigger} />

      <div
        role="group"
        aria-label="Map dashboard view"
        className="grid shrink-0 grid-cols-2 gap-1 border-b border-slate-200 bg-white p-1.5 xl:hidden"
      >
        {(
          [
            ["map", "Map"],
            ["workspace", workspaceLabel],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-controls={id === "map" ? "dashboard-map" : "dashboard-workspace"}
            aria-pressed={!panelOpen && view === id}
            onClick={() => selectView(id)}
            className="min-h-[44px] rounded-md px-2 text-sm font-semibold text-slate-600 hover:bg-slate-100 aria-pressed:bg-team-soft aria-pressed:text-team"
          >
            {label}
          </button>
        ))}
      </div>

      {/* Main content — left column (map + tray) + right sidebar */}
      <div className="flex min-h-0 min-w-0 flex-1 overflow-hidden">
        {/* Left column: one-third wide for every team; summary bar above the map */}
        <div
          className={`${showMap || panelOpen ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 flex-col overflow-hidden xl:flex xl:w-1/3 xl:shrink-0 xl:flex-none`}
        >
          <main
            id="dashboard-map"
            aria-label="Map"
            className={`${showMap ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 flex-col overflow-hidden xl:flex`}
          >
            {!datasetWorkspace && <SummaryBar />}
            <div className="relative min-h-0 flex-1 overflow-hidden">
              {/* Isolated stacking context keeps Leaflet z-indices contained */}
              <div className="absolute inset-0 [isolation:isolate]">
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center text-slate-400 text-sm gap-2">
                      <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                        <circle
                          className="opacity-25"
                          cx="12"
                          cy="12"
                          r="10"
                          stroke="currentColor"
                          strokeWidth="4"
                        />
                        <path
                          className="opacity-75"
                          fill="currentColor"
                          d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
                        />
                      </svg>
                      Loading map…
                    </div>
                  }
                >
                  <MapCanvas key={String(datasetWorkspace)} datasetWorkspace={datasetWorkspace} />
                  <MapStyleControl />
                </Suspense>
              </div>
            </div>
          </main>
          <PanelDock panelTrigger={panelTrigger} />
        </div>

        {/* Right panel: countdown strip, then the sidebar */}
        <aside
          id="dashboard-workspace"
          aria-label={workspaceLabel}
          className={`${showWorkspace ? "flex" : "hidden"} min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-white xl:flex xl:border-l xl:border-slate-200 xl:shadow-sm`}
        >
          <div className="min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
            <div className="xl:sticky xl:top-0 xl:z-10">
              <ElectionCountdown />
            </div>
            {datasetWorkspace ? <DatasetWorkspaceSidebar /> : <ExploreSidebar />}
          </div>
        </aside>
      </div>

      {/* Status bar */}
      <StatusBar workspaceTeam={datasetWorkspace ? user?.team?.name : undefined} />
    </div>
  );
}
