import { useMemo, useState } from "react";
import { BarChart3, Brain, FileDown, Loader2, Sparkles } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { rssErrorMessage } from "../../../lib/rssReader";
import {
  rssStudioApi,
  type StudioBundle,
  type StudioBundleComparisonReport,
} from "../../../services/api/rssStudioApi";

export default function BundleComparisonReportDialog({
  open,
  onOpenChange,
  bundle,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bundle?: Pick<StudioBundle, "slug" | "name">;
}) {
  const [focus, setFocus] = useState("Alan Peter Cayetano");
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<StudioBundleComparisonReport | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const maxSourcePosts = useMemo(
    () => Math.max(1, ...(report?.sources.map((source) => source.total_posts) ?? [1])),
    [report],
  );

  const generate = async () => {
    if (!focus.trim()) return;
    setLoading(true);
    setError("");
    try {
      setReport(
        await rssStudioApi.generateComparisonReport({
          focus: focus.trim(),
          days,
          bundle_slugs: bundle ? [bundle.slug] : undefined,
        }),
      );
    } catch (err) {
      setError(rssErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[calc(100vw-2rem)] max-w-none overflow-x-hidden sm:max-w-[min(72rem,calc(100vw-3rem))] print:max-h-none print:max-w-none print:overflow-visible">
        <DialogHeader className="print:hidden">
          <DialogTitle className="flex items-center gap-2">
            <BarChart3 className="size-5" />{" "}
            {bundle ? `${bundle.name} report` : "Starred bundle comparison"}
          </DialogTitle>
          <DialogDescription>
            {bundle
              ? `Analyze which sources in ${bundle.name} post positively, negatively, or neutrally about the focus.`
              : "Compare posting activity and use AI to gauge each source’s tone toward the analysis focus."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 md:grid-cols-[minmax(0,1fr)_180px] xl:grid-cols-[minmax(0,1fr)_180px_auto] print:hidden">
          <div className="min-w-0">
            <Label htmlFor="report-focus">Analysis focus</Label>
            <Input
              id="report-focus"
              value={focus}
              onChange={(event) => setFocus(event.target.value)}
            />
          </div>
          <div className="min-w-0">
            <Label htmlFor="report-period">Period</Label>
            <select
              id="report-period"
              value={days}
              onChange={(event) => setDays(Number(event.target.value))}
              className="h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
            >
              <option value={7}>Last 7 days</option>
              <option value={30}>Last 30 days</option>
              <option value={90}>Last 90 days</option>
              <option value={365}>Last year</option>
            </select>
          </div>
          <Button
            className="w-full self-end whitespace-nowrap md:col-span-2 xl:col-span-1 xl:w-auto"
            onClick={() => void generate()}
            disabled={loading || !focus.trim()}
          >
            {loading ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <Sparkles className="mr-2 size-4" />
            )}
            Generate report
          </Button>
        </div>

        {error && (
          <p className="rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
            {error}
          </p>
        )}

        {!report && !loading && (
          <div className="rounded-2xl border border-dashed border-slate-200 py-16 text-center text-sm text-slate-400">
            {bundle
              ? `Generate a source and tone report for ${bundle.name}.`
              : "Generate a report to compare all currently starred bundles."}
          </div>
        )}

        {report && (
          <article className="space-y-6" id="starred-bundle-report">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold tracking-widest text-slate-400 uppercase">
                  Media monitoring report
                </p>
                <h2 className="mt-1 text-2xl font-bold text-slate-950">
                  {bundle ? bundle.name : "Starred Bundle Comparison"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Focus: {report.focus} · {report.period.from} to {report.period.to}
                </p>
              </div>
              <Button variant="outline" onClick={() => window.print()} className="print:hidden">
                <FileDown className="mr-2 size-4" /> Save as PDF
              </Button>
            </header>

            <div className="grid gap-3 sm:grid-cols-3">
              <Metric label="Posts analyzed" value={report.totals.posts} />
              <Metric label="Media sources" value={report.totals.sources} />
              <Metric label="Starred bundles" value={report.totals.bundles} />
            </div>

            <section>
              <h3 className="mb-1 text-sm font-semibold text-slate-900">
                Individual bundle analysis
              </h3>
              <p className="mb-3 text-xs text-slate-500">
                Separate findings for Positive, Negative, and Neutral Media.
              </p>
              <div className="grid gap-4 lg:grid-cols-3">
                {report.bundles.map((bundle) => (
                  <BundleAnalysisCard key={bundle.slug} bundle={bundle} />
                ))}
              </div>
            </section>

            <section>
              <div className="mb-3 flex items-center gap-2">
                <Brain className="size-4 text-violet-600" />
                <h3 className="text-sm font-semibold text-slate-900">AI executive summary</h3>
                {!report.ai.available && (
                  <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] text-amber-700">
                    Fallback data
                  </span>
                )}
              </div>
              <div className="rounded-2xl border border-violet-100 bg-violet-50/50 p-4">
                <p className="text-sm leading-6 text-slate-700">{report.ai.summary}</p>
                {report.ai.insights.length > 0 && (
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-slate-600">
                    {report.ai.insights.map((insight, index) => (
                      <li key={index}>{insight}</li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            <section>
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                Who posted the most—and with what tone?
              </h3>
              <div className="overflow-hidden rounded-2xl border border-slate-200">
                <div className="max-h-[430px] overflow-y-auto print:max-h-none print:overflow-visible">
                  {report.sources.map((source, index) => {
                    const total = Math.max(1, source.total_posts);
                    return (
                      <div
                        key={`${source.id}-${source.name}`}
                        className="border-b border-slate-100 p-3 last:border-b-0"
                      >
                        <div className="flex items-center justify-between gap-3 text-sm">
                          <span className="min-w-0 truncate font-medium text-slate-800">
                            {index + 1}. {source.name}
                          </span>
                          <span className="shrink-0 font-semibold tabular-nums">
                            {source.total_posts} posts
                          </span>
                        </div>
                        <div
                          className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
                          style={{
                            width: `${Math.max(16, (source.total_posts / maxSourcePosts) * 100)}%`,
                          }}
                        >
                          <div className="flex h-full w-full">
                            <span
                              className="bg-emerald-500"
                              style={{ width: `${(source.positive / total) * 100}%` }}
                            />
                            <span
                              className="bg-rose-500"
                              style={{ width: `${(source.negative / total) * 100}%` }}
                            />
                            <span
                              className="bg-slate-400"
                              style={{ width: `${(source.neutral / total) * 100}%` }}
                            />
                          </div>
                        </div>
                        <div className="mt-1 flex gap-3 text-[11px] text-slate-500">
                          <span className="text-emerald-700">Positive {source.positive}</span>
                          <span className="text-rose-700">Negative {source.negative}</span>
                          <span>Neutral {source.neutral}</span>
                          <span className="ml-auto capitalize">
                            Dominant: {source.dominant_tone}
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </section>

            <section>
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                Coverage and tone over time
              </h3>
              <TimelineChart rows={report.timeline} />
            </section>

            <p className="text-[11px] text-slate-400">
              Generated {new Date(report.generated_at).toLocaleString()}. Tone is AI-classified
              toward the selected focus; activity counts come directly from feed data.
            </p>
          </article>
        )}
      </DialogContent>
    </Dialog>
  );
}

function Metric({ label, value }: { label: string; value: number }) {
  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-4">
      <p className="text-xs font-medium text-slate-500">{label}</p>
      <p className="mt-1 text-3xl font-bold tabular-nums text-slate-950">{value}</p>
    </div>
  );
}

function BundleAnalysisCard({
  bundle,
}: {
  bundle: StudioBundleComparisonReport["bundles"][number];
}) {
  const total = Math.max(1, bundle.post_count);
  const toneStyles = {
    positive: "border-emerald-200 bg-emerald-50 text-emerald-700",
    negative: "border-rose-200 bg-rose-50 text-rose-700",
    neutral: "border-slate-200 bg-slate-100 text-slate-700",
    mixed: "border-amber-200 bg-amber-50 text-amber-700",
  } as const;

  return (
    <article className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="truncate text-sm font-semibold text-slate-900">{bundle.name}</h4>
          <p className="mt-1 text-xs text-slate-500">
            {bundle.post_count} posts · {bundle.source_count} sources
          </p>
        </div>
        <span
          className={`shrink-0 rounded-full border px-2 py-1 text-[10px] font-semibold capitalize ${toneStyles[bundle.dominant_tone]}`}
        >
          {bundle.dominant_tone}
        </span>
      </div>

      <div className="mt-4 flex h-3 overflow-hidden rounded-full bg-slate-100">
        <span className="bg-emerald-500" style={{ width: `${(bundle.positive / total) * 100}%` }} />
        <span className="bg-rose-500" style={{ width: `${(bundle.negative / total) * 100}%` }} />
        <span className="bg-slate-400" style={{ width: `${(bundle.neutral / total) * 100}%` }} />
      </div>
      <div className="mt-2 grid grid-cols-3 gap-2 text-center text-[11px]">
        <div className="rounded-lg bg-emerald-50 px-2 py-1.5 text-emerald-700">
          <strong className="block text-sm">{bundle.positive}</strong>Positive
        </div>
        <div className="rounded-lg bg-rose-50 px-2 py-1.5 text-rose-700">
          <strong className="block text-sm">{bundle.negative}</strong>Negative
        </div>
        <div className="rounded-lg bg-slate-100 px-2 py-1.5 text-slate-600">
          <strong className="block text-sm">{bundle.neutral}</strong>Neutral
        </div>
      </div>

      <div className="mt-4 flex-1 rounded-xl bg-slate-50 p-3">
        <p className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
          AI analysis
        </p>
        <p className="mt-1.5 text-xs leading-5 text-slate-700">{bundle.summary}</p>
      </div>

      <p className="mt-3 truncate text-xs text-slate-500" title={bundle.top_source ?? undefined}>
        Most active: <strong className="text-slate-700">{bundle.top_source ?? "No source"}</strong>
        {bundle.top_source ? ` (${bundle.top_source_posts})` : ""}
      </p>
    </article>
  );
}

function TimelineChart({ rows }: { rows: StudioBundleComparisonReport["timeline"] }) {
  const visible = rows.filter((row) => row.date !== "Unknown").slice(-30);
  const max = Math.max(1, ...visible.map((row) => row.total));

  if (visible.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-slate-200 py-8 text-center text-sm text-slate-400">
        No dated posts are available for this period.
      </p>
    );
  }

  return (
    <div className="rounded-2xl border border-slate-200 p-4">
      <div className="flex h-44 items-end gap-1.5" aria-label="Daily coverage chart">
        {visible.map((row) => {
          const height = Math.max(8, (row.total / max) * 100);
          return (
            <div
              key={row.date}
              className="group relative flex min-w-0 flex-1 flex-col justify-end"
              title={`${row.date}: ${row.total} posts (${row.positive} positive, ${row.negative} negative, ${row.neutral} neutral)`}
            >
              <div
                className="flex w-full flex-col-reverse overflow-hidden rounded-t-sm"
                style={{ height: `${height}%` }}
              >
                <span className="bg-emerald-500" style={{ flex: row.positive }} />
                <span className="bg-rose-500" style={{ flex: row.negative }} />
                <span className="bg-slate-400" style={{ flex: row.neutral }} />
              </div>
              <span className="mt-1 truncate text-center text-[8px] text-slate-400">
                {row.date.slice(5)}
              </span>
            </div>
          );
        })}
      </div>
      <div className="mt-3 flex flex-wrap justify-center gap-4 text-[11px] text-slate-500">
        <span>
          <i className="mr-1 inline-block size-2 rounded-full bg-emerald-500" />
          Positive
        </span>
        <span>
          <i className="mr-1 inline-block size-2 rounded-full bg-rose-500" />
          Negative
        </span>
        <span>
          <i className="mr-1 inline-block size-2 rounded-full bg-slate-400" />
          Neutral
        </span>
      </div>
    </div>
  );
}
