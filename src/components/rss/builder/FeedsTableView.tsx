import { useMemo, useState } from "react";
import { Check, Copy, Eye, Pause, Play, RefreshCw, Search, Trash2 } from "lucide-react";
import { toast } from "sonner";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { rssErrorMessage } from "../../../lib/rssReader";
import { useRssStudioMutations } from "../../../hooks/useRssStudio";
import type { StudioSource } from "../../../services/api/rssStudioApi";
import {
  bundlePillClasses,
  PLATFORM_PILLS,
  platformBadgeClasses,
  platformGroupForKind,
  type PlatformGroup,
  shortTimeAgo,
  SOURCE_KIND_LABELS,
} from "./builderUtils";

type SortKey = "name" | "status" | "recent";

interface Props {
  sources: StudioSource[];
  isAdmin: boolean;
  onOpenBundle: (slug: string) => void;
  onPreviewSource: (source: StudioSource) => void;
}

export default function FeedsTableView({
  sources,
  isAdmin,
  onOpenBundle,
  onPreviewSource,
}: Props) {
  const { refresh, toggleSource, deleteSource } = useRssStudioMutations();
  const [search, setSearch] = useState("");
  const [platform, setPlatform] = useState<PlatformGroup>("all");
  const [sortBy, setSortBy] = useState<SortKey>("name");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<StudioSource | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = sources.filter((src) => {
      if (platform !== "all" && platformGroupForKind(src.kind) !== platform) {
        return false;
      }
      if (!q) return true;
      return (
        src.name.toLowerCase().includes(q) ||
        src.url.toLowerCase().includes(q) ||
        src.bundles.some((b) => b.name.toLowerCase().includes(q))
      );
    });

    const statusRank = (src: StudioSource) => {
      if (!src.enabled) return 3;
      if (src.last_status === "ok") return 0;
      if (src.last_status === "never") return 1;
      return 2;
    };

    return [...list].sort((a, b) => {
      if (sortBy === "status") {
        return statusRank(a) - statusRank(b) || a.name.localeCompare(b.name);
      }
      if (sortBy === "recent") {
        const ta = a.last_fetched_at ? Date.parse(a.last_fetched_at) : 0;
        const tb = b.last_fetched_at ? Date.parse(b.last_fetched_at) : 0;
        return tb - ta || a.name.localeCompare(b.name);
      }
      return a.name.localeCompare(b.name);
    });
  }, [sources, search, platform, sortBy]);

  const copyXml = async (src: StudioSource) => {
    try {
      await navigator.clipboard.writeText(src.xml_url);
      setCopiedId(src.id);
      toast.success(`Copied XML link for ${src.name}.`);
      window.setTimeout(() => setCopiedId((prev) => (prev === src.id ? null : prev)), 1800);
    } catch {
      toast.error("Failed to copy XML link.");
    }
  };

  const handleRefresh = (src: StudioSource) => {
    refresh.mutate(
      { source_id: src.id },
      {
        onSuccess: () => toast.success(`Scrape started for ${src.name}.`),
        onError: (e) => toast.error(rssErrorMessage(e)),
      },
    );
  };

  const handleToggle = (src: StudioSource) => {
    toggleSource.mutate(src.id, {
      onSuccess: (updated) =>
        toast.success(`${updated.name} ${updated.enabled ? "resumed" : "paused"}.`),
      onError: (e) => toast.error(rssErrorMessage(e)),
    });
  };

  const statusMeta = (src: StudioSource) => {
    if (!src.enabled) return { dot: "bg-slate-300", label: "Paused" };
    if (src.last_status === "ok") return { dot: "bg-emerald-500", label: "OK" };
    if (src.last_status === "never") return { dot: "bg-amber-400", label: "Pending" };
    return { dot: "bg-red-500", label: src.last_status || "Error" };
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center gap-3 border-b border-slate-200 bg-white px-6 py-3.5">
        <div className="relative min-w-0 flex-1 basis-full sm:max-w-xs sm:basis-52">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter feeds…"
            aria-label="Filter feeds"
            className="pl-8"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="Platform filter">
          {PLATFORM_PILLS.map((pill) => {
            const active = platform === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setPlatform(pill.id)}
                className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-50"
                }`}
              >
                {pill.label}
              </button>
            );
          })}
        </div>

        <div className="ml-auto flex items-center gap-2">
          <span className="text-xs text-slate-400">{filtered.length} feeds</span>
          <select
            aria-label="Sort feeds"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="h-8 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-medium text-slate-700 focus:outline-none focus:ring-2 focus:ring-slate-300"
          >
            <option value="name">Sort: Name</option>
            <option value="status">Sort: Status</option>
            <option value="recent">Sort: Recently Checked</option>
          </select>
        </div>
      </div>

      {/* Table */}
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
        <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xs">
          {filtered.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-400">
              No feeds match your current filter.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {filtered.map((src) => {
                const status = statusMeta(src);
                return (
                  <div
                    key={src.id}
                    className={`flex flex-col gap-3 px-4 py-3 transition hover:bg-slate-50/70 lg:flex-row lg:items-center ${
                      !src.enabled ? "opacity-65" : ""
                    }`}
                  >
                    {/* Platform + Name + URL */}
                    <div className="flex min-w-0 flex-1 items-start gap-3">
                      <span
                        className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[11px] font-medium ${platformBadgeClasses(src.kind)}`}
                      >
                        {SOURCE_KIND_LABELS[src.kind] ?? src.kind}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold text-slate-900">
                            {src.name}
                          </span>
                          <span className="shrink-0 text-[11px] tabular-nums text-slate-400">
                            {src.item_count} cached
                          </span>
                        </div>
                        <p className="truncate text-xs text-slate-400">{src.url}</p>
                      </div>
                    </div>

                    {/* Bundle pills */}
                    <div className="flex flex-wrap items-center gap-1 lg:w-64 lg:shrink-0">
                      {src.bundles.length === 0 ? (
                        <span className="text-[11px] text-slate-300">Unbundled</span>
                      ) : (
                        src.bundles.slice(0, 3).map((b) => (
                          <button
                            key={b.slug}
                            type="button"
                            onClick={() => onOpenBundle(b.slug)}
                            className={`rounded-full border px-2 py-0.5 text-[11px] font-medium transition ${bundlePillClasses(b.slug)}`}
                          >
                            {b.name}
                          </button>
                        ))
                      )}
                      {src.bundles.length > 3 && (
                        <span className="text-[11px] text-slate-400">
                          +{src.bundles.length - 3}
                        </span>
                      )}
                    </div>

                    {/* Status + last checked */}
                    <div
                      className="flex w-36 shrink-0 items-center gap-2 text-xs text-slate-500"
                      title={src.last_error || undefined}
                    >
                      <span className={`size-2 shrink-0 rounded-full ${status.dot}`} />
                      <span className="truncate">
                        {status.label} · {shortTimeAgo(src.last_fetched_at)}
                      </span>
                    </div>

                    {/* Actions */}
                    <div className="flex shrink-0 items-center gap-1">
                      <Button
                        type="button"
                        variant="outline"
                        size="xs"
                        onClick={() => copyXml(src)}
                        title={src.xml_url}
                      >
                        {copiedId === src.id ? (
                          <Check className="mr-1 size-3 text-emerald-600" />
                        ) : (
                          <Copy className="mr-1 size-3" />
                        )}
                        {copiedId === src.id ? "Copied" : "Copy XML"}
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-xs"
                        onClick={() => onPreviewSource(src)}
                        title="Preview posts"
                        aria-label={`Preview ${src.name}`}
                      >
                        <Eye className="size-3.5" />
                      </Button>
                      {isAdmin && (
                        <>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            disabled={refresh.isPending}
                            onClick={() => handleRefresh(src)}
                            title="Force refresh"
                            aria-label={`Refresh ${src.name}`}
                          >
                            <RefreshCw className="size-3.5" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            disabled={toggleSource.isPending}
                            onClick={() => handleToggle(src)}
                            title={src.enabled ? "Pause feed" : "Resume feed"}
                            aria-label={src.enabled ? `Pause ${src.name}` : `Resume ${src.name}`}
                          >
                            {src.enabled ? (
                              <Pause className="size-3.5" />
                            ) : (
                              <Play className="size-3.5" />
                            )}
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-xs"
                            onClick={() => setDeleting(src)}
                            title="Delete feed"
                            aria-label={`Delete ${src.name}`}
                            className="text-red-600 hover:bg-red-50 hover:text-red-700"
                          >
                            <Trash2 className="size-3.5" />
                          </Button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Delete confirmation */}
      <AlertDialog open={Boolean(deleting)} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete feed?</AlertDialogTitle>
            <AlertDialogDescription>
              This removes <strong>{deleting?.name}</strong> from the self-hosted engine and all
              bundles it belongs to.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                if (!deleting) return;
                deleteSource.mutate(deleting.id, {
                  onSuccess: () => {
                    toast.success(`Deleted ${deleting.name}.`);
                    setDeleting(null);
                  },
                  onError: (e) => toast.error(rssErrorMessage(e)),
                });
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
