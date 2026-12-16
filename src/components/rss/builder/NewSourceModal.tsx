import { useState } from "react";
import { Check, Copy, ExternalLink, Plus, Radio, Sparkles } from "lucide-react";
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
import { normalizeAppUrl } from "../../../lib/appRegistry";
import { rssErrorMessage } from "../../../lib/rssReader";
import { useRssStudioMutations } from "../../../hooks/useRssStudio";
import type { StudioSource, StudioSourceKind } from "../../../services/api/rssStudioApi";
import {
  detectSourceKindFromUrl,
  platformBadgeClasses,
  SOURCE_KIND_LABELS,
  suggestSourceNameFromUrl,
} from "./builderUtils";

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated?: (source: StudioSource) => void;
}

export default function NewSourceModal({ open, onOpenChange, onCreated }: Props) {
  const [createdSource, setCreatedSource] = useState<StudioSource | null>(null);

  const handleOpenChange = (next: boolean) => {
    if (!next) {
      setCreatedSource(null);
    }
    onOpenChange(next);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {createdSource ? (
          <CreatedFeedSuccess
            source={createdSource}
            onCreateAnother={() => setCreatedSource(null)}
            onClose={() => handleOpenChange(false)}
          />
        ) : (
          <NewFeedForm
            onSuccess={(source) => {
              setCreatedSource(source);
              onCreated?.(source);
            }}
            onCancel={() => handleOpenChange(false)}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function NewFeedForm({
  onSuccess,
  onCancel,
}: {
  onSuccess: (source: StudioSource) => void;
  onCancel: () => void;
}) {
  const { createSource } = useRssStudioMutations();
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [kindOverride, setKindOverride] = useState<"auto" | StudioSourceKind>("auto");
  const [error, setError] = useState("");

  const detectedKind = detectSourceKindFromUrl(url);
  const effectiveKind = kindOverride === "auto" ? detectedKind : kindOverride;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = normalizeAppUrl(url);
    if (!cleanUrl) {
      setError("Paste a valid http:// or https:// URL.");
      return;
    }
    const cleanName = name.trim() || suggestSourceNameFromUrl(cleanUrl) || "Untitled Feed";
    setError("");

    try {
      const created = await createSource.mutateAsync({
        name: cleanName,
        url: cleanUrl,
        kind: effectiveKind,
        refresh: true,
      });
      toast.success(`Feed "${created.name}" created and scrape queued.`);
      onSuccess(created);
    } catch (err) {
      setError(rssErrorMessage(err));
    }
  };

  return (
    <form onSubmit={handleSubmit} className="grid gap-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2">
          <Plus className="size-4 text-slate-700" />
          New RSS Feed
        </DialogTitle>
        <DialogDescription>
          Paste any Facebook Page or Group, X (Twitter) profile or search, Threads profile, Reddit
          subreddit, or website URL to generate a live self-hosted `.xml` feed.
        </DialogDescription>
      </DialogHeader>

      <div className="grid gap-2">
        <Label htmlFor="studio-source-url">Source URL</Label>
        <Input
          id="studio-source-url"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          placeholder="https://www.facebook.com/gmanews or https://x.com/gmanews"
          inputMode="url"
          autoFocus
        />
        {url.trim() && (
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${platformBadgeClasses(effectiveKind)}`}
            >
              <Sparkles className="size-3" />
              {kindOverride === "auto" ? "Auto-detected: " : "Type: "}
              {SOURCE_KIND_LABELS[effectiveKind]}
            </span>
          </div>
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="grid gap-2">
          <Label htmlFor="studio-source-name">Feed Name (optional)</Label>
          <Input
            id="studio-source-name"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={suggestSourceNameFromUrl(url) || "e.g. GMA News"}
            maxLength={120}
          />
        </div>
        <div className="grid gap-2">
          <Label htmlFor="studio-source-kind">Platform Override</Label>
          <select
            id="studio-source-kind"
            value={kindOverride}
            onChange={(e) => setKindOverride(e.target.value as "auto" | StudioSourceKind)}
            className="h-9 w-full rounded-md border border-slate-200 bg-white px-3 text-sm text-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-400"
          >
            <option value="auto">Auto-detect</option>
            <option value="fb_page">Facebook Page</option>
            <option value="fb_group">Facebook Group</option>
            <option value="fb_search">Facebook Search</option>
            <option value="x_profile">X (Twitter) Profile</option>
            <option value="x_search">X (Twitter) Search</option>
            <option value="threads_profile">Threads Profile</option>
            <option value="reddit_sub">Reddit Subreddit</option>
            <option value="web">Website</option>
          </select>
        </div>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">
          {error}
        </p>
      )}

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
        </Button>
        <Button type="submit" disabled={createSource.isPending}>
          {createSource.isPending ? "Generating Feed…" : "Generate RSS Feed"}
        </Button>
      </DialogFooter>
    </form>
  );
}

function CreatedFeedSuccess({
  source,
  onCreateAnother,
  onClose,
}: {
  source: StudioSource;
  onCreateAnother: () => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState(false);

  const copyXml = async () => {
    try {
      await navigator.clipboard.writeText(source.xml_url);
      setCopied(true);
      toast.success("RSS XML URL copied to clipboard.");
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error("Failed to copy URL.");
    }
  };

  return (
    <div className="grid gap-4">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-emerald-700">
          <Radio className="size-4" />
          Feed Ready
        </DialogTitle>
        <DialogDescription>
          <strong>{source.name}</strong> has been created and an initial scrape was triggered.
        </DialogDescription>
      </DialogHeader>

      <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
        <p className="mb-1.5 text-xs font-medium text-slate-500">Generated RSS XML URL</p>
        <div className="flex items-center gap-2">
          <code className="min-w-0 flex-1 truncate rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-800">
            {source.xml_url}
          </code>
          <Button type="button" size="sm" onClick={copyXml}>
            {copied ? <Check className="mr-1.5 size-3.5" /> : <Copy className="mr-1.5 size-3.5" />}
            {copied ? "Copied" : "Copy RSS XML"}
          </Button>
        </div>
      </div>

      <DialogFooter className="sm:justify-between">
        <a
          href={source.xml_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          Open XML <ExternalLink className="size-3.5" />
        </a>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" onClick={onCreateAnother}>
            + Add Another
          </Button>
          <Button type="button" onClick={onClose}>
            Done
          </Button>
        </div>
      </DialogFooter>
    </div>
  );
}
