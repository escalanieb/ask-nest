import { useMemo, useState } from "react";
import { Check, Copy, Layers, Plus, Search, Star } from "lucide-react";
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
import { rssErrorMessage } from "../../../lib/rssReader";
import { useRssStudioMutations } from "../../../hooks/useRssStudio";
import type { StudioBundle, StudioSource } from "../../../services/api/rssStudioApi";

interface Props {
  bundles: StudioBundle[];
  sources: StudioSource[];
  isAdmin: boolean;
  onOpenBundle: (slug: string) => void;
}

export default function BundlesListView({
  bundles,
  sources,
  isAdmin,
  onOpenBundle,
}: Props) {
  const { updateBundle } = useRssStudioMutations();
  const [search, setSearch] = useState("");
  const [copiedSlug, setCopiedSlug] = useState<string | null>(null);
  const [newOpen, setNewOpen] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bundles
      .filter((b) => {
        if (!q) return true;
        return (
          b.name.toLowerCase().includes(q) ||
          b.slug.toLowerCase().includes(q) ||
          (b.description || "").toLowerCase().includes(q)
        );
      })
      .sort((a, b) => Number(b.starred) - Number(a.starred) || a.name.localeCompare(b.name));
  }, [bundles, search]);

  const copyXml = async (e: React.MouseEvent, bundle: StudioBundle) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(bundle.xml_url);
      setCopiedSlug(bundle.slug);
      toast.success(`Copied XML link for ${bundle.name}.`);
      window.setTimeout(
        () => setCopiedSlug((prev) => (prev === bundle.slug ? null : prev)),
        1800,
      );
    } catch {
      toast.error("Failed to copy XML link.");
    }
  };

  const toggleStar = (e: React.MouseEvent, bundle: StudioBundle) => {
    e.stopPropagation();
    if (!isAdmin) return;
    updateBundle.mutate(
      { slug: bundle.slug, data: { starred: !bundle.starred } },
      {
        onSuccess: (updated) =>
          toast.success(updated.starred ? `Starred ${updated.name}.` : `Unstarred ${updated.name}.`),
        onError: (err) => toast.error(rssErrorMessage(err)),
      },
    );
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-6 py-3.5">
        <div className="relative min-w-0 flex-1 basis-full sm:max-w-xs sm:basis-52">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-slate-400" />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter bundles…"
            aria-label="Filter bundles"
            className="pl-8"
          />
        </div>
        <div className="flex items-center gap-3">
          <span className="text-xs text-slate-400">{filtered.length} bundles</span>
          {isAdmin && (
            <Button type="button" size="sm" onClick={() => setNewOpen(true)}>
              <Plus className="mr-1.5 size-3.5" />
              New Bundle
            </Button>
          )}
        </div>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto p-3 sm:p-6">
        {filtered.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-200 bg-white py-12 text-center text-sm text-slate-400">
            No bundles found.
          </div>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
            {filtered.map((bundle) => {
              const sourceCount = bundle.source_ids.includes("*")
                ? sources.length
                : bundle.source_ids.length;
              return (
                <div
                  key={bundle.slug}
                  role="button"
                  tabIndex={0}
                  onClick={() => onOpenBundle(bundle.slug)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === " ") {
                      e.preventDefault();
                      onOpenBundle(bundle.slug);
                    }
                  }}
                  className="group flex cursor-pointer flex-col justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-slate-300 hover:shadow-sm focus:outline-none focus:ring-2 focus:ring-slate-300"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="flex size-8 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700">
                          <Layers className="size-4" />
                        </span>
                        <div className="min-w-0">
                          <h3 className="truncate text-sm font-semibold text-slate-900">
                            {bundle.name}
                          </h3>
                          <p className="text-xs text-slate-400">
                            {sourceCount} {sourceCount === 1 ? "feed" : "feeds"} ·{" "}
                            {bundle.item_count ?? 0} posts
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        disabled={!isAdmin}
                        onClick={(e) => toggleStar(e, bundle)}
                        aria-label={bundle.starred ? `Unstar ${bundle.name}` : `Star ${bundle.name}`}
                        title={
                          isAdmin
                            ? bundle.starred
                              ? "Remove from starred"
                              : "Star bundle"
                            : bundle.starred
                              ? "Starred"
                              : "Not starred"
                        }
                        className={`rounded-full p-1.5 transition ${
                          isAdmin ? "hover:bg-slate-100" : "cursor-default"
                        }`}
                      >
                        <Star
                          className={`size-4 ${
                            bundle.starred
                              ? "fill-amber-400 text-amber-400"
                              : "text-slate-300"
                          }`}
                        />
                      </button>
                    </div>

                    {bundle.description && (
                      <p className="mt-2.5 line-clamp-2 text-xs leading-relaxed text-slate-500">
                        {bundle.description}
                      </p>
                    )}

                    <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px]">
                      <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-700">
                        Whitelist ({bundle.whitelist.length})
                      </span>
                      <span className="rounded-full border border-rose-200 bg-rose-50 px-2 py-0.5 font-medium text-rose-700">
                        Blacklist ({bundle.blacklist.length})
                      </span>
                      {!bundle.enabled && (
                        <span className="rounded-full border border-slate-200 bg-slate-100 px-2 py-0.5 font-medium text-slate-600">
                          Disabled
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3">
                    <code className="min-w-0 flex-1 truncate rounded-md bg-slate-50 px-2 py-1 text-[11px] text-slate-500">
                      /report/rss/{bundle.slug}.xml
                    </code>
                    <Button
                      type="button"
                      variant="outline"
                      size="xs"
                      onClick={(e) => copyXml(e, bundle)}
                    >
                      {copiedSlug === bundle.slug ? (
                        <Check className="mr-1 size-3 text-emerald-600" />
                      ) : (
                        <Copy className="mr-1 size-3" />
                      )}
                      {copiedSlug === bundle.slug ? "Copied" : "Copy XML"}
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {isAdmin && (
        <NewBundleModal
          open={newOpen}
          sources={sources}
          onOpenChange={setNewOpen}
          onCreated={(bundle) => {
            setNewOpen(false);
            onOpenBundle(bundle.slug);
          }}
        />
      )}
    </div>
  );
}

function NewBundleModal({
  open,
  sources,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  sources: StudioSource[];
  onOpenChange: (open: boolean) => void;
  onCreated: (bundle: StudioBundle) => void;
}) {
  const { createBundle } = useRssStudioMutations();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [sourceQuery, setSourceQuery] = useState("");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [error, setError] = useState("");

  const visibleSources = useMemo(() => {
    const q = sourceQuery.trim().toLowerCase();
    return sources
      .filter((s) => !q || s.name.toLowerCase().includes(q) || s.url.toLowerCase().includes(q))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [sources, sourceQuery]);

  const toggleId = (id: string) => {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError("Enter a bundle name.");
      return;
    }
    setError("");
    try {
      const created = await createBundle.mutateAsync({
        name: name.trim(),
        description: description.trim(),
        source_ids: selectedIds,
      });
      toast.success(`Bundle "${created.name}" created.`);
      setName("");
      setDescription("");
      setSelectedIds([]);
      onCreated(created);
    } catch (err) {
      setError(rssErrorMessage(err));
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={handleSubmit} className="grid gap-4">
          <DialogHeader>
            <DialogTitle>New Bundle</DialogTitle>
            <DialogDescription>
              Combine multiple sources into one filtered `.xml` bundle feed.
            </DialogDescription>
          </DialogHeader>

          <div className="grid gap-2">
            <Label htmlFor="new-bundle-name">Bundle Name</Label>
            <Input
              id="new-bundle-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Senate Watch"
              maxLength={120}
              autoFocus
            />
          </div>

          <div className="grid gap-2">
            <Label htmlFor="new-bundle-desc">Description (optional)</Label>
            <Input
              id="new-bundle-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="What this bundle tracks"
              maxLength={500}
            />
          </div>

          <div className="grid gap-2">
            <div className="flex items-center justify-between">
              <Label>Included Sources ({selectedIds.length})</Label>
              <button
                type="button"
                onClick={() =>
                  setSelectedIds(
                    selectedIds.length === sources.length ? [] : sources.map((s) => s.id),
                  )
                }
                className="text-xs font-medium text-slate-600 hover:text-slate-900"
              >
                {selectedIds.length === sources.length ? "Clear all" : "Select all"}
              </button>
            </div>
            <Input
              type="search"
              value={sourceQuery}
              onChange={(e) => setSourceQuery(e.target.value)}
              placeholder="Filter sources…"
            />
            <div className="max-h-48 space-y-1 overflow-y-auto rounded-xl border border-slate-200 p-2">
              {visibleSources.map((src) => (
                <label
                  key={src.id}
                  className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1 text-xs hover:bg-slate-50"
                >
                  <input
                    type="checkbox"
                    checked={selectedIds.includes(src.id)}
                    onChange={() => toggleId(src.id)}
                    className="size-3.5 accent-slate-900"
                  />
                  <span className="truncate font-medium text-slate-800">{src.name}</span>
                  <span className="ml-auto shrink-0 text-[10px] text-slate-400">{src.kind}</span>
                </label>
              ))}
            </div>
          </div>

          {error && (
            <p role="alert" className="text-xs text-red-700">
              {error}
            </p>
          )}

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={createBundle.isPending}>
              {createBundle.isPending ? "Creating…" : "Create Bundle"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
