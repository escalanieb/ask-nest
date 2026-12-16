import { useRef, useState } from "react";
import { Check, Copy, ExternalLink, Globe, Plus, Radio, Sparkles } from "lucide-react";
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
  platformGroupForKind,
  type PlatformGroup,
  SOURCE_KIND_LABELS,
  suggestSourceNameFromUrl,
} from "./builderUtils";

type SupportedPlatformId = Exclude<PlatformGroup, "all">;

interface PlatformOption {
  id: SupportedPlatformId;
  name: string;
  defaultKind: StudioSourceKind;
  subtitle: string;
  placeholder: string;
  iconBg: string;
}

const SUPPORTED_PLATFORMS: PlatformOption[] = [
  {
    id: "facebook",
    name: "Facebook",
    defaultKind: "fb_page",
    subtitle: "Pages, groups & search",
    placeholder: "https://www.facebook.com/gmanews",
    iconBg: "bg-blue-50 text-blue-600 border-blue-200",
  },
  {
    id: "x",
    name: "X (Twitter)",
    defaultKind: "x_profile",
    subtitle: "Profiles & keyword search",
    placeholder: "https://x.com/gmanews",
    iconBg: "bg-slate-100 text-slate-900 border-slate-300",
  },
  {
    id: "threads",
    name: "Threads",
    defaultKind: "threads_profile",
    subtitle: "Profiles & keyword search",
    placeholder: "https://www.threads.com/@gmanews",
    iconBg: "bg-neutral-100 text-neutral-900 border-neutral-300",
  },
  {
    id: "reddit",
    name: "Reddit",
    defaultKind: "reddit_sub",
    subtitle: "Subreddits",
    placeholder: "https://www.reddit.com/r/HowToGetTherePH",
    iconBg: "bg-orange-50 text-orange-600 border-orange-200",
  },
  {
    id: "web",
    name: "Webpage",
    defaultKind: "web",
    subtitle: "News sites & blogs",
    placeholder: "https://www.inquirer.net",
    iconBg: "bg-emerald-50 text-emerald-700 border-emerald-200",
  },
];

const SUBTYPE_PILLS: Partial<
  Record<SupportedPlatformId, Array<{ kind: StudioSourceKind; label: string }>>
> = {
  facebook: [
    { kind: "fb_page", label: "Page" },
    { kind: "fb_group", label: "Group" },
    { kind: "fb_search", label: "Search" },
  ],
  x: [
    { kind: "x_profile", label: "Profile" },
    { kind: "x_search", label: "Search" },
  ],
  threads: [
    { kind: "threads_profile", label: "Profile" },
    { kind: "threads_search", label: "Search" },
  ],
};

function PlatformIcon({ id }: { id: SupportedPlatformId }) {
  switch (id) {
    case "facebook":
      return (
        <svg viewBox="0 0 24 24" className="size-4.5 fill-current" aria-hidden="true">
          <path d="M13.5 21v-7.5h2.5l.4-3h-2.9V8.6c0-.9.3-1.5 1.5-1.5h1.6V4.4c-.3 0-1.2-.1-2.3-.1-2.3 0-3.8 1.4-3.8 4v2.2H8v3h2.5V21h3z" />
        </svg>
      );
    case "x":
      return (
        <svg viewBox="0 0 24 24" className="size-4 fill-current" aria-hidden="true">
          <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
        </svg>
      );
    case "threads":
      return (
        <svg viewBox="0 0 24 24" className="size-4.5 fill-current" aria-hidden="true">
          <path d="M16.7 11.2c-.1-.1-.2-.1-.3-.2-.2-2.9-1.8-4.6-4.5-4.6-1.6 0-3 .7-3.8 1.9l1.5 1c.6-.8 1.4-1.2 2.3-1.2 1.5 0 2.4.8 2.6 2.3-.8-.2-1.7-.3-2.6-.2-2.6.1-4.3 1.5-4.2 3.6.1 1.9 1.6 3.2 3.7 3.1 1.6-.1 2.8-.7 3.6-1.9.5-.7.8-1.6.9-2.7.5.3.9.8 1.1 1.4.4 1.3.2 3.3-1 4.6-1.1 1.1-2.5 1.6-4.4 1.6-3.4 0-5.8-2.2-5.8-5.7 0-3.6 2.4-5.9 5.9-5.9 1.7 0 3.2.5 4.2 1.4l1.2-1.4C15.8 5.9 14 5.2 11.9 5.2 7.3 5.2 4 8.4 4 13c0 4.5 3.2 7.6 7.8 7.6 2.4 0 4.3-.7 5.7-2.1 1.8-1.8 2-4.6 1.4-6.5-.4-1.1-1.1-2-2.2-2.8zM11.6 15.2c-1.1.1-2-.5-2-1.4 0-.9.8-1.6 2.3-1.7.7 0 1.4 0 2 .2-.2 1.8-1 2.8-2.3 2.9z" />
        </svg>
      );
    case "reddit":
      return (
        <svg viewBox="0 0 24 24" className="size-4.5 fill-current" aria-hidden="true">
          <path d="M14.2 15.6c-.9.7-2.2.8-2.2.8s-1.3-.1-2.2-.8c-.2-.2-.5-.1-.7.1s-.1.5.1.7c1.2.9 2.7 1 2.8 1 .1 0 1.6-.1 2.8-1 .2-.2.3-.5.1-.7s-.5-.3-.7-.1zm-4.5-3.2c-.7 0-1.2.5-1.2 1.2s.5 1.2 1.2 1.2 1.2-.5 1.2-1.2-.5-1.2-1.2-1.2zm4.6 0c-.7 0-1.2.5-1.2 1.2s.5 1.2 1.2 1.2 1.2-.5 1.2-1.2-.5-1.2-1.2-1.2zM21 12c0-1.1-.9-2-2-2-.5 0-1 .2-1.4.6-1.4-1-3.2-1.6-5.2-1.7l1.1-3.4 2.9.7c0 .8.7 1.5 1.5 1.5s1.5-.7 1.5-1.5-.7-1.5-1.5-1.5c-.6 0-1.1.4-1.4.9l-3.3-.8c-.2-.1-.5.1-.6.3l-1.3 4c-2.1.1-4 .7-5.4 1.7-.4-.4-.9-.6-1.4-.6-1.1 0-2 .9-2 2 0 .8.5 1.5 1.2 1.8 0 .2-.1.4-.1.6 0 3 3.5 5.4 7.8 5.4s7.8-2.4 7.8-5.4c0-.2 0-.4-.1-.6.8-.3 1.3-1 1.3-1.8z" />
        </svg>
      );
    case "web":
      return <Globe className="size-4.5" aria-hidden="true" />;
  }
}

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
      <DialogContent className="sm:max-w-2xl">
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
  const urlInputRef = useRef<HTMLInputElement | null>(null);
  const [url, setUrl] = useState("");
  const [name, setName] = useState("");
  const [kindOverride, setKindOverride] = useState<"auto" | StudioSourceKind>("auto");
  const [error, setError] = useState("");

  const detectedKind = detectSourceKindFromUrl(url);
  const effectiveKind = kindOverride === "auto" ? detectedKind : kindOverride;
  const activePlatform: SupportedPlatformId | null =
    kindOverride !== "auto"
      ? (platformGroupForKind(kindOverride) as SupportedPlatformId)
      : url.trim()
        ? (platformGroupForKind(detectedKind) as SupportedPlatformId)
        : null;

  const activePlatformOption = activePlatform
    ? SUPPORTED_PLATFORMS.find((p) => p.id === activePlatform) ?? null
    : null;
  const subtypePills = activePlatform ? SUBTYPE_PILLS[activePlatform] : undefined;

  const placeholder =
    effectiveKind === "threads_search"
      ? "Enter keyword or https://www.threads.com/search?q=impeachment"
      : effectiveKind === "x_search"
        ? "Enter keyword or https://x.com/search?q=impeachment&f=live"
        : effectiveKind === "fb_search"
          ? "Enter keyword or https://www.facebook.com/search/posts/?q=impeachment"
          : (activePlatformOption?.placeholder ??
            "Enter URL (Facebook, X, Threads, Reddit, or Webpage)...");

  const handleUrlChange = (nextUrl: string) => {
    setUrl(nextUrl);
    if (error) setError("");
  };

  const handleSelectPlatform = (platform: PlatformOption) => {
    setKindOverride(platform.defaultKind);
    setError("");
    window.requestAnimationFrame(() => {
      urlInputRef.current?.focus();
    });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const rawInput = url.trim();
    let targetUrl = rawInput;
    if (rawInput && !/^https?:\/\//i.test(rawInput)) {
      if (effectiveKind === "threads_search") {
        targetUrl = `https://www.threads.com/search?q=${encodeURIComponent(rawInput)}&serp_type=default&filter=recent`;
      } else if (effectiveKind === "x_search") {
        targetUrl = `https://x.com/search?q=${encodeURIComponent(rawInput)}&src=typed_query&f=live`;
      } else if (effectiveKind === "fb_search") {
        targetUrl = `https://www.facebook.com/search/posts/?q=${encodeURIComponent(rawInput)}`;
      }
    }
    const cleanUrl = normalizeAppUrl(targetUrl);
    if (!cleanUrl) {
      setError("Paste a valid http:// or https:// URL (or enter a search keyword).");
      urlInputRef.current?.focus();
      return;
    }
    const cleanName =
      name.trim() ||
      (effectiveKind.endsWith("_search") && !/^https?:\/\//i.test(rawInput)
        ? `${SOURCE_KIND_LABELS[effectiveKind]}: ${rawInput}`
        : suggestSourceNameFromUrl(cleanUrl)) ||
      "Untitled Feed";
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
    <form onSubmit={handleSubmit} className="grid gap-5">
      <DialogHeader>
        <DialogTitle className="flex items-center gap-2 text-lg">
          <Plus className="size-4 text-slate-700" />
          Create New RSS Feed
        </DialogTitle>
        <DialogDescription>
          Enter a URL or pick a supported platform below to generate a live self-hosted{" "}
          <code className="rounded bg-slate-100 px-1 py-0.5 text-[11px] text-slate-700">.xml</code>{" "}
          feed.
        </DialogDescription>
      </DialogHeader>

      {/* Top URL Bar + Generate */}
      <div className="grid gap-2.5">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Input
            ref={urlInputRef}
            id="studio-source-url"
            aria-label="Source URL"
            value={url}
            onChange={(e) => handleUrlChange(e.target.value)}
            placeholder={placeholder}
            inputMode="url"
            autoFocus
            className="h-10 flex-1 bg-white text-sm"
          />
          <Button
            type="submit"
            disabled={createSource.isPending}
            className="h-10 shrink-0 px-5"
          >
            {createSource.isPending ? "Generating…" : "Generate"}
          </Button>
        </div>

        {/* Compact Name + Subtype Pill Row + Detection Indicator */}
        <div className="flex flex-wrap items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50/70 px-3 py-2">
          <div className="flex min-w-[180px] flex-1 items-center gap-2">
            <Label
              htmlFor="studio-source-name"
              className="shrink-0 text-xs font-medium text-slate-500"
            >
              Name
            </Label>
            <Input
              id="studio-source-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={suggestSourceNameFromUrl(url) || "Optional feed name"}
              maxLength={120}
              className="h-7 bg-white text-xs"
            />
          </div>

          {subtypePills && (
            <div
              className="flex items-center gap-1"
              role="group"
              aria-label={`${activePlatformOption?.name} feed type`}
            >
              {subtypePills.map((pill) => {
                const active = effectiveKind === pill.kind;
                return (
                  <button
                    key={pill.kind}
                    type="button"
                    onClick={() => setKindOverride(pill.kind)}
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-medium transition ${
                      active
                        ? "border-slate-900 bg-slate-900 text-white"
                        : "border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:bg-slate-100"
                    }`}
                  >
                    {pill.label}
                  </button>
                );
              })}
            </div>
          )}

          {(url.trim() || kindOverride !== "auto") && (
            <div className="ml-auto flex items-center gap-1.5">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium ${platformBadgeClasses(effectiveKind)}`}
              >
                <Sparkles className="size-2.5" />
                {SOURCE_KIND_LABELS[effectiveKind]}
              </span>
              {kindOverride !== "auto" && (
                <button
                  type="button"
                  onClick={() => setKindOverride("auto")}
                  className="text-[11px] font-medium text-slate-400 hover:text-slate-700"
                >
                  Auto
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {error && (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700"
        >
          {error}
        </p>
      )}

      {/* 5 Supported Platforms Grid */}
      <div className="grid gap-2.5">
        <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
          Select which RSS feed you would like to create
        </p>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
          {SUPPORTED_PLATFORMS.map((platform) => {
            const isSelected = activePlatform === platform.id;
            return (
              <button
                key={platform.id}
                type="button"
                onClick={() => handleSelectPlatform(platform)}
                aria-pressed={isSelected}
                className={`group flex items-start gap-3 rounded-xl border p-3 text-left transition ${
                  isSelected
                    ? "border-slate-900 bg-slate-50/90 ring-2 ring-slate-900/15"
                    : "border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/60"
                }`}
              >
                <span
                  className={`flex size-9 shrink-0 items-center justify-center rounded-lg border ${platform.iconBg}`}
                >
                  <PlatformIcon id={platform.id} />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-slate-900">
                    {platform.name}
                  </span>
                  <span className="mt-0.5 block truncate text-xs text-slate-500">
                    {platform.subtitle}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <DialogFooter className="border-t border-slate-100 pt-3">
        <Button type="button" variant="outline" onClick={onCancel}>
          Cancel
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
