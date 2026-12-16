import { apiFetch } from "./_fetch";

export type RssSourceKind =
  | "fb_page"
  | "fb_group"
  | "x_profile"
  | "x_search"
  | "threads_profile"
  | "threads_search"
  | "reddit_sub"
  | "web";

export interface RssFeed {
  id: number;
  name: string;
  url: string;
  category: string;
  active: boolean;
  is_shared: boolean;
  can_manage: boolean;
}

export interface RssFeedInput {
  name: string;
  url: string;
  category?: string;
  active?: boolean;
  source_kind?: RssSourceKind;
}

export interface RssEngineBundle {
  slug: string;
  name: string;
  description: string | null;
  source_count: number;
  item_count: number;
  enabled: boolean;
  xml_url: string;
}

export interface RssEngineStatus {
  poller_status: string;
  session_status: string;
  refresh_in_progress: boolean;
  last_cycle_at: string | null;
  source_count: number;
  bundle_count: number;
  bundles: RssEngineBundle[];
}

export interface RssSyncBundlesResult {
  created: number;
  existing: number;
  total: number;
}

export interface RssRefreshResult {
  status: string;
  target_count: number;
  source_ids: string[];
}

export interface RssItem {
  title: string;
  link: string;
  published: string | null;
  summary: string;
  /** Full plain text with line breaks (absent from older backends). */
  content?: string;
  /** The page or outlet that posted it, e.g. "Philippine News Agency". */
  author?: string | null;
  image: string | null;
}

export interface RssFetchResult {
  feed: Pick<RssFeed, "id" | "name" | "url">;
  items: RssItem[];
}

export const rssFeedApi = {
  list: (): Promise<RssFeed[]> => apiFetch<RssFeed[]>("/rss/feeds"),

  fetch: (id: number): Promise<RssFetchResult> => apiFetch<RssFetchResult>(`/rss/fetch?id=${id}`),

  create: (data: RssFeedInput): Promise<RssFeed> =>
    apiFetch<RssFeed>("/rss/feeds", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  update: (id: number, data: Partial<RssFeedInput>): Promise<RssFeed> =>
    apiFetch<RssFeed>(`/rss/feeds/${id}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    }),

  remove: (id: number): Promise<void> => apiFetch<void>(`/rss/feeds/${id}`, { method: "DELETE" }),

  engineStatus: (): Promise<RssEngineStatus> => apiFetch<RssEngineStatus>("/rss/engine/status"),

  syncBundles: (): Promise<RssSyncBundlesResult> =>
    apiFetch<RssSyncBundlesResult>("/rss/engine/sync-bundles", { method: "POST" }),

  refreshFeed: (id: number): Promise<RssRefreshResult> =>
    apiFetch<RssRefreshResult>(`/rss/feeds/${id}/refresh`, { method: "POST" }),
};
