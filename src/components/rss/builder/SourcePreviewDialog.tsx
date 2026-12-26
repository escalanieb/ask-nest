import { useState } from "react";
import { Check, Copy, ExternalLink, RefreshCw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { isSafeHref } from "../../../lib/appRegistry";
import { rssErrorMessage } from "../../../lib/rssReader";
import { useRssStudioMutations, useStudioSourcePreview } from "../../../hooks/useRssStudio";
import type { StudioSource } from "../../../services/api/rssStudioApi";
import { platformBadgeClasses, shortCompactAge, SOURCE_KIND_LABELS } from "./builderUtils";

interface Props {
  source: StudioSource | null;
  isAdmin: boolean;
  onOpenChange: (open: boolean) => void;
}

export default function SourcePreviewDialog({ source, isAdmin, onOpenChange }: Props) {
  const previewQuery = useStudioSourcePreview(source?.id ?? null);
  const { refresh } = useRssStudioMutations();
  const [copied, setCopied] = useState(false);

  const liveSource = previewQuery.data?.source ?? source;
  const items = previewQuery.data?.items ?? [];

  const handleCopy = async () => {
    if (!liveSource?.xml_url) return;
    try {
      await navigator.clipboard.writeText(liveSource.xml_url);
      setCopied(true);
      toast.success("Source XML URL copied.");
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      toast.error("Failed to copy URL.");
    }
  };

  const handleRefresh = () => {
    if (!liveSource) return;
    refresh.mutate(
      { source_id: liveSource.id },
      {
        onSuccess: () => toast.success(`Refresh started for ${liveSource.name}.`),
        onError: (err) => toast.error(rssErrorMessage(err)),
      },
    );
  };

  return (
    <Dialog open={Boolean(source)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        {liveSource && (
          <div className="grid gap-4">
            <DialogHeader>
              <div className="flex flex-wrap items-center gap-2 pr-8">
                <span
                  className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${platformBadgeClasses(liveSource.kind)}`}
                >
                  {SOURCE_KIND_LABELS[liveSource.kind] ?? liveSource.kind}
                </span>
                <DialogTitle>{liveSource.name}</DialogTitle>
              </div>
              <DialogDescription className="truncate">{liveSource.url}</DialogDescription>
            </DialogHeader>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2">
              <code className="min-w-0 flex-1 truncate text-xs text-slate-700">
                {liveSource.xml_url}
              </code>
              <div className="flex items-center gap-2">
                {isAdmin && (
                  <Button
                    type="button"
                    variant="outline"
                    size="xs"
                    disabled={refresh.isPending}
                    onClick={handleRefresh}
                  >
                    <RefreshCw className={`mr-1 size-3 ${refresh.isPending ? "animate-spin" : ""}`} />
                    Refresh
                  </Button>
                )}
                <Button type="button" size="xs" onClick={handleCopy}>
                  {copied ? <Check className="mr-1 size-3" /> : <Copy className="mr-1 size-3" />}
                  {copied ? "Copied" : "Copy XML"}
                </Button>
              </div>
            </div>

            <div className="space-y-2.5 sm:max-h-[56dvh] sm:overflow-y-auto sm:pr-1">
              {previewQuery.isLoading && (
                <p className="py-8 text-center text-sm text-slate-400">Loading cached posts…</p>
              )}
              {previewQuery.isError && (
                <p className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700">
                  {rssErrorMessage(previewQuery.error)}
                </p>
              )}
              {!previewQuery.isLoading && !previewQuery.isError && items.length === 0 && (
                <p className="py-8 text-center text-sm text-slate-400">
                  No cached posts yet for this feed.
                </p>
              )}
              {items.map((item, idx) => (
                <article
                  key={item.link || idx}
                  className="flex gap-3 rounded-xl border border-slate-200 bg-white p-3"
                >
                  {item.image_url && isSafeHref(item.image_url) && (
                    <img
                      src={item.image_url}
                      alt=""
                      loading="lazy"
                      className="size-16 shrink-0 rounded-lg border border-slate-100 object-cover"
                    />
                  )}
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start justify-between gap-2">
                      <h4 className="line-clamp-2 text-sm font-medium text-slate-900">
                        {item.title}
                      </h4>
                      {item.pub_date && (
                        <span className="shrink-0 text-xs text-slate-400">
                          {shortCompactAge(item.pub_date)}
                        </span>
                      )}
                    </div>
                    {item.description && (
                      <p className="mt-1 line-clamp-2 text-xs text-slate-500">{item.description}</p>
                    )}
                    <div className="mt-1.5 flex items-center gap-3 text-[11px] text-slate-400">
                      {item.author && <span className="truncate">{item.author}</span>}
                      {isSafeHref(item.link) && (
                        <a
                          href={item.link}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
                        >
                          View post <ExternalLink className="size-3" />
                        </a>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
