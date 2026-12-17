import { BarChart3, Copy, Download, ExternalLink, FileText } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { AnalysisBatch, BatchSummaryReport, ReactionCounts } from "@/types/insight";
import { batchTextReport, copyReportText } from "@/lib/copyReadyReport";

const reactionLabels: Array<[keyof ReactionCounts, string, string]> = [
  ["like", "Like", "bg-blue-500"],
  ["love", "Love", "bg-rose-500"],
  ["care", "Care", "bg-amber-500"],
  ["haha", "Haha", "bg-yellow-500"],
  ["wow", "Wow", "bg-violet-500"],
  ["sad", "Sad", "bg-slate-500"],
  ["angry", "Angry", "bg-red-600"],
];

function number(value: number | null | undefined) {
  return new Intl.NumberFormat("en").format(value ?? 0);
}

export function BatchReportDialog({
  batch,
  report,
  loading,
  open,
  onOpenChange,
  onDownload,
  title,
}: {
  batch: AnalysisBatch | null;
  report?: BatchSummaryReport | null;
  loading: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDownload: () => void;
  title?: string;
}) {
  const rawTotals = report?.raw_totals ?? {
    platform_comments: 0,
    analyzed_comments: 0,
    stored_comments: 0,
    reactions: 0,
    views: 0,
    shares: 0,
  };
  const reactionTotals = report?.reaction_totals ?? {};
  const links = report?.links ?? [];
  const maximumReaction = Math.max(...reactionLabels.map(([key]) => reactionTotals[key] ?? 0), 1);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[92vh] overflow-y-auto p-6 sm:max-w-6xl">
        <DialogHeader className="pr-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <DialogTitle>{title ?? batch?.name ?? "Batch report"}</DialogTitle>
              <DialogDescription className="mt-1">
                Consolidated analysis, visual trends, and source-level raw data.
              </DialogDescription>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                disabled={!report}
                onClick={() => {
                  if (!report) return;
                  void copyReportText(batchTextReport(report))
                    .then(() => toast.success("Text report copied"))
                    .catch(() => toast.error("Could not copy the text report"));
                }}
              >
                <Copy className="size-4" /> Copy text report
              </Button>
              <Button type="button" variant="outline" disabled={!report} onClick={onDownload}>
                <Download className="size-4" /> Download PDF
              </Button>
            </div>
          </div>
        </DialogHeader>

        {loading ? (
          <div className="flex min-h-72 items-center justify-center text-sm text-muted-foreground">
            Loading report…
          </div>
        ) : !report ? (
          <div className="rounded-2xl border border-dashed p-8 text-center text-sm text-muted-foreground">
            This report could not be loaded.
          </div>
        ) : (
          <div className="space-y-7">
            <section className="rounded-3xl border border-border/70 bg-muted/20 p-5">
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="secondary">{report.completed_items} completed</Badge>
                <Badge variant="outline">{report.failed_items} failed</Badge>
                <Badge variant="outline">Highest risk {report.highest_risk_level}/5</Badge>
                {report.analysis_subject ? <Badge>{report.analysis_subject}</Badge> : null}
              </div>
              <p className="mt-4 max-w-4xl text-sm leading-6 text-foreground/90">
                {report.executive_summary}
              </p>
            </section>

            <section className="space-y-4">
              <div>
                <h3 className="flex items-center gap-2 font-semibold">
                  <BarChart3 className="size-4 text-primary" /> Overall analysis
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Arithmetic average across completed links.
                </p>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                {(
                  [
                    ["Positive", report.average_sentiment.positive, "text-emerald-700"],
                    ["Negative", report.average_sentiment.negative, "text-rose-700"],
                    ["Neutral", report.average_sentiment.neutral, "text-slate-700"],
                  ] as const
                ).map(([label, value, color]) => (
                  <div key={label} className="rounded-2xl border p-4">
                    <p className="text-xs text-muted-foreground">{label}</p>
                    <p className={`mt-1 text-2xl font-semibold ${color}`}>{value}%</p>
                  </div>
                ))}
              </div>
              <div
                className="flex h-5 overflow-hidden rounded-full bg-muted"
                aria-label="Aggregate sentiment distribution"
              >
                <div
                  className="bg-emerald-500"
                  style={{ width: `${report.average_sentiment.positive}%` }}
                  title={`Positive ${report.average_sentiment.positive}%`}
                />
                <div
                  className="bg-rose-500"
                  style={{ width: `${report.average_sentiment.negative}%` }}
                  title={`Negative ${report.average_sentiment.negative}%`}
                />
                <div
                  className="bg-slate-500"
                  style={{ width: `${report.average_sentiment.neutral}%` }}
                  title={`Neutral ${report.average_sentiment.neutral}%`}
                />
              </div>
            </section>

            {(report.round_trends?.length ?? 0) > 1 ? (
              <section className="space-y-3 rounded-3xl border border-border/70 p-5">
                <div>
                  <h3 className="font-semibold">Overall round trends</h3>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Average sentiment across links plus total engagement captured in each round.
                  </p>
                </div>
                {report.round_trends?.map((round) => (
                  <div
                    key={round.round_number}
                    className="grid gap-2 rounded-2xl bg-muted/30 p-3 lg:grid-cols-[80px_1fr_auto] lg:items-center"
                  >
                    <div>
                      <p className="text-sm font-semibold">Round {round.round_number}</p>
                      <p className="text-[11px] text-muted-foreground">{round.link_count} links</p>
                    </div>
                    <div>
                      <div className="flex h-4 overflow-hidden rounded-full bg-muted">
                        <div
                          className="bg-emerald-500"
                          style={{ width: `${round.positive}%` }}
                          title={`Positive ${round.positive}%`}
                        />
                        <div
                          className="bg-rose-500"
                          style={{ width: `${round.negative}%` }}
                          title={`Negative ${round.negative}%`}
                        />
                        <div
                          className="bg-slate-500"
                          style={{ width: `${round.neutral}%` }}
                          title={`Neutral ${round.neutral}%`}
                        />
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {round.positive}% positive · {round.negative}% negative · {round.neutral}%
                        neutral
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2 text-[11px] text-muted-foreground lg:justify-end">
                      <Badge variant="outline">Risk {round.risk_level}/5</Badge>
                      <Badge variant="outline">{number(round.analyzed_comments)} comments</Badge>
                      <Badge variant="outline">{number(round.reaction_count)} reactions</Badge>
                    </div>
                  </div>
                ))}
              </section>
            ) : null}

            <section className="grid gap-3 sm:grid-cols-3 lg:grid-cols-6">
              {(
                [
                  ["Platform comments", rawTotals.platform_comments],
                  ["Analyzed comments", rawTotals.analyzed_comments],
                  ["Stored comments", rawTotals.stored_comments],
                  ["Reactions", rawTotals.reactions],
                  ["Views", rawTotals.views],
                  ["Shares", rawTotals.shares],
                ] as const
              ).map(([label, value]) => (
                <div key={label} className="rounded-2xl border p-3">
                  <p className="text-[11px] text-muted-foreground">{label}</p>
                  <p className="mt-1 text-lg font-semibold tabular-nums">{number(value)}</p>
                </div>
              ))}
            </section>

            <section className="space-y-3 rounded-3xl border border-border/70 p-5">
              <h3 className="font-semibold">Overall reaction mix</h3>
              {reactionLabels.map(([key, label, color]) => {
                const value = reactionTotals[key] ?? 0;
                return (
                  <div
                    key={key}
                    className="grid grid-cols-[70px_1fr_80px] items-center gap-3 text-xs"
                  >
                    <span>{label}</span>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full ${color}`}
                        style={{ width: `${(value / maximumReaction) * 100}%` }}
                      />
                    </div>
                    <span className="text-right tabular-nums text-muted-foreground">
                      {number(value)}
                    </span>
                  </div>
                );
              })}
            </section>

            <section className="space-y-3">
              <div>
                <h3 className="flex items-center gap-2 font-semibold">
                  <FileText className="size-4 text-primary" /> Raw data by link
                </h3>
                <p className="mt-1 text-xs text-muted-foreground">
                  Expand a link to inspect every stored round and analyzed comment sample.
                </p>
              </div>
              {links.map((link) => (
                <details
                  key={link.id}
                  className="group rounded-2xl border border-border/70 bg-background p-4"
                >
                  <summary className="cursor-pointer list-none">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <p className="font-medium leading-6">{link.title}</p>
                        <p className="mt-1 truncate text-xs text-muted-foreground">{link.link}</p>
                      </div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant="outline" className="capitalize">
                          {link.overall_sentiment}
                        </Badge>
                        <Badge variant="outline">Risk {link.risk_level}/5</Badge>
                        <Badge variant="secondary">
                          {link.rounds.length} round{link.rounds.length === 1 ? "" : "s"}
                        </Badge>
                        <Badge variant="secondary">
                          {link.stored_comment_count} stored comments
                        </Badge>
                      </div>
                    </div>
                  </summary>
                  <div className="mt-4 space-y-4 border-t pt-4">
                    <a
                      href={link.link}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                    >
                      <ExternalLink className="size-3" /> Open source
                    </a>
                    <div className="overflow-x-auto">
                      <table className="w-full min-w-[820px] text-left text-xs">
                        <thead className="border-b text-muted-foreground">
                          <tr>
                            <th className="p-2">Round</th>
                            <th className="p-2">Captured</th>
                            <th className="p-2">Sentiment</th>
                            <th className="p-2">Positive</th>
                            <th className="p-2">Negative</th>
                            <th className="p-2">Neutral</th>
                            <th className="p-2">Risk</th>
                            <th className="p-2">Comments</th>
                            <th className="p-2">Reactions</th>
                            <th className="p-2">Views</th>
                            <th className="p-2">Shares</th>
                          </tr>
                        </thead>
                        <tbody>
                          {link.rounds.map((round) => (
                            <tr key={round.round_number} className="border-b last:border-0">
                              <td className="p-2">{round.round_number}</td>
                              <td className="p-2 whitespace-nowrap">
                                {round.captured_at
                                  ? new Date(round.captured_at).toLocaleString()
                                  : "—"}
                              </td>
                              <td className="p-2 capitalize">{round.overall_sentiment}</td>
                              <td className="p-2">{round.positive}%</td>
                              <td className="p-2">{round.negative}%</td>
                              <td className="p-2">{round.neutral}%</td>
                              <td className="p-2">{round.risk_level}/5</td>
                              <td className="p-2">
                                {number(round.analyzed_comments)} /{" "}
                                {number(round.platform_comments)}
                              </td>
                              <td className="p-2">{number(round.reaction_count)}</td>
                              <td className="p-2">{number(round.views)}</td>
                              <td className="p-2">{number(round.shares)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    {link.rounds.map((round) => (
                      <details
                        key={`comments-${round.round_number}`}
                        className="rounded-xl bg-muted/30 p-3"
                      >
                        <summary className="cursor-pointer text-sm font-medium">
                          Round {round.round_number} comments ({round.comments.length})
                        </summary>
                        {round.comments.length ? (
                          <ol className="mt-3 max-h-80 list-decimal space-y-2 overflow-y-auto pl-5 text-xs leading-5 text-muted-foreground">
                            {round.comments.map((comment, index) => (
                              <li key={index}>{comment}</li>
                            ))}
                          </ol>
                        ) : (
                          <p className="mt-3 text-xs text-muted-foreground">
                            Comment text was not retained for this analysis round.
                          </p>
                        )}
                      </details>
                    ))}
                  </div>
                </details>
              ))}
            </section>
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
