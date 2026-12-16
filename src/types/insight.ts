export interface Sentiment {
  overall_sentiment: "positive" | "negative" | "neutral" | "mixed" | string;
  positive: string;
  negative: string;
  neutral: string;
  mixed: string;
  risk_level: string;
  total_comments: number;
  analyzed_comments?: number;
  report_id?: string;
  reaction_tone?: string;
  signal_alignment?: string;
  reaction_summary?: string;
  dominant_reaction?: string;
  dominant_reaction_percentage?: number;
  reaction_data_consistent?: boolean;
}

export type AnalysisType = "quick" | "comprehensive";

export interface NewsSnapshot {
  id: number;
  news_id: number;
  round_number: number;
  report_id?: string | null;
  captured_at: string;
  overall_sentiment?: string | null;
  positive_percentage?: number | null;
  negative_percentage?: number | null;
  neutral_percentage?: number | null;
  risk_level?: number | null;
  actual_facebook_comment_count?: number | null;
  scrape_comment_count?: number | null;
  reaction_count?: number | null;
  reactions?: ReactionCounts | null;
  reaction_breakdown_available?: boolean | null;
  like_count_only?: boolean | null;
  view_count?: number | null;
  share_count?: number | null;
  payload: Record<string, unknown>;
}

export interface ReactionCounts {
  like?: number;
  love?: number;
  care?: number;
  haha?: number;
  wow?: number;
  sad?: number;
  angry?: number;
}

export interface NewsItem {
  id: number;
  analysis_batch_id?: number | null;
  title: string;
  link: string;
  source?: string | null;
  sentiment: Sentiment;
  summary: string;
  main_themes: string[];
  reco_action: string;
  comment_count?: number | null;
  reaction_count?: number | null;
  view_count?: number | null;
  actual_facebook_comment_count?: number | null;
  scrape_comment_count?: number | null;
  sampling_applied?: boolean | null;
  source_type?: string | null;
  origin_type?: "manual" | "rss" | null;
  like_count?: number | null;
  like_count_only?: boolean | null;
  share_count?: number | null;
  reactions?: ReactionCounts | null;
  user_id: number | null;
  created_at: string;
  updated_at: string;
  status: "scraping" | "done" | "failed";
  analysis_type: AnalysisType;
  analysis_subject: string;
  analysis_context?: string | null;
  track_days?: number | null;
  interval_minutes?: number | null;
  monitoring_status?: "active" | "stopped" | null;
  monitoring_stopped_at?: string | null;
  tracking_started_at?: string | null;
  tracking_ends_at?: string | null;
  tracking_completed_at?: string | null;
  latest_snapshot?: NewsSnapshot | null;
  snapshot_count?: number;
}

export interface NewsPageMeta {
  current_page: number;
  from: number | null;
  last_page: number;
  per_page: number;
  to: number | null;
  total: number;
}

export interface NewsPageLinks {
  first: string | null;
  last: string | null;
  prev: string | null;
  next: string | null;
}

export interface PaginatedNewsResponse {
  data: NewsItem[];
  links?: NewsPageLinks;
  meta?: NewsPageMeta;
}

export interface AnalysisBatch {
  id: number;
  name: string;
  status: "scraping" | "done" | "failed";
  analysis_type: AnalysisType;
  analysis_subject: string;
  analysis_context?: string | null;
  track_days?: number | null;
  interval_minutes?: number | null;
  total_count: number;
  done_count: number;
  scraping_count: number;
  failed_count: number;
  active_tracking_count: number;
  report_ready: boolean;
  report_status?: "ready" | null;
  report_data?: BatchSummaryReport | null;
  report_generated_at?: string | null;
  items: NewsItem[];
  created_at: string;
  updated_at: string;
}

export interface BatchSummaryReport {
  batch_id: number;
  batch_name: string;
  generated_at: string;
  total_items: number;
  completed_items: number;
  failed_items: number;
  dominant_sentiment: string;
  average_sentiment: { positive: number; negative: number; neutral: number };
  highest_risk_level: number;
  executive_summary: string;
}

export type NewsFeedItem =
  { type: "story"; story: NewsItem } | { type: "batch"; batch: AnalysisBatch };

export interface PaginatedNewsFeedResponse {
  data: NewsFeedItem[];
  links?: NewsPageLinks;
  meta?: NewsPageMeta;
}

export interface ValidationErrorResponse {
  message: string;
  errors?: Record<string, string[]>;
}
