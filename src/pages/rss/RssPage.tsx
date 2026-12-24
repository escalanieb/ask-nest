import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import {
  ArrowRight,
  CheckCircle2,
  ChevronDown,
  Clock3,
  Plus,
  Radio,
  RefreshCw,
  ShieldCheck,
  Zap,
} from "lucide-react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Toaster, toast } from "sonner";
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
import { AnalysisFocusFields } from "@/components/insight/AnalysisFocusFields";
import {
  DEFAULT_ANALYSIS_CONTEXT,
  DEFAULT_ANALYSIS_SUBJECT,
} from "@/components/insight/analysisFocusTemplates";
import RssFeedFormDialog from "../../components/rss/RssFeedFormDialog";
import RssFeedBuilder from "../../components/rss/builder/RssFeedBuilder";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMediaQuery } from "../../hooks/useMediaQuery";
import { useAuthStore } from "../../stores/useAuthStore";
import {
  useRssEngineStatus,
  useRssFeedMutations,
  useRssFeeds,
  useRssItems,
} from "../../hooks/useRssFeeds";
import { useRssStudioState } from "../../hooks/useRssStudio";
import { isSafeHref } from "../../lib/appRegistry";
import {
  filterItems,
  hourlyActivity,
  mergeFeedItems,
  outletOf,
  rssErrorMessage,
  timeAgo,
  topOutlets,
  type ReaderItem,
} from "../../lib/rssReader";
import type { RssFeed, RssFetchResult } from "../../services/api/rssFeedApi";
import type { StudioBundle, StudioSource } from "../../services/api/rssStudioApi";
import { ensureInsightToken, getInsightToken } from "../../services/insightApi";
import {
  rssAutomationApi,
  type CreateRssAutomationInput,
  type RssAutomation,
  type RssAutomationInput,
  type RssAutomationMode,
} from "../../services/rssAutomationApi";

const PAGE_SIZE = 30;

interface AutomationFeedCandidate {
  key: string;
  name: string;
  url: string;
}

function TrackingRemaining({ endsAt }: { endsAt?: string | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);
  if (!endsAt) return <>No active tracking</>;
  const minutes = Math.max(0, Math.ceil((new Date(endsAt).getTime() - now) / 60_000));
  if (minutes === 0) return <>Completing now</>;
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  const remainder = minutes % 60;
  return (
    <>
      {days > 0 ? `${days}d ` : ""}
      {hours > 0 ? `${hours}h ` : ""}
      {remainder}m remaining
    </>
  );
}

export default function RssPage() {
  const isAdmin = useAuthStore((s) => s.user?.role === "admin");
  const feedsQuery = useRssFeeds();
  const feeds = useMemo(() => feedsQuery.data ?? [], [feedsQuery.data]);
  const { update, remove, syncBundles, refreshFeed } = useRssFeedMutations();

  // The selected feed lives in the URL (?feed=12) so a view can be shared or reloaded.
  const [params, setParams] = useSearchParams();
  const rawView = params.get("view");
  const view = rawView === "analysis" ? "analysis" : rawView === "builder" ? "builder" : "articles";
  const engineStatusQuery = useRssEngineStatus(view === "articles");
  const engineStatus = engineStatusQuery.data;
  const queryClient = useQueryClient();
  const insightSessionQuery = useQuery({
    queryKey: ["insight-session"],
    queryFn: ensureInsightToken,
    enabled: view === "analysis",
    retry: false,
  });
  const insightSignedIn = Boolean(getInsightToken() || insightSessionQuery.data);
  const studioStateQuery = useRssStudioState(view === "analysis");
  const automationQuery = useQuery({
    queryKey: ["rss-automations"],
    queryFn: rssAutomationApi.list,
    enabled: view === "analysis" && insightSignedIn,
  });
  const automations = automationQuery.data?.data ?? [];
  const requestedAutomation = Number(params.get("automation"));
  const automation =
    automations.find((item) => item.id === requestedAutomation) ?? automations[0] ?? null;
  const saveAutomation = useMutation({
    mutationFn: (input: RssAutomationInput) => {
      if (!automation) throw new Error("Automation configuration is not available.");
      return rssAutomationApi.update(automation.id, input);
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["rss-automations"] }),
  });
  const createAutomation = useMutation({
    mutationFn: (input: CreateRssAutomationInput) => rssAutomationApi.create(input),
    onSuccess: async ({ data }) => {
      await queryClient.invalidateQueries({ queryKey: ["rss-automations"] });
      setParams({ view: "analysis", automation: String(data.id) }, { replace: true });
    },
  });
  const removeAutomation = useMutation({
    mutationFn: (id: number) => rssAutomationApi.remove(id),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["rss-automations"] });
      setParams({ view: "analysis" }, { replace: true });
    },
  });
  const requested = Number(params.get("feed"));
  const selected = feeds.find((feed) => feed.id === requested) ?? null;
  const select = (feed: RssFeed | null) => {
    setParams(feed ? { feed: String(feed.id) } : {}, { replace: true });
    setVisible(PAGE_SIZE);
    setFeedPickerOpen(false);
    setReaderOpen(false);
  };

  const [query, setQuery] = useState("");
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<RssFeed | undefined>();
  const [feedPickerOpen, setFeedPickerOpen] = useState(false);
  const [readerOpen, setReaderOpen] = useState(false);
  const desktop = useMediaQuery("(min-width: 80rem)");
  const feedsTrigger = useRef<HTMLButtonElement>(null);
  const articleTrigger = useRef<HTMLButtonElement | null>(null);
  const readerBack = useRef<HTMLButtonElement>(null);
  const [deleting, setDeleting] = useState<RssFeed | null>(null);
  const [actionError, setActionError] = useState("");

  const activeFeeds = feeds.filter((feed) => feed.active);
  const fetchIds = selected ? (selected.active ? [selected.id] : []) : activeFeeds.map((f) => f.id);
  const itemQueries = useRssItems(fetchIds);

  const loaded = itemQueries.flatMap((q) => (q.data ? [q.data as RssFetchResult] : []));
  const items = filterItems(mergeFeedItems(loaded), query);
  // The NEWS panel shows the clicked article, or the newest one until something is clicked.
  const [openLink, setOpenLink] = useState<string | null>(null);
  const current = items.find((item) => item.link === openLink) ?? items[0] ?? null;
  const loading = itemQueries.some((q) => q.isLoading);
  const fetching = itemQueries.some((q) => q.isFetching);
  const failed = fetchIds.filter((_, i) => itemQueries[i]?.isError);
  const failedNames = failed.map((id) => feeds.find((f) => f.id === id)?.name ?? `Feed ${id}`);
  const newest = Math.max(0, ...itemQueries.map((q) => q.dataUpdatedAt));

  const openForm = (feed?: RssFeed) => {
    setEditing(feed);
    setFormOpen(true);
    setFeedPickerOpen(false);
  };

  const togglePaused = (feed: RssFeed) => {
    setActionError("");
    update.mutate(
      { id: feed.id, active: !feed.active },
      { onError: (e) => setActionError(rssErrorMessage(e)) },
    );
  };

  const handleSyncBundles = () => {
    setActionError("");
    syncBundles.mutate(undefined, {
      onSuccess: (res) => {
        toast.success(
          res.created > 0
            ? `Synced ${res.created} new bundle${res.created === 1 ? "" : "s"} (${res.total} total).`
            : `All ${res.total} self-hosted bundles already synced.`,
        );
      },
      onError: (e) => {
        const msg = rssErrorMessage(e);
        setActionError(msg);
        toast.error(msg);
      },
    });
  };

  const forceScrape = (feed: RssFeed) => {
    setActionError("");
    refreshFeed.mutate(feed.id, {
      onSuccess: (res) => {
        toast.success(
          `Scrape started for ${feed.name} (${res.target_count} source${res.target_count === 1 ? "" : "s"}).`,
        );
      },
      onError: (e) => {
        const msg = rssErrorMessage(e);
        setActionError(msg);
        toast.error(msg);
      },
    });
  };

  const feedSelector = (
    <>
      <FeedButton
        label="All feeds"
        detail={`${activeFeeds.length} active`}
        selected={!selected}
        onClick={() => select(null)}
      />
      <div className="my-2 h-px bg-slate-100" aria-hidden="true" />

      {feedsQuery.isLoading && <p className="px-3 py-2 text-sm text-slate-400">Loading…</p>}
      {feedsQuery.isError && (
        <p role="alert" className="px-3 py-2 text-sm text-red-700">
          {rssErrorMessage(feedsQuery.error)}
        </p>
      )}

      {/* grid-cols-1 is minmax(0, 1fr): long names can't stretch the list past the sidebar. */}
      <ul className="grid min-w-0 grid-cols-1 gap-0.5">
        {feeds.map((feed) => (
          <li key={feed.id} className="relative min-w-0">
            <FeedButton
              label={feed.name}
              detail={[
                feed.active ? feed.category : "Paused",
                // Admins see why some feeds have no ⋯ menu: another team owns them.
                isAdmin && !feed.can_manage ? "Shared · view only" : null,
              ]
                .filter(Boolean)
                .join(" · ")}
              muted={!feed.active}
              selected={selected?.id === feed.id}
              onClick={() => select(feed)}
              padRight={feed.can_manage}
            />
            {feed.can_manage && (
              <DropdownMenu>
                <DropdownMenuTrigger
                  aria-label={`Manage ${feed.name}`}
                  className="absolute right-1 top-1 flex size-[44px] items-center justify-center rounded-full text-lg text-slate-500 hover:bg-slate-200 hover:text-slate-900 xl:right-1.5 xl:top-2 xl:size-7"
                >
                  <span aria-hidden="true">⋯</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-40">
                  <DropdownMenuItem onClick={() => openForm(feed)}>Edit</DropdownMenuItem>
                  {feed.url.includes("/report/rss/") && (
                    <DropdownMenuItem onClick={() => forceScrape(feed)}>
                      Force scrape
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuItem onClick={() => togglePaused(feed)}>
                    {feed.active ? "Pause" : "Resume"}
                  </DropdownMenuItem>
                  <DropdownMenuItem
                    variant="destructive"
                    onClick={() => {
                      setActionError("");
                      setFeedPickerOpen(false);
                      setDeleting(feed);
                    }}
                  >
                    Delete
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            )}
          </li>
        ))}
      </ul>

      {actionError && (
        <p role="alert" className="mt-3 px-3 text-sm text-red-700">
          {actionError}
        </p>
      )}
    </>
  );
  const showReader = readerOpen && current !== null;

  return (
    <main className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-slate-50">
      <Toaster position="top-right" richColors />
      <header className="shrink-0 border-b border-slate-200 bg-white px-3 pt-2 sm:px-6 sm:pt-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <h1 className="text-xl font-semibold tracking-tight text-slate-900">RSS Feeds</h1>
              {view === "articles" && engineStatus && (
                <span
                  title={`Poller: ${engineStatus.poller_status} · Session: ${engineStatus.session_status}`}
                  className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-600"
                >
                  <span
                    className={`size-1.5 rounded-full ${
                      engineStatus.session_status === "ok" ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                    aria-hidden="true"
                  />
                  Self-Hosted RSS · {engineStatus.source_count} sources ·{" "}
                  {engineStatus.bundle_count} bundles
                </span>
              )}
            </div>
            <p className="hidden text-sm text-slate-500 sm:block">
              Read incoming articles and monitor automatic INSIGHT analysis.
            </p>
          </div>
          {isAdmin && view === "articles" && (
            <div className="flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                disabled={syncBundles.isPending}
                onClick={handleSyncBundles}
              >
                <RefreshCw
                  className={`mr-1.5 size-3.5 ${syncBundles.isPending ? "animate-spin" : ""}`}
                />
                {syncBundles.isPending ? "Syncing…" : "Sync Bundles"}
              </Button>
              <Button onClick={() => openForm()}>+ Add feed</Button>
            </div>
          )}
        </div>
        <nav aria-label="RSS views" className="mt-1 flex flex-wrap gap-x-3 sm:mt-4 sm:gap-x-6">
          <RssViewTab active={view === "articles"} onClick={() => setParams({}, { replace: true })}>
            Articles
          </RssViewTab>
          <RssViewTab
            active={view === "analysis"}
            onClick={() => setParams({ view: "analysis" }, { replace: true })}
          >
            Automatic Analysis
          </RssViewTab>
          <RssViewTab
            active={view === "builder"}
            onClick={() => setParams({ view: "builder" }, { replace: true })}
          >
            Feed Builder
          </RssViewTab>
        </nav>
      </header>

      {view === "builder" ? (
        <RssFeedBuilder isAdmin={isAdmin} />
      ) : view === "analysis" ? (
        <AutomaticAnalysisPanel
          key={automation ? `${automation.id}:${automation.updated_at}` : "automation-loading"}
          feeds={feeds}
          studioSources={studioStateQuery.data?.sources ?? []}
          studioBundles={studioStateQuery.data?.bundles ?? []}
          automations={automations}
          automation={automation}
          signedIn={insightSignedIn}
          accessError={
            insightSessionQuery.error instanceof Error ? insightSessionQuery.error.message : ""
          }
          saving={
            saveAutomation.isPending || createAutomation.isPending || removeAutomation.isPending
          }
          saveError={
            [saveAutomation.error, createAutomation.error, removeAutomation.error].find(
              (error) => error instanceof Error,
            )?.message ?? ""
          }
          onSelect={(id) =>
            setParams({ view: "analysis", automation: String(id) }, { replace: true })
          }
          onCreate={(candidate) =>
            createAutomation.mutate({
              name: `${candidate.name} analysis`,
              feed_url: candidate.url,
              source: candidate.name,
            })
          }
          onRemove={(id) => removeAutomation.mutate(id)}
          onSave={(input) => saveAutomation.mutate(input)}
        />
      ) : (
        <div className="flex min-h-0 flex-1">
          {desktop ? (
            <aside
              aria-label="Feeds"
              className="w-72 shrink-0 overflow-x-hidden overflow-y-auto border-r border-slate-200 bg-white p-3"
            >
              {feedSelector}
            </aside>
          ) : (
            <Dialog open={feedPickerOpen} onOpenChange={setFeedPickerOpen}>
              <DialogContent finalFocus={feedsTrigger} className="flex flex-col gap-3">
                <DialogTitle className="min-h-8 pr-12 pt-2">Choose a feed</DialogTitle>
                <div className="min-h-0 min-w-0 overflow-y-auto">{feedSelector}</div>
              </DialogContent>
            </Dialog>
          )}

          {/* Articles */}
          <section
            aria-label="Articles"
            className="flex min-h-0 min-w-0 flex-1 flex-col overflow-y-auto xl:overflow-hidden"
          >
            <div
              className={`${showReader ? "hidden xl:flex" : "flex"} shrink-0 flex-wrap items-center gap-2 border-b border-slate-200 bg-white/70 px-3 py-2 xl:gap-3 xl:px-6 xl:py-3`}
            >
              <Button
                ref={feedsTrigger}
                variant="outline"
                aria-haspopup="dialog"
                aria-expanded={feedPickerOpen}
                onClick={() => setFeedPickerOpen(true)}
                className="min-h-[44px] min-w-0 max-w-full xl:hidden"
              >
                <span className="truncate">{selected?.name ?? "All feeds"}</span>
                <ChevronDown aria-hidden="true" />
              </Button>
              <Input
                type="search"
                value={query}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setVisible(PAGE_SIZE);
                }}
                placeholder="Search articles"
                aria-label="Search articles"
                className="order-first min-w-0 basis-full xl:order-none xl:max-w-sm xl:basis-auto xl:flex-1"
              />
              <span className="text-sm text-slate-500">
                {loading ? "Loading…" : `${items.length} article${items.length === 1 ? "" : "s"}`}
              </span>
              <span className="ml-auto hidden text-xs text-slate-400 sm:inline">
                {newest > 0 && `Updated ${timeAgo(new Date(newest).toISOString())}`}
              </span>
              <Button
                variant="outline"
                size="sm"
                disabled={fetchIds.length === 0 || fetching}
                onClick={() => itemQueries.forEach((q) => void q.refetch())}
              >
                {fetching ? "Refreshing…" : "↻ Refresh"}
              </Button>
            </div>

            <div className="flex min-h-0 min-w-0 flex-1">
              {/* Middle: the open article on top, numbers below */}
              <div
                className={`${showReader ? "flex" : "hidden xl:flex"} min-w-0 flex-1 flex-col gap-3 overflow-y-auto p-3 xl:gap-4 xl:overflow-hidden xl:p-5`}
              >
                <button
                  ref={readerBack}
                  type="button"
                  onClick={() => {
                    setReaderOpen(false);
                    requestAnimationFrame(() =>
                      articleTrigger.current?.focus({ preventScroll: true }),
                    );
                  }}
                  className="min-h-[44px] shrink-0 self-start rounded-lg px-2 text-sm font-semibold text-team xl:hidden"
                >
                  Back to articles
                </button>
                <ReaderPanel item={current} showFeed={!selected} />
                {desktop ? (
                  <NumbersPanel items={items} loading={loading} asOf={newest} />
                ) : (
                  <details className="shrink-0 rounded-xl border border-slate-200 bg-white">
                    <summary className="min-h-[44px] cursor-pointer px-3 py-3 text-sm font-semibold text-slate-700">
                      Article statistics
                    </summary>
                    <NumbersPanel items={items} loading={loading} asOf={newest} />
                  </details>
                )}
              </div>

              {/* Right: article list */}
              <div
                aria-label="Article list"
                role="region"
                className={`${showReader ? "hidden xl:grid" : "grid"} min-h-0 min-w-0 flex-1 grid-cols-1 content-start gap-3 overflow-x-hidden overflow-y-auto p-3 xl:w-104 xl:flex-none xl:border-l xl:border-slate-200 xl:p-4`}
              >
                {failedNames.length > 0 && (
                  <p
                    role="alert"
                    className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm text-amber-800"
                  >
                    Couldn't load {failedNames.join(", ")}. Try refreshing later.
                  </p>
                )}

                <EmptyState
                  hasFeeds={feeds.length > 0}
                  feedsLoading={feedsQuery.isLoading}
                  selected={selected}
                  activeCount={activeFeeds.length}
                  loading={loading}
                  itemCount={items.length}
                  searching={query.trim() !== ""}
                  isAdmin={isAdmin}
                  onAdd={() => openForm()}
                />

                {items.slice(0, visible).map((item) => (
                  <ArticleCard
                    key={item.link}
                    item={item}
                    showSource={!selected}
                    open={item.link === current?.link}
                    onOpen={(trigger) => {
                      articleTrigger.current = trigger;
                      setOpenLink(item.link);
                      setReaderOpen(true);
                      if (!desktop) requestAnimationFrame(() => readerBack.current?.focus());
                    }}
                  />
                ))}

                {items.length > visible && (
                  <Button
                    variant="outline"
                    className="mx-auto mt-2"
                    onClick={() => setVisible((v) => v + PAGE_SIZE)}
                  >
                    Show more
                  </Button>
                )}
              </div>
            </div>
          </section>
        </div>
      )}

      <RssFeedFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        feed={editing}
        onSaved={(saved) => !editing && select(saved)}
      />

      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete {deleting?.name}?</AlertDialogTitle>
            <AlertDialogDescription>
              The feed will be removed for your whole team, here and on the Map. You can pause it
              instead if you may need it later.
            </AlertDialogDescription>
          </AlertDialogHeader>
          {actionError && deleting && (
            <p role="alert" className="text-sm text-red-700">
              {actionError}
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={remove.isPending}
              onClick={(event) => {
                // Keep the dialog open until the request settles.
                event.preventDefault();
                if (!deleting) return;
                const target = deleting;
                remove.mutateAsync(target.id).then(
                  () => {
                    if (selected?.id === target.id) select(null);
                    setDeleting(null);
                  },
                  (e: unknown) => setActionError(rssErrorMessage(e)),
                );
              }}
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </main>
  );
}

function RssViewTab({ active, onClick, children }: {
  active: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-current={active ? "page" : undefined}
      onClick={onClick}
      className={`min-h-[44px] border-b-2 text-sm font-medium transition xl:min-h-0 xl:pb-3 ${
        active
          ? "border-team text-slate-950"
          : "border-transparent text-slate-500 hover:border-slate-300 hover:text-slate-800"
      }`}
    >
      {children}
    </button>
  );
}

function AutomaticAnalysisPanel({
  feeds,
  studioSources,
  studioBundles,
  automations,
  automation,
  signedIn,
  accessError,
  saving,
  saveError,
  onSelect,
  onCreate,
  onRemove,
  onSave,
}: {
  feeds: RssFeed[];
  studioSources: StudioSource[];
  studioBundles: StudioBundle[];
  automations: RssAutomation[];
  automation: RssAutomation | null;
  signedIn: boolean;
  accessError: string;
  saving: boolean;
  saveError: string;
  onSelect: (id: number) => void;
  onCreate: (candidate: AutomationFeedCandidate) => void;
  onRemove: (id: number) => void;
  onSave: (input: RssAutomationInput) => void;
}) {
  const automatedUrls = new Set(automations.map((item) => item.feed_url));
  const candidateUrls = new Set<string>();
  const candidateGroups = [
    {
      label: "RSS Feeds",
      candidates: feeds.map((feed): AutomationFeedCandidate => ({
        key: `feed:${feed.id}`,
        name: feed.name,
        url: feed.url,
      })),
    },
    {
      label: "Feed Builder bundles",
      candidates: studioBundles
        .filter((bundle) => bundle.enabled && bundle.xml_url)
        .map((bundle): AutomationFeedCandidate => ({
          key: `bundle:${bundle.slug}`,
          name: bundle.name,
          url: bundle.xml_url,
        })),
    },
    {
      label: "Feed Builder feeds",
      candidates: studioSources
        .filter((source) => source.enabled && source.xml_url)
        .map((source): AutomationFeedCandidate => ({
          key: `source:${source.id}`,
          name: source.name,
          url: source.xml_url,
        })),
    },
  ].map((group) => ({
    ...group,
    candidates: group.candidates.filter((candidate) => {
      if (automatedUrls.has(candidate.url) || candidateUrls.has(candidate.url)) return false;
      candidateUrls.add(candidate.url);
      return true;
    }),
  }));
  const availableFeeds = candidateGroups.flatMap((group) => group.candidates);
  const [addFeedId, setAddFeedId] = useState("");
  const [showAddFeed, setShowAddFeed] = useState(automations.length === 0);
  const [enabled, setEnabled] = useState(automation?.enabled ?? false);
  const [mode, setMode] = useState<RssAutomationMode>(
    automation?.mode ?? "quick_then_comprehensive",
  );
  const [trackDaysInput, setTrackDaysInput] = useState(String(automation?.track_days ?? 3));
  const [intervalMinutes, setIntervalMinutes] = useState(automation?.interval_minutes ?? 180);
  const [analysisSubject, setAnalysisSubject] = useState(
    automation?.analysis_subject ?? DEFAULT_ANALYSIS_SUBJECT,
  );
  const [analysisContext, setAnalysisContext] = useState(
    automation?.analysis_context ?? DEFAULT_ANALYSIS_CONTEXT,
  );

  const parsedTrackDays = Number(trackDaysInput);
  const trackDaysValid = Number.isInteger(parsedTrackDays)
    && parsedTrackDays >= 1
    && parsedTrackDays <= 14;
  const trackDays = trackDaysValid ? parsedTrackDays : (automation?.track_days ?? 3);

  const hasComprehensive = mode !== "quick";
  const modeLabel = mode === "quick"
    ? "Quick only"
    : mode === "comprehensive"
      ? "Comprehensive only"
      : "Quick → Comprehensive";
  const settingsInput = (nextEnabled = enabled): RssAutomationInput => ({
    enabled: nextEnabled,
    mode,
    analysis_subject: analysisSubject.trim(),
    analysis_context: analysisContext.trim() || null,
    track_days: hasComprehensive ? trackDays : null,
    interval_minutes: hasComprehensive ? intervalMinutes : null,
  });
  const save = () => onSave(settingsInput());

  const manager = (
    <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="font-semibold text-slate-950">Automated RSS feeds</h2>
          <p className="mt-1 text-sm text-slate-500">Choose a feed to manage its analysis settings.</p>
        </div>
        {availableFeeds.length > 0 && signedIn && (
          <Button variant={showAddFeed ? "outline" : "default"} onClick={() => setShowAddFeed((current) => !current)}>
            <Plus className="size-4" />
            {showAddFeed ? "Cancel" : "Add RSS feed"}
          </Button>
        )}
      </div>

      {automations.length > 0 && (
        <label className="mt-5 block text-sm font-medium text-slate-700">
          Feed automation
          <div className="relative mt-2">
            <select
              value={automation?.id ?? ""}
              onChange={(event) => onSelect(Number(event.target.value))}
              disabled={!signedIn || automations.length === 0}
              className="h-11 w-full appearance-none rounded-xl border border-slate-300 bg-white px-3 pr-11 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
            >
              {automations.length === 0 && <option value="">No automated feeds yet</option>}
              {automations.map((item) => (
                <option key={item.id} value={item.id}>{item.name}</option>
              ))}
            </select>
            <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
          </div>
        </label>
      )}

      {showAddFeed && signedIn && (
        <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4">
          <div className="flex flex-col gap-1">
            <h3 className="text-sm font-semibold text-slate-900">Add an RSS feed automation</h3>
            <p className="text-xs leading-5 text-slate-600">
              The automation is created paused, so you can review its analysis settings before activating it.
            </p>
          </div>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
            <label className="min-w-0 flex-1 text-sm font-medium text-slate-700">
              RSS feed
            <div className="relative mt-2">
              <select
                value={addFeedId}
                onChange={(event) => setAddFeedId(event.target.value)}
                disabled={!signedIn || availableFeeds.length === 0}
                className="h-11 w-full appearance-none rounded-xl border border-slate-300 bg-white px-3 pr-11 disabled:cursor-not-allowed disabled:bg-slate-50 disabled:text-slate-500"
              >
                <option value="">Select a feed</option>
                {candidateGroups.map((group) => group.candidates.length > 0 && (
                  <optgroup key={group.label} label={group.label}>
                    {group.candidates.map((candidate) => (
                      <option key={candidate.key} value={candidate.key}>{candidate.name}</option>
                    ))}
                  </optgroup>
                ))}
              </select>
              <ChevronDown className="pointer-events-none absolute right-4 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            </div>
            </label>
            <Button
              disabled={!addFeedId || saving}
              onClick={() => {
                const selectedFeed = availableFeeds.find((candidate) => candidate.key === addFeedId);
                if (selectedFeed) onCreate(selectedFeed);
              }}
              className="sm:mb-0"
            >
              {saving ? "Adding…" : "Add feed"}
            </Button>
          </div>
        </div>
      )}
      {!signedIn && (
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
          <span>{accessError || "Connecting to INSIGHT…"}</span>
          {accessError && (
            <a href="/insight" className="font-semibold underline underline-offset-2">
              Open INSIGHT sign-in
            </a>
          )}
        </div>
      )}
      {availableFeeds.length === 0 && signedIn && (
        <p className="mt-3 text-xs text-slate-500">
          Every RSS feed already has an automation. Add another feed in the Articles tab first.
        </p>
      )}
    </section>
  );

  if (!automation) {
    return (
      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
        <div className="mx-auto max-w-6xl space-y-6">
          {manager}
          <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center">
            <h2 className="font-semibold text-slate-900">No feed automation selected</h2>
            <p className="mt-2 text-sm text-slate-500">
              Choose an existing RSS feed above to create its analysis settings.
            </p>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
      <div className="mx-auto max-w-6xl space-y-6">
        {manager}
        <section className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm">
          <div className="flex flex-col gap-5 border-b border-slate-100 pb-6 lg:flex-row lg:items-center lg:justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Selected automation</p>
              <h2 className="mt-1 text-xl font-semibold text-slate-950">{automation.name}</h2>
              <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-500">
                New items from {automation.source} are sent to INSIGHT using the settings below.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                role="switch"
                aria-checked={enabled}
                disabled={!signedIn || saving}
                onClick={() => {
                  const nextEnabled = !enabled;
                  setEnabled(nextEnabled);
                  onSave(settingsInput(nextEnabled));
                }}
                className={`inline-flex h-11 items-center gap-3 rounded-xl border px-3.5 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${
                  enabled
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-slate-200 bg-slate-50 text-slate-600"
                }`}
              >
                <span className={`relative h-6 w-11 rounded-full transition ${enabled ? "bg-emerald-500" : "bg-slate-300"}`}>
                  <span className={`absolute top-1 size-4 rounded-full bg-white shadow-sm transition ${enabled ? "left-6" : "left-1"}`} />
                </span>
                {saving ? "Saving…" : enabled ? "Active" : "Paused"}
              </button>
              <a
                href={`/insight?origin=rss&source=${encodeURIComponent(automation.source)}`}
                className="inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:border-team hover:text-team"
              >
                View in INSIGHT <ArrowRight className="size-4" />
              </a>
            </div>
          </div>

          {!signedIn ? (
            <div className="mt-5 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-800">
              Sign in to INSIGHT first to view and change automation settings.
            </div>
          ) : (
            <>
              <dl className="mt-6 grid gap-3 rounded-2xl bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
                <AutomationSummary label="Status" value={enabled ? "Active" : "Paused"} />
                <AutomationSummary label="Mode" value={modeLabel} />
                <AutomationSummary label="Schedule" value={hasComprehensive ? `${trackDays} days · ${intervalLabel(intervalMinutes)}` : "Run once"} />
                <AutomationSummary label="Source" value={automation.source} />
                <AutomationSummary label="Tracking now" value={`${automation.active_tracking_count ?? 0} ${(automation.active_tracking_count ?? 0) === 1 ? "story" : "stories"}`} />
                <AutomationSummary label="Next completion" value={<TrackingRemaining endsAt={automation.next_tracking_ends_at} />} />
              </dl>

              <div className="mt-7">
                <h3 className="font-semibold text-slate-900">Analysis mode</h3>
                <p className="mt-1 text-sm text-slate-500">Choose what happens when a new RSS item arrives.</p>
              </div>
              <div className="mt-6 grid gap-3 lg:grid-cols-3">
                <ModeOption
                  selected={mode === "quick"}
                  title="Quick only"
                  description="Analyze each item once and publish the initial result."
                  onClick={() => setMode("quick")}
                />
                <ModeOption
                  selected={mode === "comprehensive"}
                  title="Comprehensive only"
                  description="Skip Quick and begin repeated monitoring immediately."
                  onClick={() => setMode("comprehensive")}
                />
                <ModeOption
                  selected={mode === "quick_then_comprehensive"}
                  title="Quick → Comprehensive"
                  description="Publish Quick first, then begin repeated monitoring."
                  onClick={() => setMode("quick_then_comprehensive")}
                />
              </div>

              <div className="mt-6 border-t border-slate-100 pt-6">
                <AnalysisFocusFields
                  compact
                  subject={analysisSubject}
                  context={analysisContext}
                  onSubjectChange={setAnalysisSubject}
                  onContextChange={setAnalysisContext}
                />
              </div>

              {hasComprehensive && (
                <div className="mt-6 grid gap-5 border-t border-slate-100 pt-6 lg:grid-cols-[14rem_minmax(0,1fr)]">
                  <label className="text-sm font-medium text-slate-700">
                    Tracking duration
                    <div className="mt-2 flex items-center gap-2">
                      <input
                        type="number"
                        min={1}
                        max={14}
                        inputMode="numeric"
                        value={trackDaysInput}
                        onChange={(event) => setTrackDaysInput(event.target.value)}
                        onBlur={() => {
                          if (!trackDaysValid) setTrackDaysInput(String(trackDays));
                        }}
                        className="h-10 w-24 rounded-xl border border-slate-300 px-3"
                      />
                      <span className="text-slate-500">days</span>
                    </div>
                  </label>
                  <div>
                    <p className="text-sm font-medium text-slate-700">Analysis interval</p>
                    <div className="mt-2 flex flex-wrap gap-2">
                      {[30, 60, 180, 360, 720].map((minutes) => (
                        <button
                          key={minutes}
                          type="button"
                          onClick={() => setIntervalMinutes(minutes)}
                          className={`rounded-full border px-4 py-2 text-sm font-medium transition ${
                            intervalMinutes === minutes
                              ? "border-team bg-team text-white"
                              : "border-slate-200 text-slate-600 hover:border-team"
                          }`}
                        >
                          {intervalLabel(minutes)}
                        </button>
                      ))}
                    </div>
                  </div>
                </div>
              )}

              <div className="mt-6 flex flex-wrap items-center justify-end gap-3 border-t border-slate-100 pt-5">
                {saveError && <p className="mr-auto text-sm text-red-700">{saveError}</p>}
                <Button
                  variant="outline"
                  className="text-red-700 hover:border-red-200 hover:bg-red-50 hover:text-red-800"
                  disabled={saving}
                  onClick={() => {
                    if (window.confirm(`Remove automatic analysis for ${automation.name}?`)) {
                      onRemove(automation.id);
                    }
                  }}
                >
                  Delete automation
                </Button>
                <Button disabled={!automation || saving || !analysisSubject.trim() || (hasComprehensive && !trackDaysValid)} onClick={save}>
                  {saving ? "Saving…" : "Save settings"}
                </Button>
              </div>
            </>
          )}
        </section>

        <section>
          <div className="mb-3 flex flex-wrap items-end justify-between gap-3">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">Processing pipeline</h2>
              <p className="text-sm text-slate-500">One INSIGHT story is updated throughout the pipeline.</p>
            </div>
            <span className="hidden text-xs text-slate-400 sm:block">Automatic · no webhook submission needed</span>
          </div>
          <div className={`grid gap-4 ${mode === "quick_then_comprehensive" ? "lg:grid-cols-3" : "lg:grid-cols-2"}`}>
            <PipelineCard
              icon={<Radio className="size-5" />}
              step="1"
              title="RSS item received"
              description="The RSS trigger detects a new Facebook post and prevents manual submission."
            />
            {mode !== "comprehensive" && (
              <PipelineCard
                icon={<Zap className="size-5" />}
                step="2"
                title="Quick analysis"
                description="An initial sentiment result is generated and written to the INSIGHT story."
              />
            )}
            {mode !== "quick" && (
              <PipelineCard
                icon={<Clock3 className="size-5" />}
                step={mode === "comprehensive" ? "2" : "3"}
                title="Comprehensive monitoring"
                description={`The same story is re-analyzed ${intervalLabel(intervalMinutes).toLowerCase()} apart for ${trackDays} days.`}
              />
            )}
          </div>
        </section>

        <section className="grid gap-4 md:grid-cols-2">
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <ShieldCheck className="size-4 text-emerald-600" /> Result handling
            </div>
            <p className="mt-2 text-sm leading-6 text-slate-500">
              Results appear in the existing INSIGHT News Feed as {modeLabel} with the source name
              shown above. Repeated rounds update the same record instead of creating duplicate
              stories.
            </p>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <div className="flex items-center gap-2 text-sm font-semibold text-slate-900">
              <CheckCircle2 className="size-4 text-emerald-600" /> Feed endpoint
            </div>
            <p className="mt-2 break-all font-mono text-xs leading-6 text-slate-500">
              {automation.feed_url}
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}

function ModeOption({ selected, title, description, onClick }: {
  selected: boolean;
  title: string;
  description: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`rounded-2xl border p-4 text-left transition ${
        selected ? "border-team bg-team/5 ring-2 ring-team/10" : "border-slate-200 hover:border-team"
      }`}
    >
      <span className="font-semibold text-slate-900">{title}</span>
      <span className="mt-1 block text-sm leading-5 text-slate-500">{description}</span>
    </button>
  );
}

function intervalLabel(minutes: number) {
  if (minutes < 60) return `${minutes} minutes`;
  const hours = minutes / 60;
  return `${hours} hour${hours === 1 ? "" : "s"}`;
}

function AutomationSummary({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-slate-400">{label}</dt>
      <dd className="mt-1 truncate text-sm font-semibold text-slate-800">{value}</dd>
    </div>
  );
}

function PipelineCard({ icon, step, title, description }: {
  icon: React.ReactNode;
  step: string;
  title: string;
  description: string;
}) {
  return (
    <article className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between">
        <span className="flex size-10 items-center justify-center rounded-xl bg-slate-100 text-team-strong">
          {icon}
        </span>
        <span className="text-xs font-semibold text-slate-300">STEP {step}</span>
      </div>
      <h3 className="mt-4 font-semibold text-slate-900">{title}</h3>
      <p className="mt-1 text-sm leading-6 text-slate-500">{description}</p>
    </article>
  );
}

function FeedButton({
  label,
  detail,
  selected,
  muted,
  padRight,
  onClick,
}: {
  label: string;
  detail: string;
  selected: boolean;
  muted?: boolean;
  padRight?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={label}
      aria-current={selected ? "page" : undefined}
      className={[
        "block w-full min-w-0 rounded-lg px-3 py-2 text-left transition-colors",
        padRight ? "pr-10" : "",
        selected ? "bg-team-soft text-slate-900" : "text-slate-700 hover:bg-slate-100",
      ].join(" ")}
    >
      <span
        className={`line-clamp-2 wrap-break-word text-sm font-medium leading-snug ${muted ? "text-slate-400" : ""}`}
      >
        {selected && (
          <span className="mr-2 inline-block h-2 w-2 rounded-full bg-team" aria-hidden="true" />
        )}
        {label}
      </span>
      <span className="block truncate text-xs text-slate-400">{detail}</span>
    </button>
  );
}

function EmptyState(props: {
  hasFeeds: boolean;
  feedsLoading: boolean;
  selected: RssFeed | null;
  activeCount: number;
  loading: boolean;
  itemCount: number;
  searching: boolean;
  isAdmin: boolean;
  onAdd: () => void;
}) {
  let message: React.ReactNode;
  if (props.feedsLoading || props.loading || props.itemCount > 0) return null;
  if (!props.hasFeeds)
    message = props.isAdmin ? (
      <>
        No feeds yet.{" "}
        <button type="button" onClick={props.onAdd} className="font-medium text-team underline">
          Add your first feed
        </button>
        .
      </>
    ) : (
      "No feeds yet. Ask an admin to add one."
    );
  else if (props.selected && !props.selected.active)
    message = `${props.selected.name} is paused, so no new articles are fetched.`;
  else if (!props.selected && props.activeCount === 0) message = "All feeds are paused.";
  else if (props.searching) message = "No articles match your search.";
  else message = "No articles found.";

  return <p className="py-16 text-center text-sm text-slate-500">{message}</p>;
}

// Feed content is external: only ever render http(s) links and images.
const safeImage = (item: ReaderItem) => (item.image && isSafeHref(item.image) ? item.image : null);

function ArticleCard({
  item,
  showSource,
  open,
  onOpen,
}: {
  item: ReaderItem;
  showSource: boolean;
  open: boolean;
  onOpen: (trigger: HTMLButtonElement) => void;
}) {
  const [imageFailed, setImageFailed] = useState(false);
  const image = imageFailed ? null : safeImage(item);
  const meta = [showSource ? item.feedName : outletOf(item), timeAgo(item.published)].filter(
    Boolean,
  );

  return (
    <button
      type="button"
      onClick={(event) => onOpen(event.currentTarget)}
      aria-current={open ? "true" : undefined}
      className={[
        "flex w-full min-w-0 gap-3 rounded-xl border bg-white p-3 text-left shadow-sm transition",
        open
          ? "border-team ring-1 ring-team"
          : "border-slate-200 hover:border-slate-300 hover:shadow-md",
      ].join(" ")}
    >
      {image && (
        <img
          src={image}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setImageFailed(true)}
          className="h-14 w-16 shrink-0 rounded-lg object-cover sm:h-16 sm:w-20"
        />
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[11px] text-slate-400">{meta.join(" · ")}</span>
        <span className="mt-0.5 line-clamp-3 text-sm font-semibold leading-snug text-slate-800">
          {item.title}
        </span>
      </span>
    </button>
  );
}

function ReaderPanel({ item, showFeed }: { item: ReaderItem | null; showFeed: boolean }) {
  const [copied, setCopied] = useState(false);
  const [failedImage, setFailedImage] = useState<string | null>(null);

  if (!item)
    return (
      <section
        aria-label="News"
        className="flex min-h-0 flex-1 items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white/60 text-sm text-slate-400"
      >
        Select an article to read it here.
      </section>
    );

  const href = isSafeHref(item.link) ? item.link : undefined;
  const image = safeImage(item);
  const outlet = outletOf(item);
  const body = item.content?.trim() || item.summary;
  const published = item.published ? new Date(item.published) : null;
  const meta = [outlet, showFeed && outlet !== item.feedName ? item.feedName : null].filter(
    Boolean,
  );

  const copy = () => {
    if (!href) return;
    void navigator.clipboard.writeText(href).then(() => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    });
  };

  return (
    <section
      aria-label="News"
      className="flex min-h-0 min-w-0 shrink-0 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:flex-1"
    >
      {/* key resets scroll to the top when another article opens */}
      <div key={item.link} className="min-h-0 min-w-0 px-3 py-4 [overflow-wrap:anywhere] xl:flex-1 xl:overflow-y-auto xl:px-6 xl:py-5">
        <p className="text-xs font-medium text-slate-500">
          {meta.join(" · ")}
          {published && !Number.isNaN(published.getTime()) && (
            <time
              dateTime={item.published ?? undefined}
              title={published.toLocaleString()}
              className="text-slate-400"
            >
              {" · "}
              {timeAgo(item.published)}
            </time>
          )}
        </p>
        <h2 className="mt-1 text-lg font-semibold leading-snug text-slate-900">{item.title}</h2>
        {image && failedImage !== image && (
          <img
            src={image}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => setFailedImage(image)}
            className="mt-4 max-h-80 w-full rounded-xl bg-slate-100 object-contain"
          />
        )}
        {body && (
          <p className="mt-4 whitespace-pre-line text-[15px] leading-relaxed text-slate-700">
            {body}
          </p>
        )}
      </div>
      {href && (
        <div className="flex shrink-0 flex-wrap items-center gap-2 border-t border-slate-100 px-3 py-3 xl:px-6">
          <a
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-full bg-team px-3 py-1.5 text-sm font-medium text-team-foreground xl:min-h-0 xl:px-4 hover:bg-team-strong"
          >
            Open original post ↗
          </a>
          <Button variant="outline" size="sm" onClick={copy}>
            {copied ? "Copied!" : "Copy link"}
          </Button>
        </div>
      )}
    </section>
  );
}

const MIN_HOURS = 6;
const MAX_HOURS = 24;
const hourLabel = (ms: number) => new Date(ms).toLocaleTimeString([], { hour: "numeric" });

function NumbersPanel({
  items,
  loading,
  asOf,
}: {
  items: readonly ReaderItem[];
  loading: boolean;
  /** When the feeds were last fetched; the timeline ends at this hour. */
  asOf: number;
}) {
  const [hovered, setHovered] = useState<number | null>(null);
  const outlets = topOutlets(items, 6);
  const maxOutlet = Math.max(1, ...outlets.map((o) => o.count));

  // Feeds only return their latest posts, so size the timeline to the time they cover.
  const dated = items.map((i) => (i.published ? Date.parse(i.published) : NaN));
  const oldest = Math.min(...dated.filter((t) => !Number.isNaN(t)));
  const spanHours = Number.isFinite(oldest) ? Math.ceil((asOf - oldest) / 3_600_000) + 1 : 0;
  const hours = Math.min(MAX_HOURS, Math.max(MIN_HOURS, spanHours));
  const buckets = hourlyActivity(items, hours, asOf);
  const maxBucket = Math.max(1, ...buckets.map((b) => b.count));
  const shown = buckets.reduce((sum, b) => sum + b.count, 0);
  const tip = hovered !== null ? buckets[hovered] : null;

  return (
    <section
      aria-label="Numbers"
      className="grid shrink-0 grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white px-3 py-4 shadow-sm sm:grid-cols-2 xl:h-60 xl:gap-6 xl:px-5"
    >
      {/* Top outlets */}
      <div className="flex min-w-0 flex-col">
        <h3 className="text-sm font-semibold text-slate-800">Top outlets</h3>
        <p className="text-xs text-slate-400">
          {items.length > 0 ? `Who posted the latest ${items.length} articles` : " "}
        </p>
        {loading && items.length === 0 ? (
          <p className="m-auto text-xs text-slate-400">Loading…</p>
        ) : outlets.length === 0 ? (
          <p className="m-auto text-xs text-slate-400">No articles yet.</p>
        ) : (
          <ul className="mt-3 grid min-h-0 gap-1.5 overflow-y-auto">
            {outlets.map((outlet) => (
              <li
                key={outlet.name}
                title={`${outlet.name}: ${outlet.count} post${outlet.count === 1 ? "" : "s"}`}
                className="grid grid-cols-[minmax(0,9rem)_1fr_2rem] items-center gap-2 text-xs"
              >
                <span className="truncate text-slate-600">{outlet.name}</span>
                <span className="h-2.5 rounded-r bg-slate-100">
                  <span
                    className="block h-full rounded-r bg-team"
                    style={{ width: `${(outlet.count / maxOutlet) * 100}%` }}
                  />
                </span>
                <span className="text-right font-medium tabular-nums text-slate-700">
                  {outlet.count}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Activity timeline */}
      <div className="flex min-w-0 flex-col">
        <h3 className="text-sm font-semibold text-slate-800">Posts per hour</h3>
        <p className="text-xs text-slate-400">
          {asOf > 0 ? `Last ${hours} hours · ${shown} post${shown === 1 ? "" : "s"}` : " "}
        </p>
        {asOf === 0 ? (
          <p className="m-auto text-xs text-slate-400">
            {loading ? "Loading…" : "No articles yet."}
          </p>
        ) : (
          <div className="relative mt-3 flex min-h-32 flex-1 flex-col xl:min-h-0">
            {tip && (
              <div className="pointer-events-none absolute -top-1 right-0 z-10 rounded-md bg-slate-900 px-2 py-1 text-[11px] text-white shadow">
                {hourLabel(tip.start)}–{hourLabel(tip.start + 3_600_000)} · {tip.count} post
                {tip.count === 1 ? "" : "s"}
              </div>
            )}
            <div
              role="img"
              aria-label={`Posts per hour: ${buckets.map((b) => `${hourLabel(b.start)} ${b.count}`).join(", ")}`}
              className="flex min-h-0 flex-1 items-end gap-0.5 border-b border-slate-200"
              onMouseLeave={() => setHovered(null)}
            >
              {buckets.map((bucket, i) => (
                <div
                  key={bucket.start}
                  onMouseEnter={() => setHovered(i)}
                  className="flex h-full flex-1 items-end"
                >
                  <div
                    className={`w-full rounded-t ${hovered === i ? "bg-team-strong" : "bg-team"}`}
                    style={{
                      height: bucket.count
                        ? `${Math.max(4, (bucket.count / maxBucket) * 100)}%`
                        : 0,
                    }}
                  />
                </div>
              ))}
            </div>
            <div className="mt-1 flex justify-between text-[10px] text-slate-400">
              <span>{hourLabel(buckets[0].start)}</span>
              <span>{hourLabel(buckets[buckets.length - 1].start)}</span>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
