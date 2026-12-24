import { useMemo, useState } from "react";
import { BarChart3, Layers, Plus, Radio, Rss, Settings, Star } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { rssErrorMessage } from "../../../lib/rssReader";
import { useRssStudioMutations, useRssStudioState } from "../../../hooks/useRssStudio";
import type { StudioSettings, StudioSource } from "../../../services/api/rssStudioApi";
import BundleDetailView from "./BundleDetailView";
import BundleComparisonReportDialog from "./BundleComparisonReportDialog";
import BundlesListView from "./BundlesListView";
import FeedsTableView from "./FeedsTableView";
import NewSourceModal from "./NewSourceModal";
import SourcePreviewDialog from "./SourcePreviewDialog";

type BuilderSection = "feeds" | "bundles";

interface Props {
  isAdmin: boolean;
}

export default function RssFeedBuilder({ isAdmin }: Props) {
  const stateQuery = useRssStudioState(true);
  const state = stateQuery.data;
  const sources = state?.sources ?? [];
  const bundles = state?.bundles ?? [];

  const [section, setSection] = useState<BuilderSection>("feeds");
  const [selectedBundleSlug, setSelectedBundleSlug] = useState<string | null>(null);
  const [newFeedOpen, setNewFeedOpen] = useState(false);
  const [previewSource, setPreviewSource] = useState<StudioSource | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [comparisonOpen, setComparisonOpen] = useState(false);

  const starredBundles = useMemo(
    () => bundles.filter((b) => b.starred).sort((a, b) => a.name.localeCompare(b.name)),
    [bundles],
  );

  const activeBundle = useMemo(
    () => bundles.find((b) => b.slug === selectedBundleSlug) ?? null,
    [bundles, selectedBundleSlug],
  );

  const openBundle = (slug: string) => {
    setSection("bundles");
    setSelectedBundleSlug(slug);
  };

  const openSection = (next: BuilderSection) => {
    setSection(next);
    setSelectedBundleSlug(null);
  };

  if (stateQuery.isLoading) {
    return (
      <div className="flex flex-1 items-center justify-center bg-slate-50 p-8 text-sm text-slate-400">
        Loading Feed Builder…
      </div>
    );
  }

  if (stateQuery.isError) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-3 bg-slate-50 p-8">
        <p className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          {rssErrorMessage(stateQuery.error)}
        </p>
        <Button type="button" variant="outline" size="sm" onClick={() => void stateQuery.refetch()}>
          Retry
        </Button>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col xl:flex-row">
      <nav aria-label="Feed Builder sections" className="flex shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white px-3 py-1 xl:hidden">
        <Button
          type="button"
          variant={section === "feeds" && !activeBundle ? "default" : "ghost"}
          aria-pressed={section === "feeds" && !activeBundle}
          onClick={() => openSection("feeds")}
          className="min-h-[44px]"
        >
          My Feeds
        </Button>
        <Button
          type="button"
          variant={section === "bundles" ? "default" : "ghost"}
          aria-pressed={section === "bundles"}
          onClick={() => openSection("bundles")}
          className="min-h-[44px]"
        >
          Bundles
        </Button>
        {(isAdmin || starredBundles.length > 0) && (
          <DropdownMenu>
            <DropdownMenuTrigger className="min-h-[44px] rounded-lg px-3 text-sm font-semibold text-slate-700 hover:bg-slate-50">
              Builder tools
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-48">
              {isAdmin && <DropdownMenuItem onClick={() => setNewFeedOpen(true)}>New Feed</DropdownMenuItem>}
              {isAdmin && state?.settings && (
                <DropdownMenuItem onClick={() => setSettingsOpen(true)}>Poller settings</DropdownMenuItem>
              )}
              {starredBundles.length > 0 && (
                <>
                  <DropdownMenuItem onClick={() => setComparisonOpen(true)}>Compare starred</DropdownMenuItem>
                  {starredBundles.map((bundle) => (
                    <DropdownMenuItem key={bundle.slug} onClick={() => openBundle(bundle.slug)}>
                      <Star className="size-3.5 shrink-0 text-amber-500" aria-hidden="true" />
                      <span className="min-w-0 truncate">{bundle.name}</span>
                    </DropdownMenuItem>
                  ))}
                </>
              )}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </nav>
      {/* Left Sidebar */}
      <aside
        aria-label="Feed Builder navigation"
        className="hidden min-h-0 w-64 shrink-0 flex-col overflow-y-auto border-r border-slate-200 bg-white xl:flex"
      >
        <div className="p-3.5">
          {isAdmin && (
            <Button
              type="button"
              className="mb-3 w-full justify-center"
              onClick={() => setNewFeedOpen(true)}
            >
              <Plus className="mr-1.5 size-4" />
              New Feed
            </Button>
          )}

          <nav className="space-y-1">
            <SidebarNavButton
              active={section === "feeds" && !activeBundle}
              icon={<Rss className="size-4" />}
              label="My Feeds"
              count={sources.length}
              onClick={() => openSection("feeds")}
            />
            <SidebarNavButton
              active={section === "bundles" && !activeBundle}
              icon={<Layers className="size-4" />}
              label="Bundles"
              count={bundles.length}
              onClick={() => openSection("bundles")}
            />
          </nav>

          {/* Starred Bundles */}
          <div className="mt-6">
            <div className="mb-2 flex items-center gap-1.5 px-2.5 text-[11px] font-semibold tracking-wider text-slate-400 uppercase">
              <Star className="size-3 fill-amber-400 text-amber-400" />
              Starred
            </div>
            {starredBundles.length === 0 ? (
              <p className="px-2.5 text-xs text-slate-400">No starred bundles yet.</p>
            ) : (
              <ul className="space-y-0.5">
                {starredBundles.map((b) => (
                  <li key={b.slug}>
                    <button
                      type="button"
                      onClick={() => openBundle(b.slug)}
                      className={`flex w-full items-center justify-between rounded-xl px-2.5 py-1.5 text-left text-xs font-medium transition ${
                        activeBundle?.slug === b.slug
                          ? "bg-slate-900 text-white"
                          : "text-slate-700 hover:bg-slate-100"
                      }`}
                    >
                      <span className="truncate">{b.name}</span>
                      <span
                        className={`ml-2 shrink-0 text-[10px] tabular-nums ${
                          activeBundle?.slug === b.slug ? "text-slate-300" : "text-slate-400"
                        }`}
                      >
                        {b.item_count ?? 0}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
            {starredBundles.length > 0 && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="mt-3 w-full justify-center"
                onClick={() => setComparisonOpen(true)}
              >
                <BarChart3 className="mr-1.5 size-3.5" />
                Compare starred
              </Button>
            )}
          </div>
        </div>

        {/* Engine Status Footer */}
        <div className="mt-auto border-t border-slate-100 px-3.5 py-3">
          <div className="flex items-center justify-between gap-2 text-[11px] text-slate-500">
            <span className="inline-flex min-w-0 items-center gap-1.5 truncate">
              <Radio
                className={`size-3 shrink-0 ${
                  state?.session_status === "ok" ? "text-emerald-500" : "text-amber-500"
                }`}
              />
              <span className="truncate">
                Poller: {state?.poller_status ?? "ok"} · {sources.length} feeds · {bundles.length}{" "}
                bundles
              </span>
            </span>
            {isAdmin && state?.settings && (
              <button
                type="button"
                aria-label="Poller settings"
                title="Poller settings"
                onClick={() => setSettingsOpen(true)}
                className="shrink-0 rounded-md p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
              >
                <Settings className="size-3.5" />
              </button>
            )}
          </div>
        </div>
      </aside>

      {/* Main Content */}
      <section className="flex min-h-0 min-w-0 flex-1 flex-col bg-slate-50">
        {activeBundle ? (
          <BundleDetailView
            bundle={activeBundle}
            sources={sources}
            isAdmin={isAdmin}
            onBack={() => {
              setSelectedBundleSlug(null);
              setSection("bundles");
            }}
            onDeleted={() => {
              setSelectedBundleSlug(null);
              setSection("bundles");
            }}
          />
        ) : section === "bundles" ? (
          <BundlesListView
            bundles={bundles}
            sources={sources}
            isAdmin={isAdmin}
            onOpenBundle={openBundle}
          />
        ) : (
          <FeedsTableView
            sources={sources}
            isAdmin={isAdmin}
            onOpenBundle={openBundle}
            onPreviewSource={setPreviewSource}
          />
        )}
      </section>

      {isAdmin && <NewSourceModal open={newFeedOpen} onOpenChange={setNewFeedOpen} />}

      <SourcePreviewDialog
        source={previewSource}
        isAdmin={isAdmin}
        onOpenChange={(open) => !open && setPreviewSource(null)}
      />

      <BundleComparisonReportDialog
        open={comparisonOpen}
        onOpenChange={setComparisonOpen}
        bundles={starredBundles.map(({ slug, name }) => ({ slug, name }))}
      />

      {isAdmin && state?.settings && (
        <PollerSettingsDialog
          open={settingsOpen}
          settings={state.settings}
          onOpenChange={setSettingsOpen}
        />
      )}
    </div>
  );
}

function SidebarNavButton({
  active,
  icon,
  label,
  count,
  onClick,
}: {
  active: boolean;
  icon: React.ReactNode;
  label: string;
  count: number;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-sm font-medium transition ${
        active ? "bg-slate-900 text-white" : "text-slate-700 hover:bg-slate-100"
      }`}
    >
      {icon}
      <span className="flex-1 text-left">{label}</span>
      <span
        className={`rounded-full px-2 py-0.5 text-[11px] tabular-nums ${
          active ? "bg-white/15 text-white" : "bg-slate-100 text-slate-500"
        }`}
      >
        {count}
      </span>
    </button>
  );
}

function PollerSettingsDialog({
  open,
  settings,
  onOpenChange,
}: {
  open: boolean;
  settings: StudioSettings;
  onOpenChange: (open: boolean) => void;
}) {
  const { updateSettings } = useRssStudioMutations();
  const [enabled, setEnabled] = useState(settings.enabled);
  const [interval, setIntervalMinutes] = useState(settings.poll_interval_minutes);
  const [limit, setLimit] = useState(settings.per_source_limit);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    updateSettings.mutate(
      {
        enabled,
        poll_interval_minutes: Math.max(1, Math.min(1440, interval || 10)),
        per_source_limit: Math.max(1, Math.min(50, limit || 10)),
      },
      {
        onSuccess: () => {
          toast.success("Poller settings updated.");
          onOpenChange(false);
        },
        onError: (err) => toast.error(rssErrorMessage(err)),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <form onSubmit={handleSubmit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>Poller Settings</DialogTitle>
            <DialogDescription>
              Configure background scraping cadence for self-hosted sources.
            </DialogDescription>
          </DialogHeader>

          <label className="flex items-center gap-2 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={enabled}
              onChange={(e) => setEnabled(e.target.checked)}
              className="size-4 accent-slate-900"
            />
            Background poller enabled
          </label>

          <div className="grid gap-1.5">
            <Label htmlFor="poller-interval">Poll interval (minutes)</Label>
            <Input
              id="poller-interval"
              type="number"
              min={1}
              max={1440}
              value={interval}
              onChange={(e) => setIntervalMinutes(Number(e.target.value))}
            />
          </div>

          <div className="grid gap-1.5">
            <Label htmlFor="poller-limit">Items per source</Label>
            <Input
              id="poller-limit"
              type="number"
              min={1}
              max={50}
              value={limit}
              onChange={(e) => setLimit(Number(e.target.value))}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={updateSettings.isPending}>
              {updateSettings.isPending ? "Saving…" : "Save"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
