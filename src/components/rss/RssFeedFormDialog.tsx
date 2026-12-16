import { useState } from "react";
import { Radio } from "lucide-react";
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
import { normalizeAppUrl } from "../../lib/appRegistry";
import { rssErrorMessage } from "../../lib/rssReader";
import { useRssFeedMutations } from "../../hooks/useRssFeeds";
import type { RssFeed, RssFeedInput, RssSourceKind } from "../../services/api/rssFeedApi";

// Mirrors the backend validation in RssFeedController.
const NAME_MAX = 120;
const URL_MAX = 500;
const CATEGORY_MAX = 80;

const SOURCE_KIND_LABELS: Record<RssSourceKind, string> = {
  fb_page: "Facebook Page",
  fb_group: "Facebook Group",
  x_profile: "X Profile",
  x_search: "X Search",
  threads_profile: "Threads Profile",
  threads_search: "Threads Search",
  reddit_sub: "Reddit Subreddit",
  web: "Web Page",
};

type KindOption = "auto" | "rss" | RssSourceKind;

function detectSocialKind(rawUrl: string): RssSourceKind | null {
  const normalized = normalizeAppUrl(rawUrl);
  if (!normalized) return null;
  try {
    const parsed = new URL(normalized);
    if (/\/report\/rss\//.test(parsed.pathname)) return null;
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;
    if (/(^|\.)(facebook\.com|fb\.com)$/.test(host)) {
      return /^\/groups?\//i.test(path) ? "fb_group" : "fb_page";
    }
    if (/(^|\.)(x\.com|twitter\.com)$/.test(host)) {
      return /^\/(i\/)?search\b/i.test(path) ? "x_search" : "x_profile";
    }
    if (/(^|\.)(threads\.com|threads\.net)$/.test(host)) {
      return "threads_profile";
    }
    if (/(^|\.)reddit\.com$/.test(host) && /^\/r\/[^/]+/i.test(path) && !/\.(rss|xml)$/i.test(path)) {
      return "reddit_sub";
    }
  } catch {
    return null;
  }
  return null;
}

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Present when editing; absent when adding. */
  feed?: RssFeed;
  onSaved?: (feed: RssFeed) => void;
}

export default function RssFeedFormDialog({ open, onOpenChange, feed, onSaved }: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <FeedForm
          key={feed?.id ?? "new"}
          feed={feed}
          onDone={(saved) => {
            if (saved) onSaved?.(saved);
            onOpenChange(false);
          }}
        />
      </DialogContent>
    </Dialog>
  );
}

function FeedForm({ feed, onDone }: { feed?: RssFeed; onDone: (saved?: RssFeed) => void }) {
  const { create, update } = useRssFeedMutations();
  const [name, setName] = useState(feed?.name ?? "");
  const [url, setUrl] = useState(feed?.url ?? "");
  const [category, setCategory] = useState(feed?.category ?? "General");
  const [active, setActive] = useState(feed?.active ?? true);
  const [kindOption, setKindOption] = useState<KindOption>("auto");
  const [error, setError] = useState("");
  const pending = create.isPending || update.isPending;

  const detectedKind = feed ? null : detectSocialKind(url);
  const effectiveKind: RssSourceKind | null = feed
    ? null
    : kindOption === "auto"
      ? detectedKind
      : kindOption === "rss"
        ? null
        : kindOption;

  function submit(event: React.FormEvent) {
    event.preventDefault();
    const cleanName = name.trim();
    const cleanUrl = normalizeAppUrl(url);
    const cleanCategory = category.trim() || "General";
    if (!cleanName) return setError("Enter a name for the feed.");
    if (!cleanUrl || cleanUrl.length > URL_MAX)
      return setError("Enter a valid feed or social URL that starts with http:// or https://.");
    setError("");
    const input: RssFeedInput = {
      name: cleanName,
      url: cleanUrl,
      category: cleanCategory,
      active,
      ...(effectiveKind ? { source_kind: effectiveKind } : {}),
    };
    const request = feed
      ? update.mutateAsync({ id: feed.id, ...input })
      : create.mutateAsync(input);
    request.then(onDone, (e: unknown) => setError(rssErrorMessage(e)));
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle>{feed ? "Edit feed" : "Add feed"}</DialogTitle>
        <DialogDescription>
          Paste an RSS/Atom XML link or any Facebook Page/Group, X (Twitter), Threads, or Reddit
          URL. Everyone on your team will see it here and on the Map.
        </DialogDescription>
      </DialogHeader>
      <div className="grid gap-2">
        <Label htmlFor="rss-name">Name</Label>
        <Input
          id="rss-name"
          value={name}
          maxLength={NAME_MAX}
          onChange={(e) => setName(e.target.value)}
          placeholder="e.g. Rappler — Nation or PNA Facebook"
          autoFocus
        />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="rss-url">Feed or social URL</Label>
        <Input
          id="rss-url"
          value={url}
          maxLength={URL_MAX}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://example.org/feed or https://facebook.com/..."
          inputMode="url"
        />
        {effectiveKind && (
          <div className="inline-flex w-fit items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-xs font-medium text-emerald-800">
            <Radio className="size-3" aria-hidden="true" />
            <span>
              {kindOption === "auto" ? "Auto-detected" : "Selected"}:{" "}
              {SOURCE_KIND_LABELS[effectiveKind]} · powered by Self-Hosted RSS
            </span>
          </div>
        )}
      </div>
      {!feed && (
        <div className="grid gap-2">
          <Label htmlFor="rss-source-kind">Source type (optional)</Label>
          <select
            id="rss-source-kind"
            value={kindOption}
            onChange={(e) => setKindOption(e.target.value as KindOption)}
            className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            <option value="auto">Auto-detect (RSS or Social URL)</option>
            <option value="rss">Standard RSS / Atom XML</option>
            <option value="fb_page">Facebook Page</option>
            <option value="fb_group">Facebook Group</option>
            <option value="x_profile">X (Twitter) Profile</option>
            <option value="x_search">X (Twitter) Search</option>
            <option value="threads_profile">Threads Profile</option>
            <option value="reddit_sub">Reddit Subreddit</option>
            <option value="web">Web Page (Self-Hosted Scrape)</option>
          </select>
        </div>
      )}
      <div className="grid gap-2">
        <Label htmlFor="rss-category">Category</Label>
        <Input
          id="rss-category"
          value={category}
          maxLength={CATEGORY_MAX}
          onChange={(e) => setCategory(e.target.value)}
          placeholder="General"
        />
      </div>
      <label className="flex items-center gap-2 text-sm text-slate-700">
        <input
          type="checkbox"
          checked={active}
          onChange={(e) => setActive(e.target.checked)}
          className="h-4 w-4 accent-[var(--color-team)]"
        />
        Active — fetch new articles from this feed
      </label>
      {error && (
        <p role="alert" className="text-sm text-red-700">
          {error}
        </p>
      )}
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onDone()}>
          Cancel
        </Button>
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : feed ? "Save" : "Add feed"}
        </Button>
      </DialogFooter>
    </form>
  );
}
