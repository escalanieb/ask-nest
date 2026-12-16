import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  rssStudioApi,
  type CreateStudioSourceInput,
  type StudioSettings,
  type UpsertStudioBundleInput,
} from "../services/api/rssStudioApi";

const STUDIO_STATE_KEY = ["rss-studio-state"] as const;
const sourcePreviewKey = (sourceId: string) => ["rss-studio-source-preview", sourceId] as const;
const bundlePreviewKey = (slug: string) => ["rss-studio-bundle-preview", slug] as const;

export function useRssStudioState(enabled = true) {
  return useQuery({
    queryKey: STUDIO_STATE_KEY,
    queryFn: rssStudioApi.getState,
    staleTime: 30_000,
    refetchInterval: 60_000,
    enabled,
  });
}

export function useStudioSourcePreview(sourceId: string | null) {
  return useQuery({
    queryKey: sourcePreviewKey(sourceId ?? ""),
    queryFn: () => rssStudioApi.getSourcePreview(sourceId!),
    enabled: Boolean(sourceId),
    staleTime: 30_000,
  });
}

export function useStudioBundlePreview(slug: string | null) {
  return useQuery({
    queryKey: bundlePreviewKey(slug ?? ""),
    queryFn: () => rssStudioApi.getBundlePreview(slug!),
    enabled: Boolean(slug),
    staleTime: 30_000,
  });
}

export function useRssStudioMutations() {
  const client = useQueryClient();

  const invalidateAll = () => {
    void client.invalidateQueries({ queryKey: STUDIO_STATE_KEY });
    void client.invalidateQueries({ queryKey: ["rss-engine-status"] });
  };

  return {
    createSource: useMutation({
      mutationFn: (input: CreateStudioSourceInput) => rssStudioApi.createSource(input),
      onSuccess: () => invalidateAll(),
    }),

    deleteSource: useMutation({
      mutationFn: (sourceId: string) => rssStudioApi.deleteSource(sourceId),
      onSuccess: (_res, sourceId) => {
        client.removeQueries({ queryKey: sourcePreviewKey(sourceId) });
        invalidateAll();
      },
    }),

    toggleSource: useMutation({
      mutationFn: (sourceId: string) => rssStudioApi.toggleSource(sourceId),
      onSuccess: () => invalidateAll(),
    }),

    createBundle: useMutation({
      mutationFn: (input: UpsertStudioBundleInput & { name: string }) =>
        rssStudioApi.createBundle(input),
      onSuccess: () => invalidateAll(),
    }),

    updateBundle: useMutation({
      mutationFn: ({ slug, data }: { slug: string; data: UpsertStudioBundleInput }) =>
        rssStudioApi.updateBundle(slug, data),
      onSuccess: (_bundle, { slug }) => {
        invalidateAll();
        void client.invalidateQueries({ queryKey: bundlePreviewKey(slug) });
      },
    }),

    deleteBundle: useMutation({
      mutationFn: (slug: string) => rssStudioApi.deleteBundle(slug),
      onSuccess: (_res, slug) => {
        client.removeQueries({ queryKey: bundlePreviewKey(slug) });
        invalidateAll();
      },
    }),

    refresh: useMutation({
      mutationFn: (input: { source_id?: string; bundle_slug?: string }) =>
        rssStudioApi.refresh(input),
      onSuccess: (_res, input) => {
        invalidateAll();
        if (input.source_id) {
          void client.invalidateQueries({ queryKey: sourcePreviewKey(input.source_id) });
        }
        if (input.bundle_slug) {
          void client.invalidateQueries({ queryKey: bundlePreviewKey(input.bundle_slug) });
        }
      },
    }),

    updateSettings: useMutation({
      mutationFn: (input: Partial<StudioSettings>) => rssStudioApi.updateSettings(input),
      onSuccess: () => invalidateAll(),
    }),
  };
}
