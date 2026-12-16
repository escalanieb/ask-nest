import { insightFetch } from "./insightApi";

export type RssAutomationMode = "quick" | "comprehensive" | "quick_then_comprehensive";

export interface RssAutomation {
  id: number;
  name: string;
  feed_url: string;
  source: string;
  enabled: boolean;
  mode: RssAutomationMode;
  analysis_subject: string;
  analysis_context: string | null;
  track_days: number | null;
  interval_minutes: number | null;
  active_tracking_count?: number;
  next_tracking_ends_at?: string | null;
  updated_at: string;
}

export interface RssAutomationInput {
  enabled: boolean;
  mode: RssAutomationMode;
  analysis_subject: string;
  analysis_context?: string | null;
  track_days?: number | null;
  interval_minutes?: number | null;
}

export interface CreateRssAutomationInput {
  name: string;
  feed_url: string;
  source: string;
}

export const rssAutomationApi = {
  list: () => insightFetch<{ data: RssAutomation[] }>("/rss-automations"),
  create: (input: CreateRssAutomationInput) =>
    insightFetch<{ data: RssAutomation }>("/rss-automations", "POST", { ...input }),
  update: (id: number, input: RssAutomationInput) =>
    insightFetch<{ data: RssAutomation }>(`/rss-automations/${id}`, "PUT", { ...input }),
  remove: (id: number) => insightFetch<void>(`/rss-automations/${id}`, "DELETE"),
};
