import { useEffect, useRef, type RefObject } from "react";
import { useAuthStore } from "../../stores/useAuthStore";
import { useTrayStore } from "../../stores/useTrayStore";
import { useActiveTrayTab, useTrayTabs } from "../../hooks/useActiveTrayTab";
import AnalyticsPanel from "../widgets/AnalyticsPanel";
import DisasterPanel from "../widgets/DisasterPanel";
import RssFeedPanel from "../widgets/RssFeedPanel";
import VideoPanel from "../widgets/VideoPanel";
import DatasetRecordsPanel from "../map/DatasetRecordsPanel";
import { DisasterLayers, RssFeedSettings, VideoLinkManager } from "./SourceTools";

function Panel({ children, manage }: { children: React.ReactNode; manage?: React.ReactNode }) {
  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="min-h-0 flex-1 overflow-hidden">{children}</div>
      {manage && (
        <div className="max-h-[40%] shrink-0 overflow-y-auto border-t border-slate-200 bg-white xl:max-h-40">
          {manage}
        </div>
      )}
    </div>
  );
}

/** Popups inside a panel that should handle Esc before the drawer does. */
const INNER_POPUP = '[role="dialog"], [role="alertdialog"], [role="listbox"], [role="menu"]';

/**
 * The panel opened from the navbar. It docks below the map and takes 40% of the left
 * column. It closes on Esc, on the navbar button, or on its own close button.
 */
export default function PanelDock({
  panelTrigger,
}: {
  panelTrigger: RefObject<HTMLElement | null>;
}) {
  const open = useTrayStore((s) => s.open);
  const close = useTrayStore((s) => s.close);
  const active = useActiveTrayTab();
  const tabs = useTrayTabs();
  const user = useAuthStore((s) => s.user);
  const heading = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const frame = requestAnimationFrame(() => heading.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [open, active]);

  useEffect(() => {
    if (!open) return;
    const opener = panelTrigger.current;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;
      if (event.target instanceof Element && event.target.closest(INNER_POPUP)) return;
      close();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      if (document.activeElement !== document.body) return;
      if (opener?.offsetWidth) opener.focus();
      else {
        const tools = document.getElementById("dashboard-tools");
        const desktopAction = document.querySelector<HTMLElement>("[data-map-panel]");
        (tools?.offsetWidth ? tools : desktopAction)?.focus();
      }
    };
  }, [open, close, panelTrigger]);

  if (!open) return null;
  const label = tabs.find((t) => t.id === active)?.label ?? "Panel";

  return (
    <section
      aria-label={`${label} panel`}
      className="flex min-h-0 min-w-0 flex-1 flex-col border-t-2 border-slate-300 bg-white xl:flex-[0_0_40%]"
    >
      <header className="flex min-h-[44px] shrink-0 items-center justify-between border-b border-slate-200 bg-slate-50 px-3 xl:min-h-10 xl:px-4">
        <h2 ref={heading} tabIndex={-1} className="text-sm font-semibold text-slate-900">
          {label}
        </h2>
        <button
          type="button"
          onClick={close}
          aria-label={`Close ${label} panel`}
          className="min-h-[44px] min-w-[44px] rounded-md px-2 py-1 text-sm font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-800 xl:min-h-0 xl:min-w-0"
        >
          ✕
        </button>
      </header>
      <div className="min-h-0 flex-1 overflow-hidden">
        {active === "results" && <DatasetRecordsPanel />}
        {active === "totals" && <AnalyticsPanel />}
        {active === "news" && (
          <Panel manage={user?.role === "admin" ? <RssFeedSettings /> : undefined}>
            <RssFeedPanel />
          </Panel>
        )}
        {active === "video" && (
          <Panel manage={<VideoLinkManager />}>
            <VideoPanel />
          </Panel>
        )}
        {active === "disasters" && (
          <Panel manage={<DisasterLayers />}>
            <DisasterPanel />
          </Panel>
        )}
      </div>
    </section>
  );
}
