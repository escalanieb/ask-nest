import { insightFetch } from "./insightApi";

export type RssAutomationMode = "quick" | "comprehensive" | "quick_then_comprehensive";

export interface RssAutomation {
  id: number;
  name: string;
  feed_url: string;
  source: string;
  enabled: boolean;
  mode: RssAutomationMode;
  track_days: number | null;
  interval_minutes: number | null;
  updated_at: string;
}

export interface RssAutomationInput {
  enabled: boolean;
  mode: RssAutomationMode;
  track_days?: number | null;
  interval_minutes?: number | null;
}

export const rssAutomationApi = {
  list: () => insightFetch<{ data: RssAutomation[] }>("/rss-automations"),
  update: (id: number, input: RssAutomationInput) =>
    insightFetch<{ data: RssAutomation }>(`/rss-automations/${id}`, "PUT", { ...input }),
};
