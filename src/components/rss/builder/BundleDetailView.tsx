import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeft,
  BarChart3,
  BookmarkPlus,
  Check,
  Copy,
  ExternalLink,
  Rss,
  RefreshCw,
  Save,
  SlidersHorizontal,
  Star,
  Trash2,
  X,
} from "lucide-react";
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
import { Label } from "@/components/ui/label";
import { isSafeHref } from "../../../lib/appRegistry";
import { rssErrorMessage } from "../../../lib/rssReader";
import { useRssFeedMutations, useRssFeeds } from "../../../hooks/useRssFeeds";
import { useRssStudioMutations, useStudioBundlePreview } from "../../../hooks/useRssStudio";
import type {
  StudioBundle,
  StudioFilterField,
  StudioPreviewItem,
  StudioSource,
} from "../../../services/api/rssStudioApi";
import {
  platformBadgeClasses,
  shortCompactAge,
  shortTimeAgo,
  SOURCE_KIND_LABELS,
} from "./builderUtils";
import BundleComparisonReportDialog from "./BundleComparisonReportDialog";

type DetailTab = "overview" | "filters";

const APPLY_TO_OPTIONS: Array<{ value: StudioFilterField; label: string }> = [
  { value: "title", label: "Title" },
  { value: "description", label: "Description" },
  { value: "link", label: "Link" },
];

const AGE_PRESETS = [
  { label: "24h", hours: 24 },
  { label: "3d", hours: 72 },
  { label: "7d", hours: 168 },
  { label: "30d", hours: 720 },
  { label: "Off", hours: 0 },
];

interface Props {
  bundle: StudioBundle;
  sources: StudioSource[];
  isAdmin: boolean;
  onBack: () => void;
  onDeleted: () => void;
}

export default function BundleDetailView({ bundle, sources, isAdmin, onBack, onDeleted }: Props) {
  const previewQuery = useStudioBundlePreview(bundle.slug);
  const { updateBundle, deleteBundle, refresh } = useRssStudioMutations();
  const feedsQuery = useRssFeeds();
  const { create: createReaderFeed } = useRssFeedMutations();

  const [activeTab, setActiveTab] = useState<DetailTab>("overview");
  const [reportOpen, setReportOpen] = useState(false);
  const [name, setName] = useState(bundle.name);
  const [description, setDescription] = useState(bundle.description || "");
  const [sourceIds, setSourceIds] = useState<string[]>(bundle.source_ids);
  const [sourceSearch, setSourceSearch] = useState("");
  const [hideNoImage, setHideNoImage] = useState(bundle.hide_no_image);
  const [hideNoDesc, setHideNoDesc] = useState(bundle.hide_no_description);
  const [dedupTitles, setDedupTitles] = useState(bundle.dedup_titles);
  const [dedupDescs, setDedupDescs] = useState(bundle.dedup_descriptions);
  const [cleanTitle, setCleanTitle] = useState(bundle.clean_title);
  const [whitelist, setWhitelist] = useState<string[]>(bundle.whitelist);
  const [blacklist, setBlacklist] = useState<string[]>(bundle.blacklist);
  const [wlFields, setWlFields] = useState<StudioFilterField[]>(
    bundle.whitelist_fields?.length ? bundle.whitelist_fields : ["title", "description"],
  );
  const [blFields, setBlFields] = useState<StudioFilterField[]>(
    bundle.blacklist_fields?.length ? bundle.blacklist_fields : ["title", "description"],
  );
  const [maxAgeHours, setMaxAgeHours] = useState<number>(bundle.max_age_hours ?? 168);
  const [maxItems, setMaxItems] = useState<number>(bundle.max_items ?? 50);
  const [copied, setCopied] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  // Reset to Overview when navigating to a different bundle.
  useEffect(() => {
    setActiveTab("overview");
  }, [bundle.slug]);

  // Sync draft state when navigating to a different bundle or receiving server updates.
  useEffect(() => {
    setName(bundle.name);
    setDescription(bundle.description || "");
    setSourceIds(bundle.source_ids);
    setHideNoImage(bundle.hide_no_image);
    setHideNoDesc(bundle.hide_no_description);
    setDedupTitles(bundle.dedup_titles);
    setDedupDescs(bundle.dedup_descriptions);
    setCleanTitle(bundle.clean_title);
    setWhitelist(bundle.whitelist);
    setBlacklist(bundle.blacklist);
    setWlFields(
      bundle.whitelist_fields?.length ? bundle.whitelist_fields : ["title", "description"],
    );
    setBlFields(
      bundle.blacklist_fields?.length ? bundle.blacklist_fields : ["title", "description"],
    );
    setMaxAgeHours(bundle.max_age_hours ?? 168);
    setMaxItems(bundle.max_items ?? 50);
  }, [bundle]);

  const alreadyInReader = useMemo(
    () => (feedsQuery.data ?? []).some((f) => f.url === bundle.xml_url),
    [feedsQuery.data, bundle.xml_url],
  );

  const includedSources = useMemo(() => {
    const list = bundle.source_ids.includes("*")
      ? sources
      : sources.filter((s) => bundle.source_ids.includes(s.id));
    return [...list].sort((a, b) => a.name.localeCompare(b.name));
  }, [sources, bundle.source_ids]);

  const visibleSources = useMemo(() => {
    const q = sourceSearch.trim().toLowerCase();
    return [...sources]
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.url.toLowerCase().includes(q))
      .sort((a, b) => {
        const aSel = sourceIds.includes(a.id) ? 0 : 1;
        const bSel = sourceIds.includes(b.id) ? 0 : 1;
        return aSel - bSel || a.name.localeCompare(b.name);
      });
  }, [sources, sourceSearch, sourceIds]);

  const activeFilterCount = useMemo(() => {
    const globalCount =
      Number(hideNoImage) +
      Number(hideNoDesc) +
      Number(dedupTitles) +
      Number(dedupDescs) +
      Number(cleanTitle);
    return globalCount + whitelist.length + blacklist.length;
  }, [
    hideNoImage,
    hideNoDesc,
    dedupTitles,
    dedupDescs,
    cleanTitle,
    whitelist.length,
    blacklist.length,
  ]);

  const isDirty = useMemo(() => {
    const arrEq = (a: string[], b: string[]) =>
      a.length === b.length && a.every((v, i) => v === b[i]);
    return (
      name.trim() !== bundle.name ||
      description.trim() !== (bundle.description || "") ||
      !arrEq(sourceIds, bundle.source_ids) ||
      hideNoImage !== bundle.hide_no_image ||
      hideNoDesc !== bundle.hide_no_description ||
      dedupTitles !== bundle.dedup_titles ||
      dedupDescs !== bundle.dedup_descriptions ||
      cleanTitle !== bundle.clean_title ||
      !arrEq(whitelist, bundle.whitelist) ||
      !arrEq(blacklist, bundle.blacklist) ||
      !arrEq(wlFields, bundle.whitelist_fields) ||
      !arrEq(blFields, bundle.blacklist_fields) ||
      maxAgeHours !== bundle.max_age_hours ||
      maxItems !== bundle.max_items
    );
  }, [
    name,
    description,
    sourceIds,
    hideNoImage,
    hideNoDesc,
    dedupTitles,
    dedupDescs,
    cleanTitle,
    whitelist,
    blacklist,
    wlFields,
    blFields,
    maxAgeHours,
    maxItems,
    bundle,
  ]);

  const copyXml = async () => {
    try {
      await navigator.clipboard.writeText(bundle.xml_url);
      setCopied(true);
      toast.success("Bundle XML URL copied.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Failed to copy XML URL.");
    }
  };

  const toggleStar = () => {
    if (!isAdmin) return;
    updateBundle.mutate(
      { slug: bundle.slug, data: { starred: !bundle.starred } },
      {
        onSuccess: (updated) =>
          toast.success(
            updated.starred ? `Starred ${updated.name}.` : `Unstarred ${updated.name}.`,
          ),
        onError: (err) => toast.error(rssErrorMessage(err)),
      },
    );
  };

  const handleSave = () => {
    if (!isAdmin) return;
    const cleanName = name.trim();
    if (!cleanName) {
      toast.error("Bundle name cannot be empty.");
      return;
    }
    updateBundle.mutate(
      {
        slug: bundle.slug,
        data: {
          name: cleanName,
          description: description.trim(),
          source_ids: sourceIds,
          whitelist,
          blacklist,
          whitelist_fields: wlFields,
          blacklist_fields: blFields,
          dedup_titles: dedupTitles,
          dedup_descriptions: dedupDescs,
          hide_no_image: hideNoImage,
          hide_no_description: hideNoDesc,
          clean_title: cleanTitle,
          max_age_hours: Math.max(0, Math.min(8760, Number(maxAgeHours) || 0)),
          max_items: Math.max(1, Math.min(200, Number(maxItems) || 50)),
        },
      },
      {
        onSuccess: () => {
          toast.success("Bundle settings saved and preview updated.");
          void previewQuery.refetch();
        },
        onError: (err) => toast.error(rssErrorMessage(err)),
      },
    );
  };

  const handleRefresh = () => {
    refresh.mutate(
      { bundle_slug: bundle.slug },
      {
        onSuccess: (res) =>
          toast.success(`Scrape started for ${res.target_count} sources in ${bundle.name}.`),
        onError: (err) => toast.error(rssErrorMessage(err)),
      },
    );
  };

  const handleAddToReader = () => {
    createReaderFeed.mutate(
      {
        name: bundle.name,
        url: bundle.xml_url,
        category: "Self-Hosted Bundle",
        active: true,
      },
      {
        onSuccess: () => toast.success(`Added "${bundle.name}" to the Articles reader.`),
        onError: (err) => toast.error(rssErrorMessage(err)),
      },
    );
  };

  const toggleSourceId = (id: string) => {
    if (!isAdmin) return;
    setSourceIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const toggleField = (
    field: StudioFilterField,
    list: StudioFilterField[],
    setter: (next: StudioFilterField[]) => void,
  ) => {
    if (!isAdmin) return;
    setter(list.includes(field) ? list.filter((f) => f !== field) : [...list, field]);
  };

  const previewItems = previewQuery.data?.items ?? [];

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Top Header + Sub-tabs */}
      <div className="border-b border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-2 px-3 pt-3 pb-2 sm:gap-3 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <Button type="button" variant="ghost" size="sm" onClick={onBack}>
              <ArrowLeft className="mr-1 size-3.5" />
              Bundles
            </Button>
            <div className="h-5 w-px bg-slate-200" aria-hidden="true" />
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <h2 className="truncate text-base font-semibold text-slate-900">{bundle.name}</h2>
                <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 text-xs font-medium text-slate-600">
                  {includedSources.length} feeds
                </span>
                <button
                  type="button"
                  disabled={!isAdmin}
                  onClick={toggleStar}
                  aria-label={bundle.starred ? "Unstar bundle" : "Star bundle"}
                  className={`rounded-full p-1 transition ${
                    isAdmin ? "hover:bg-slate-100" : "cursor-default"
                  }`}
                >
                  <Star
                    className={`size-4 ${
                      bundle.starred ? "fill-amber-400 text-amber-400" : "text-slate-300"
                    }`}
                  />
                </button>
              </div>
              {bundle.description && (
                <p className="truncate text-xs text-slate-500">{bundle.description}</p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button type="button" size="sm" onClick={() => setReportOpen(true)}>
              <BarChart3 className="mr-1.5 size-3.5" />
              Generate report
            </Button>
            <Button type="button" variant="outline" size="sm" onClick={copyXml}>
              {copied ? (
                <Check className="mr-1.5 size-3.5 text-emerald-600" />
              ) : (
                <Copy className="mr-1.5 size-3.5" />
              )}
              {copied ? "Copied XML" : "Copy XML"}
            </Button>
            {isAdmin && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={refresh.isPending}
                onClick={handleRefresh}
              >
                <RefreshCw
                  className={`mr-1.5 size-3.5 ${refresh.isPending ? "animate-spin" : ""}`}
                />
                Refresh
              </Button>
            )}
          </div>
        </div>

        {/* Overview | Filters Sub-tabs */}
        <div className="flex flex-wrap items-center gap-x-3 px-3 sm:gap-x-6 sm:px-6" role="tablist" aria-label="Bundle views">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "overview"}
            onClick={() => setActiveTab("overview")}
            className={`relative border-b-2 py-2.5 text-sm font-medium transition ${
              activeTab === "overview"
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "filters"}
            onClick={() => setActiveTab("filters")}
            className={`relative inline-flex items-center gap-1.5 border-b-2 py-2.5 text-sm font-medium transition ${
              activeTab === "filters"
                ? "border-slate-900 text-slate-900"
                : "border-transparent text-slate-500 hover:text-slate-800"
            }`}
          >
            Filters
            {activeFilterCount > 0 && (
              <span className="rounded-full border border-slate-200 bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold leading-none text-slate-700">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Tab Content */}
      {activeTab === "overview" ? (
        <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 p-3 sm:p-6">
          <div className="mx-auto flex max-w-6xl flex-col gap-4 xl:flex-row xl:items-start">
            {/* Left/Main Column: Bundle URL Bar + Article Feed List */}
            <div className="min-w-0 flex-1 space-y-5">
              {/* Prominent Bundle URL Bar */}
              <section
                aria-label="Bundle XML URL"
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="mb-2 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5">
                    <span className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                      Bundle URL
                    </span>
                    <a
                      href={bundle.xml_url}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label="Open bundle XML in new tab"
                      className="rounded p-0.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                    >
                      <ExternalLink className="size-3.5" />
                    </a>
                  </div>
                  <span className="rounded-md border border-slate-200 bg-slate-100 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-slate-600">
                    XML
                  </span>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <Input
                    readOnly
                    value={bundle.xml_url}
                    aria-label="Bundle XML URL"
                    onFocus={(e) => e.currentTarget.select()}
                    className="h-9 flex-1 bg-slate-50 font-mono text-xs text-slate-800"
                  />
                  <Button type="button" size="sm" onClick={copyXml} className="h-9 shrink-0 px-4">
                    {copied ? (
                      <Check className="mr-1.5 size-3.5" />
                    ) : (
                      <Copy className="mr-1.5 size-3.5" />
                    )}
                    {copied ? "Copied" : "Copy"}
                  </Button>
                </div>
              </section>

              {/* Live Article Feed List */}
              <section aria-label="Bundle feed articles" className="space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-slate-900">Feed Output</h3>
                    <span className="text-xs text-slate-500">
                      {previewQuery.isLoading
                        ? "Loading…"
                        : `${previewItems.length} post${previewItems.length === 1 ? "" : "s"}`}
                    </span>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={previewQuery.isFetching}
                    onClick={() => void previewQuery.refetch()}
                  >
                    <RefreshCw
                      className={`mr-1 size-3 ${previewQuery.isFetching ? "animate-spin" : ""}`}
                    />
                    Reload
                  </Button>
                </div>

                <FeedArticleList
                  items={previewItems}
                  isLoading={previewQuery.isLoading}
                  isError={previewQuery.isError}
                  error={previewQuery.error}
                  compact={false}
                />
              </section>
            </div>

            {/* Right Sidebar (lg:w-80) */}
            <aside className="w-full min-w-0 shrink-0 space-y-4 xl:w-80">
              {/* Settings Card */}
              <section
                aria-label="Bundle settings"
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <h3 className="mb-3 text-xs font-semibold tracking-wide text-slate-700 uppercase">
                  Settings
                </h3>
                <div className="grid gap-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => setActiveTab("filters")}
                    className="justify-start"
                  >
                    <SlidersHorizontal className="mr-2 size-3.5 text-slate-500" />
                    Edit Filters
                    {activeFilterCount > 0 && (
                      <span className="ml-auto rounded-full bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600">
                        {activeFilterCount}
                      </span>
                    )}
                  </Button>

                  {isAdmin && (
                    <>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={refresh.isPending}
                        onClick={handleRefresh}
                        className="justify-start"
                      >
                        <RefreshCw
                          className={`mr-2 size-3.5 text-slate-500 ${
                            refresh.isPending ? "animate-spin" : ""
                          }`}
                        />
                        Refresh Sources
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={updateBundle.isPending}
                        onClick={toggleStar}
                        className="justify-start"
                      >
                        <Star
                          className={`mr-2 size-3.5 ${
                            bundle.starred ? "fill-amber-400 text-amber-400" : "text-slate-400"
                          }`}
                        />
                        {bundle.starred ? "Starred" : "Star Bundle"}
                      </Button>

                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={alreadyInReader || createReaderFeed.isPending}
                        onClick={handleAddToReader}
                        className="justify-start"
                      >
                        <BookmarkPlus className="mr-2 size-3.5 text-slate-500" />
                        {alreadyInReader ? "In Reader" : "Add to Reader"}
                      </Button>

                      <div className="my-0.5 border-t border-slate-100" />

                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => setConfirmDelete(true)}
                        className="justify-start text-red-600 hover:bg-red-50 hover:text-red-700"
                      >
                        <Trash2 className="mr-2 size-3.5" />
                        Delete Bundle
                      </Button>
                    </>
                  )}
                </div>
              </section>

              {/* Feeds (N) Card */}
              <section
                aria-label="Included feeds"
                className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
              >
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="text-xs font-semibold tracking-wide text-slate-700 uppercase">
                    Feeds ({includedSources.length})
                  </h3>
                  <Button
                    type="button"
                    variant="ghost"
                    size="xs"
                    onClick={() => setActiveTab("filters")}
                    className="text-xs text-slate-600 hover:text-slate-900"
                  >
                    Manage
                  </Button>
                </div>

                {includedSources.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-3 py-5 text-center text-xs text-slate-400">
                    No sources selected in this bundle.
                  </p>
                ) : (
                  <ul className="max-h-80 space-y-2 overflow-y-auto pr-1">
                    {includedSources.map((src) => (
                      <li
                        key={src.id}
                        className="flex items-start gap-2.5 rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2"
                      >
                        <span
                          className={`mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border ${platformBadgeClasses(src.kind)}`}
                          title={SOURCE_KIND_LABELS[src.kind] || src.kind}
                        >
                          <Rss className="size-3" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="truncate text-xs font-medium text-slate-900">
                              {src.name}
                            </span>
                            <span
                              className={`shrink-0 rounded-full border px-1.5 py-0 text-[10px] font-medium ${platformBadgeClasses(src.kind)}`}
                            >
                              {SOURCE_KIND_LABELS[src.kind] || src.kind}
                            </span>
                          </div>
                          <p className="mt-0.5 truncate text-[11px] text-slate-400">{src.url}</p>
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            </aside>
          </div>
        </div>
      ) : (
        /* Filters Tab: Split Configuration + Live Filtered Preview */
        <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(360px,460px)_1fr]">
          {/* Left Column: Configuration & Filters */}
          <section
            aria-label="Bundle filters and configuration"
            className="flex min-h-0 flex-col border-b border-slate-200 bg-white lg:border-r lg:border-b-0"
          >
            <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-5">
              {!isAdmin && (
                <div className="rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs text-slate-600">
                  View-only mode. Ask a team admin to modify bundle filters or sources.
                </div>
              )}

              {/* Name & Description */}
              <div className="grid gap-3">
                <div className="grid gap-1.5">
                  <Label htmlFor="bundle-name">Bundle Name</Label>
                  <Input
                    id="bundle-name"
                    value={name}
                    disabled={!isAdmin}
                    onChange={(e) => setName(e.target.value)}
                    maxLength={120}
                  />
                </div>
                <div className="grid gap-1.5">
                  <Label htmlFor="bundle-desc">Description</Label>
                  <Input
                    id="bundle-desc"
                    value={description}
                    disabled={!isAdmin}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Optional summary of this bundle"
                    maxLength={500}
                  />
                </div>
              </div>

              {/* Included Sources */}
              <div className="rounded-xl border border-slate-200 p-3.5">
                <div className="mb-2 flex items-center justify-between">
                  <span className="text-xs font-semibold tracking-wide text-slate-800 uppercase">
                    Included Sources ({sourceIds.includes("*") ? sources.length : sourceIds.length})
                  </span>
                  {isAdmin && (
                    <div className="flex gap-2 text-xs">
                      <button
                        type="button"
                        onClick={() => setSourceIds(sources.map((s) => s.id))}
                        className="font-medium text-slate-600 hover:text-slate-900"
                      >
                        All
                      </button>
                      <button
                        type="button"
                        onClick={() => setSourceIds([])}
                        className="font-medium text-slate-500 hover:text-slate-900"
                      >
                        Clear
                      </button>
                    </div>
                  )}
                </div>
                <Input
                  type="search"
                  value={sourceSearch}
                  onChange={(e) => setSourceSearch(e.target.value)}
                  placeholder="Search sources…"
                  className="mb-2 h-8 text-xs"
                />
                <div className="max-h-48 space-y-1 overflow-y-auto pr-1">
                  {visibleSources.map((src) => {
                    const checked = sourceIds.includes("*") || sourceIds.includes(src.id);
                    return (
                      <label
                        key={src.id}
                        className={`flex items-center gap-2 rounded-lg px-2 py-1 text-xs ${
                          isAdmin ? "cursor-pointer hover:bg-slate-50" : "cursor-default"
                        }`}
                      >
                        <input
                          type="checkbox"
                          disabled={!isAdmin}
                          checked={checked}
                          onChange={() => toggleSourceId(src.id)}
                          className="size-3.5 accent-slate-900"
                        />
                        <span className="truncate font-medium text-slate-800">{src.name}</span>
                        <span className="ml-auto shrink-0 text-[10px] text-slate-400">
                          {src.kind}
                        </span>
                      </label>
                    );
                  })}
                </div>
              </div>

              {/* Global Filters */}
              <div className="rounded-xl border border-slate-200 p-3.5">
                <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-slate-800 uppercase">
                  Global Filters
                </h3>
                <div className="grid gap-2 text-xs text-slate-700">
                  <CheckboxRow
                    label="Hide posts with no images"
                    checked={hideNoImage}
                    disabled={!isAdmin}
                    onChange={setHideNoImage}
                  />
                  <CheckboxRow
                    label="Hide posts with no description"
                    checked={hideNoDesc}
                    disabled={!isAdmin}
                    onChange={setHideNoDesc}
                  />
                  <CheckboxRow
                    label="Hide duplicate titles"
                    checked={dedupTitles}
                    disabled={!isAdmin}
                    onChange={setDedupTitles}
                  />
                  <CheckboxRow
                    label="Hide duplicate descriptions"
                    checked={dedupDescs}
                    disabled={!isAdmin}
                    onChange={setDedupDescs}
                  />
                  <CheckboxRow
                    label="Clean title (strip site suffix)"
                    checked={cleanTitle}
                    disabled={!isAdmin}
                    onChange={setCleanTitle}
                  />
                </div>
              </div>

              {/* Whitelist */}
              <KeywordFilterCard
                title="Whitelist"
                tone="emerald"
                hint="Keep only posts matching at least one keyword."
                keywords={whitelist}
                fields={wlFields}
                disabled={!isAdmin}
                onChangeKeywords={setWhitelist}
                onToggleField={(f) => toggleField(f, wlFields, setWlFields)}
              />

              {/* Blacklist */}
              <KeywordFilterCard
                title="Blacklist"
                tone="rose"
                hint="Exclude any post matching these keywords."
                keywords={blacklist}
                fields={blFields}
                disabled={!isAdmin}
                onChangeKeywords={setBlacklist}
                onToggleField={(f) => toggleField(f, blFields, setBlFields)}
              />

              {/* Age & Limit */}
              <div className="rounded-xl border border-slate-200 p-3.5">
                <h3 className="mb-2.5 text-xs font-semibold tracking-wide text-slate-800 uppercase">
                  Auto-Hide Older Posts & Limit
                </h3>
                <div className="flex flex-wrap items-center gap-1.5">
                  {AGE_PRESETS.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      disabled={!isAdmin}
                      onClick={() => setMaxAgeHours(preset.hours)}
                      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
                        maxAgeHours === preset.hours
                          ? "border-slate-900 bg-slate-900 text-white"
                          : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                      }`}
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-3">
                  <div className="grid gap-1">
                    <Label htmlFor="bundle-age" className="text-xs text-slate-600">
                      Older than (hours)
                    </Label>
                    <Input
                      id="bundle-age"
                      type="number"
                      min={0}
                      max={8760}
                      disabled={!isAdmin}
                      value={maxAgeHours}
                      onChange={(e) => setMaxAgeHours(Number(e.target.value))}
                      className="h-8 text-xs"
                    />
                  </div>
                  <div className="grid gap-1">
                    <Label htmlFor="bundle-max-items" className="text-xs text-slate-600">
                      Max items
                    </Label>
                    <Input
                      id="bundle-max-items"
                      type="number"
                      min={1}
                      max={200}
                      disabled={!isAdmin}
                      value={maxItems}
                      onChange={(e) => setMaxItems(Number(e.target.value))}
                      className="h-8 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>

            {isAdmin && (
              <div className="flex items-center justify-between border-t border-slate-200 bg-slate-50 px-5 py-3">
                <span className="text-xs text-slate-500">
                  {isDirty ? "Unsaved changes" : "All changes saved"}
                </span>
                <Button
                  type="button"
                  size="sm"
                  disabled={updateBundle.isPending || !isDirty}
                  onClick={handleSave}
                >
                  <Save className="mr-1.5 size-3.5" />
                  {updateBundle.isPending ? "Saving…" : "Save Changes"}
                </Button>
              </div>
            )}
          </section>

          {/* Right Column: Live Filtered Post Preview */}
          <section
            aria-label="Live filtered post preview"
            className="flex min-h-0 flex-col bg-slate-50"
          >
            <div className="flex items-center justify-between border-b border-slate-200 bg-white/80 px-6 py-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900">Live Filtered Post Preview</h3>
                <p className="text-xs text-slate-500">
                  {previewQuery.isLoading
                    ? "Loading posts…"
                    : `${previewItems.length} matching post${previewItems.length === 1 ? "" : "s"} in XML output`}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={previewQuery.isFetching}
                onClick={() => void previewQuery.refetch()}
              >
                <RefreshCw
                  className={`mr-1 size-3 ${previewQuery.isFetching ? "animate-spin" : ""}`}
                />
                Reload Preview
              </Button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-6">
              <FeedArticleList
                items={previewItems}
                isLoading={previewQuery.isLoading}
                isError={previewQuery.isError}
                error={previewQuery.error}
                compact
              />
            </div>
          </section>
        </div>
      )}

      <BundleComparisonReportDialog
        open={reportOpen}
        onOpenChange={setReportOpen}
        bundle={{ slug: bundle.slug, name: bundle.name }}
      />

      {/* Delete Bundle Confirmation */}
      <AlertDialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete bundle?</AlertDialogTitle>
            <AlertDialogDescription>
              This deletes <strong>{bundle.name}</strong> and stops serving{" "}
              <code>{bundle.slug}.xml</code>. Individual sources will remain intact.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                deleteBundle.mutate(bundle.slug, {
                  onSuccess: () => {
                    toast.success(`Deleted bundle "${bundle.name}".`);
                    onDeleted();
                  },
                  onError: (err) => toast.error(rssErrorMessage(err)),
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

function FeedArticleList({
  items,
  isLoading,
  isError,
  error,
  compact,
}: {
  items: StudioPreviewItem[];
  isLoading: boolean;
  isError: boolean;
  error: unknown;
  compact: boolean;
}) {
  if (isLoading) {
    return <p className="py-12 text-center text-sm text-slate-400">Loading live bundle output…</p>;
  }
  if (isError) {
    return (
      <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">
        {rssErrorMessage(error)}
      </p>
    );
  }
  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-200 bg-white p-10 text-center text-sm text-slate-400">
        No posts match the current whitelist/blacklist and age filters.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const hasLink = isSafeHref(item.link);
        const relTime = compact ? shortCompactAge(item.pub_date) : shortTimeAgo(item.pub_date);

        return (
          <article
            key={item.link || idx}
            className="flex gap-3.5 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
          >
            {item.image_url && isSafeHref(item.image_url) && (
              <img
                src={item.image_url}
                alt=""
                loading="lazy"
                className={`${
                  compact ? "size-20" : "size-24"
                } shrink-0 rounded-xl border border-slate-100 object-cover`}
              />
            )}
            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-3">
                <h4
                  className={`${
                    compact ? "line-clamp-2 text-sm" : "text-sm"
                  } font-semibold text-slate-900`}
                >
                  {hasLink ? (
                    <a
                      href={item.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="hover:underline"
                    >
                      {item.title}
                    </a>
                  ) : (
                    item.title
                  )}
                </h4>
                {item.pub_date && relTime && (
                  <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-500">
                    {relTime}
                  </span>
                )}
              </div>
              {item.description && (
                <p
                  className={`mt-1.5 text-xs leading-relaxed text-slate-600 ${
                    compact ? "line-clamp-3" : "whitespace-pre-line"
                  }`}
                >
                  {item.description}
                </p>
              )}
              <div className="mt-2.5 flex flex-wrap items-center gap-2 text-[11px]">
                {(item.source_name || item.author) && (
                  <span className="rounded-full border border-slate-200 bg-slate-50 px-2 py-0.5 font-medium text-slate-600">
                    {item.source_name || item.author}
                  </span>
                )}
                {hasLink && (
                  <a
                    href={item.link}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="ml-auto inline-flex items-center gap-1 font-medium text-slate-700 hover:text-slate-950"
                  >
                    Open post <ExternalLink className="size-3" />
                  </a>
                )}
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

function CheckboxRow({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <label
      className={`flex items-center gap-2 ${
        disabled ? "cursor-default text-slate-500" : "cursor-pointer"
      }`}
    >
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e) => onChange(e.target.checked)}
        className="size-3.5 accent-slate-900"
      />
      <span>{label}</span>
    </label>
  );
}

function KeywordFilterCard({
  title,
  tone,
  hint,
  keywords,
  fields,
  disabled,
  onChangeKeywords,
  onToggleField,
}: {
  title: string;
  tone: "emerald" | "rose";
  hint: string;
  keywords: string[];
  fields: StudioFilterField[];
  disabled: boolean;
  onChangeKeywords: (next: string[]) => void;
  onToggleField: (field: StudioFilterField) => void;
}) {
  const [draft, setDraft] = useState("");

  const addTokens = (raw: string) => {
    const parts = raw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    if (parts.length === 0) return;
    const existingLower = new Set(keywords.map((k) => k.toLowerCase()));
    const next = [...keywords];
    for (const part of parts) {
      if (!existingLower.has(part.toLowerCase())) {
        existingLower.add(part.toLowerCase());
        next.push(part);
      }
    }
    onChangeKeywords(next);
    setDraft("");
  };

  const badgeTone =
    tone === "emerald"
      ? "border-emerald-200 bg-emerald-50 text-emerald-700"
      : "border-rose-200 bg-rose-50 text-rose-700";

  return (
    <div className="rounded-xl border border-slate-200 p-3.5">
      <div className="flex items-center justify-between">
        <h3 className="text-xs font-semibold tracking-wide text-slate-800 uppercase">
          {title}{" "}
          <span className={`ml-1 rounded-full border px-2 py-0.5 text-[11px] ${badgeTone}`}>
            {keywords.length}
          </span>
        </h3>
      </div>
      <p className="mt-1 text-[11px] text-slate-400">{hint}</p>

      {!disabled && (
        <div className="mt-2 flex gap-1.5">
          <Input
            value={draft}
            onChange={(e) => {
              const val = e.target.value;
              if (val.includes(",")) {
                addTokens(val);
              } else {
                setDraft(val);
              }
            }}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                addTokens(draft);
              }
            }}
            placeholder={`Add ${title.toLowerCase()} keyword (Enter or comma)…`}
            className="h-8 text-xs"
          />
          <Button
            type="button"
            variant="outline"
            size="xs"
            onClick={() => addTokens(draft)}
            disabled={!draft.trim()}
          >
            Add
          </Button>
        </div>
      )}

      {keywords.length > 0 && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {keywords.map((kw) => (
            <span
              key={kw}
              className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-medium ${badgeTone}`}
            >
              {kw}
              {!disabled && (
                <button
                  type="button"
                  aria-label={`Remove ${kw}`}
                  onClick={() => onChangeKeywords(keywords.filter((item) => item !== kw))}
                  className="rounded-full p-0.5 hover:bg-black/10"
                >
                  <X className="size-3" />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-2.5 text-[11px] text-slate-600">
        <span className="font-medium text-slate-500">Apply To:</span>
        {APPLY_TO_OPTIONS.map((opt) => (
          <label
            key={opt.value}
            className={`flex items-center gap-1.5 ${
              disabled ? "cursor-default" : "cursor-pointer"
            }`}
          >
            <input
              type="checkbox"
              disabled={disabled}
              checked={fields.includes(opt.value)}
              onChange={() => onToggleField(opt.value)}
              className="size-3.5 accent-slate-900"
            />
            <span>{opt.label}</span>
          </label>
        ))}
      </div>
    </div>
  );
}
