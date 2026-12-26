import { apiFetch, apiRequest } from "./_fetch";
import { downloadDatasetFile } from "./datasetApi";

export type StudioSourceKind =
  | "fb_page"
  | "fb_group"
  | "fb_search"
  | "x_profile"
  | "x_search"
  | "threads_profile"
  | "threads_search"
  | "reddit_sub"
  | "web";

export type StudioFilterField = "title" | "description" | "link" | "image_url";

export interface StudioSourceBundleRef {
  slug: string;
  name: string;
}

export interface StudioSource {
  id: string;
  name: string;
  url: string;
  kind: StudioSourceKind;
  enabled: boolean;
  auth_required?: boolean;
  last_fetched_at: string | null;
  last_status: string;
  last_error: string | null;
  item_count: number;
  xml_url: string;
  bundles: StudioSourceBundleRef[];
}

export interface StudioBundle {
  slug: string;
  name: string;
  description: string;
  source_ids: string[];
  whitelist: string[];
  blacklist: string[];
  whitelist_fields: StudioFilterField[];
  blacklist_fields: StudioFilterField[];
  dedup_titles: boolean;
  dedup_descriptions: boolean;
  hide_no_image: boolean;
  hide_no_description: boolean;
  clean_title: boolean;
  starred: boolean;
  max_age_hours: number;
  max_items: number;
  enabled: boolean;
  item_count?: number;
  xml_url: string;
}

export interface StudioSettings {
  enabled: boolean;
  poll_interval_minutes: number;
  concurrency: number;
  per_source_limit: number;
}

export interface StudioState {
  sources: StudioSource[];
  bundles: StudioBundle[];
  settings: StudioSettings;
  poller_status: string;
  refresh_in_progress: boolean;
  session_status: string;
  last_cycle_at: string | null;
}

export interface StudioPreviewItem {
  id?: string;
  source_id?: string;
  source_name?: string;
  title: string;
  description?: string;
  link: string;
  author?: string;
  image_url?: string;
  pub_date?: string | null;
  fetched_at?: string | null;
}

export interface StudioSourcePreview {
  source: StudioSource;
  items: StudioPreviewItem[];
}

export interface StudioBundlePreview {
  slug: string;
  items: StudioPreviewItem[];
}

/** Sums over the posts whose numbers were collected; `collected` can be below `posts`. */
export interface StudioEngagement {
  posts: number;
  collected: number;
  reactions: number;
  comments: number;
  shares: number;
}

export type StudioReaction = "like" | "love" | "care" | "haha" | "wow" | "sad" | "anger";

export interface StudioReportPost {
  id: number;
  source_name: string;
  title: string;
  link: string;
  type: "post" | "reel";
  tone: "positive" | "negative" | "neutral" | null;
  bundles: string[];
  published_at: string | null;
  /** Null means not collected or not available, never zero. */
  reactions: number | null;
  comments: number | null;
  shares: number | null;
  reaction_breakdown: Record<StudioReaction, number | null> | null;
  collected_at: string | null;
}

export type StudioReportPostSort = "published_at" | "reactions" | "comments" | "shares";

export interface StudioBundleComparisonReport {
  generated_at: string;
  focus: string;
  period: { days: number; from: string; to: string };
  /** The dates the posts really span, often shorter than the requested period. */
  coverage?: { from: string; to: string } | null;
  totals: { posts: number; sources: number; bundles: number; engagement?: StudioEngagement };
  top_posts?: StudioReportPost[];
  bundles: Array<{
    slug: string;
    name: string;
    post_count: number;
    source_count: number;
    positive: number;
    negative: number;
    neutral: number;
    unanalyzed?: number;
    engagement?: StudioEngagement;
    dominant_tone: "positive" | "negative" | "neutral" | "mixed";
    top_source: string | null;
    top_source_posts: number;
    summary: string;
  }>;
  sources: Array<{
    id: string;
    name: string;
    total_posts: number;
    positive: number;
    negative: number;
    neutral: number;
    unanalyzed?: number;
    engagement?: StudioEngagement;
    dominant_tone: "positive" | "negative" | "neutral" | "mixed";
  }>;
  timeline_unit?: "hour" | "day";
  timeline: Array<{
    date: string;
    total: number;
    positive: number;
    negative: number;
    neutral: number;
    unanalyzed?: number;
  }>;
  ai: { available: boolean; summary: string; insights: string[]; classified_posts: number };
}

export interface StudioBundleComparisonJob {
  id: string;
  status: "queued" | "processing" | "completed" | "failed";
  report?: StudioBundleComparisonReport | null;
  error?: string | null;
}

export interface CreateStudioSourceInput {
  name: string;
  url: string;
  kind?: StudioSourceKind;
  enabled?: boolean;
  refresh?: boolean;
}

export interface UpsertStudioBundleInput {
  slug?: string;
  name?: string;
  description?: string;
  source_ids?: string[];
  whitelist?: string[];
  blacklist?: string[];
  whitelist_fields?: StudioFilterField[];
  blacklist_fields?: StudioFilterField[];
  dedup_titles?: boolean;
  dedup_descriptions?: boolean;
  hide_no_image?: boolean;
  hide_no_description?: boolean;
  clean_title?: boolean;
  starred?: boolean;
  max_age_hours?: number;
  max_items?: number;
  enabled?: boolean;
}

export const rssStudioApi = {
  getState: (): Promise<StudioState> => apiFetch<StudioState>("/rss/studio/state"),

  getSourcePreview: (sourceId: string): Promise<StudioSourcePreview> =>
    apiFetch<StudioSourcePreview>(`/rss/studio/sources/${encodeURIComponent(sourceId)}/preview`),

  getBundlePreview: (slug: string): Promise<StudioBundlePreview> =>
    apiFetch<StudioBundlePreview>(`/rss/studio/bundles/${encodeURIComponent(slug)}/preview`),

  startComparisonReport: (input: {
    focus: string;
    days: number;
    bundle_slugs?: string[];
  }): Promise<StudioBundleComparisonJob> =>
    apiFetch<StudioBundleComparisonJob>("/rss/studio/reports/comparison", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),

  getComparisonReport: (reportId: string): Promise<StudioBundleComparisonJob> =>
    apiFetch<StudioBundleComparisonJob>(
      `/rss/studio/reports/comparison/${encodeURIComponent(reportId)}`,
    ),

  getReportPosts: (
    reportId: string,
    sort: StudioReportPostSort,
    page: number,
  ): Promise<{ data: StudioReportPost[]; page: number; last_page: number; total: number }> =>
    apiFetch(
      `/rss/studio/reports/comparison/${encodeURIComponent(reportId)}/posts?${new URLSearchParams({ sort, page: String(page) })}`,
    ),

  downloadComparisonReportPdf: async (reportId: string): Promise<Blob> => {
    const response = await apiRequest(
      `/rss/studio/reports/comparison/${encodeURIComponent(reportId)}.pdf`,
      { headers: { Accept: "application/pdf" } },
    );
    if (!response.ok) throw new Error(`PDF export failed (${response.status}).`);
    return response.blob();
  },

  downloadReportExcel: (reportId: string): Promise<void> =>
    downloadDatasetFile(
      `/rss/studio/reports/comparison/${encodeURIComponent(reportId)}/export`,
      "rss-posts.xlsx",
    ),

  createSource: (input: CreateStudioSourceInput): Promise<StudioSource> =>
    apiFetch<StudioSource>("/rss/studio/sources", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),

  deleteSource: (sourceId: string): Promise<{ deleted: string }> =>
    apiFetch<{ deleted: string }>(`/rss/studio/sources/${encodeURIComponent(sourceId)}`, {
      method: "DELETE",
    }),

  toggleSource: (sourceId: string): Promise<StudioSource> =>
    apiFetch<StudioSource>(`/rss/studio/sources/${encodeURIComponent(sourceId)}/toggle`, {
      method: "POST",
    }),

  createBundle: (input: UpsertStudioBundleInput & { name: string }): Promise<StudioBundle> =>
    apiFetch<StudioBundle>("/rss/studio/bundles", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),

  updateBundle: (slug: string, input: UpsertStudioBundleInput): Promise<StudioBundle> =>
    apiFetch<StudioBundle>(`/rss/studio/bundles/${encodeURIComponent(slug)}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),

  deleteBundle: (slug: string): Promise<{ deleted: string }> =>
    apiFetch<{ deleted: string }>(`/rss/studio/bundles/${encodeURIComponent(slug)}`, {
      method: "DELETE",
    }),

  refresh: (input: {
    source_id?: string;
    bundle_slug?: string;
  }): Promise<{
    status: string;
    target_count: number;
    source_ids: string[];
  }> =>
    apiFetch("/rss/studio/refresh", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),

  updateSettings: (input: Partial<StudioSettings>): Promise<StudioSettings> =>
    apiFetch<StudioSettings>("/rss/studio/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
};
