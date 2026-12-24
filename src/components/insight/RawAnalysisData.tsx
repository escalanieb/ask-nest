import { Database } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import type { NewsItem, NewsSnapshot, ReactionCounts } from "@/types/insight";

function commentsFromPayload(payload: Record<string, unknown>): string[] {
  const comments = payload.raw_comments;
  return Array.isArray(comments) ? comments.filter((item): item is string => typeof item === "string") : [];
}

function totalReactions(reactions?: ReactionCounts | null, explicit?: number | null) {
  if (explicit !== null && explicit !== undefined) return explicit;
  return Object.values(reactions ?? {}).reduce((sum, value) => sum + (value ?? 0), 0);
}

export function RawAnalysisData({ news, snapshots }: { news: NewsItem; snapshots: NewsSnapshot[] }) {
  const rows = snapshots.length
    ? snapshots.map((snapshot) => ({
        key: snapshot.id,
        round: snapshot.round_number,
        capturedAt: snapshot.captured_at,
        sentiment: snapshot.overall_sentiment ?? "neutral",
        positive: snapshot.positive_percentage ?? 0,
        negative: snapshot.negative_percentage ?? 0,
        neutral: snapshot.neutral_percentage ?? 0,
        risk: snapshot.risk_level ?? 1,
        platformComments: snapshot.actual_facebook_comment_count ?? 0,
        analyzedComments: snapshot.scrape_comment_count ?? 0,
        reactions: totalReactions(snapshot.reactions, snapshot.reaction_count),
        views: snapshot.view_count ?? 0,
        shares: snapshot.share_count ?? 0,
        comments: commentsFromPayload(snapshot.payload),
      }))
    : [{
        key: news.id,
        round: 1,
        capturedAt: news.updated_at,
        sentiment: news.sentiment?.overall_sentiment ?? "neutral",
        positive: Number.parseFloat(news.sentiment?.positive ?? "0") || 0,
        negative: Number.parseFloat(news.sentiment?.negative ?? "0") || 0,
        neutral: Number.parseFloat(news.sentiment?.neutral ?? "0") || 0,
        risk: Number.parseFloat(news.sentiment?.risk_level ?? "1") || 1,
        platformComments: news.actual_facebook_comment_count ?? news.comment_count ?? 0,
        analyzedComments: news.scrape_comment_count ?? news.sentiment?.analyzed_comments ?? 0,
        reactions: totalReactions(news.reactions, news.reaction_count),
        views: news.view_count ?? 0,
        shares: news.share_count ?? 0,
        comments: news.raw_comments ?? [],
      }];

  return (
    <section className="min-w-0 max-w-full space-y-3 rounded-3xl border border-border/70 bg-muted/20 p-4">
      <div>
        <h3 className="flex items-center gap-2 font-semibold"><Database className="size-4 text-primary" /> Raw analysis data</h3>
        <p className="mt-1 text-xs text-muted-foreground">Captured metrics and the comment sample analyzed during each round.</p>
      </div>
      <div role="region" aria-label="Scrollable analysis measurements" tabIndex={0} className="relative w-full min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-2xl border bg-background">
        <table className="w-full min-w-[850px] text-left text-xs">
          <thead className="border-b bg-muted/40 text-muted-foreground"><tr><th className="p-2">Round</th><th className="p-2">Captured</th><th className="p-2">Sentiment</th><th className="p-2">Positive</th><th className="p-2">Negative</th><th className="p-2">Neutral</th><th className="p-2">Risk</th><th className="p-2">Comments</th><th className="p-2">Reactions</th><th className="p-2">Views</th><th className="p-2">Shares</th></tr></thead>
          <tbody>{rows.map((row) => <tr key={row.key} className="border-b last:border-0"><td className="p-2">{row.round}</td><td className="p-2 whitespace-nowrap">{new Date(row.capturedAt).toLocaleString()}</td><td className="p-2 capitalize">{row.sentiment}</td><td className="p-2">{row.positive}%</td><td className="p-2">{row.negative}%</td><td className="p-2">{row.neutral}%</td><td className="p-2">{row.risk}/5</td><td className="p-2">{row.analyzedComments.toLocaleString()} / {row.platformComments.toLocaleString()}</td><td className="p-2">{row.reactions.toLocaleString()}</td><td className="p-2">{row.views.toLocaleString()}</td><td className="p-2">{row.shares.toLocaleString()}</td></tr>)}</tbody>
        </table>
      </div>
      <div className="space-y-2">
        {rows.map((row) => (
          <details key={`raw-comments-${row.key}`} className="rounded-2xl border bg-background p-3">
            <summary className="cursor-pointer text-sm font-medium">Round {row.round} analyzed comments <Badge variant="secondary" className="ml-2">{row.comments.length}</Badge></summary>
            {row.comments.length ? <ol className="mt-3 max-h-80 list-decimal space-y-2 overflow-y-auto pl-5 text-xs leading-5 text-muted-foreground">{row.comments.map((comment, index) => <li key={index}>{comment}</li>)}</ol> : <p className="mt-3 text-xs text-muted-foreground">Comment text was not retained for this analysis. Metrics remain available above.</p>}
          </details>
        ))}
      </div>
    </section>
  );
}
