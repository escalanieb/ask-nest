import { useEffect, useMemo, useRef, useState } from "react";
import { BarChart3, Brain, FileDown, Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";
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
import { bundleCoverage, bundleTextReport } from "../../../lib/copyReadyReport";
import { CopyTextReportControl } from "../../CopyTextReportControl";
import { EngagementSection, ReportPostsTable } from "./BundleReportPosts";
import {
  rssStudioApi,
  type StudioBundle,
  type StudioBundleComparisonReport,
} from "../../../services/api/rssStudioApi";

export default function BundleComparisonReportDialog({
  open,
  onOpenChange,
  bundle,
  bundles = [],
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  bundle?: Pick<StudioBundle, "slug" | "name">;
  bundles?: Pick<StudioBundle, "slug" | "name">[];
}) {
  const [focus, setFocus] = useState("Alan Peter Cayetano");
  const [days, setDays] = useState(30);
  const [report, setReport] = useState<StudioBundleComparisonReport | null>(null);
  const [reportId, setReportId] = useState("");
  const [loading, setLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [generationStatus, setGenerationStatus] = useState<"queued" | "processing">("queued");
  const [error, setError] = useState("");
  const [selectedBundleSlugs, setSelectedBundleSlugs] = useState<string[]>([]);
  const generationRef = useRef(0);

  useEffect(() => {
    generationRef.current += 1;
  }, [bundle?.slug, open]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      generationRef.current += 1;
      setLoading(false);
      setError("");
      setReport(null);
      if (!bundle) setSelectedBundleSlugs([]);
    }
    onOpenChange(nextOpen);
  };

  const comparisonReady = bundle !== undefined || selectedBundleSlugs.length >= 2;

  const maxSourcePosts = useMemo(
    () => Math.max(1, ...(report?.sources.map((source) => source.total_posts) ?? [1])),
    [report],
  );

  const generate = async () => {
    if (!focus.trim()) return;
    const generation = ++generationRef.current;
    setLoading(true);
    setGenerationStatus("queued");
    setError("");
    setReport(null);
    try {
      const job = await rssStudioApi.startComparisonReport({
        focus: focus.trim(),
        days,
        bundle_slugs: bundle ? [bundle.slug] : selectedBundleSlugs,
      });

      for (let attempt = 0; attempt < 60; attempt += 1) {
        if (generationRef.current !== generation) return;
        if (attempt > 0) await new Promise((resolve) => window.setTimeout(resolve, 5000));
        if (generationRef.current !== generation) return;

        const status = await rssStudioApi.getComparisonReport(job.id);
        if (status.status === "completed" && status.report) {
          setReportId(job.id);
          setReport(status.report);
          return;
        }
        if (status.status === "failed") {
          throw new Error(status.error || "The report could not be generated. Please try again.");
        }
        setGenerationStatus(status.status === "processing" ? "processing" : "queued");
      }

      throw new Error("The report is taking longer than expected. Please try again shortly.");
    } catch (err) {
      if (generationRef.current === generation) setError(rssErrorMessage(err));
    } finally {
      if (generationRef.current === generation) setLoading(false);
    }
  };

  const printReport = () => {
    const printingClass = "printing-bundle-report";
    const cleanup = () => document.body.classList.remove(printingClass);
    document.body.classList.add(printingClass);
    window.addEventListener("afterprint", cleanup, { once: true });
    window.print();
  };

  const savePdf = async () => {
    if (!reportId || pdfLoading) return;
    setPdfLoading(true);
    try {
      const blob = await rssStudioApi.downloadComparisonReportPdf(reportId);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `rss-bundle-report-${new Date().toISOString().slice(0, 10)}.pdf`;
      link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      toast.info(
        "PDF export is unavailable right now, so the browser print dialog was used instead.",
      );
      printReport();
    } finally {
      setPdfLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="bundle-report-dialog w-[calc(100vw-2rem)] max-w-none overflow-x-hidden sm:max-w-[min(72rem,calc(100vw-3rem))] print:max-h-none print:max-w-none print:overflow-visible">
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

        <div className="grid min-w-0 gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-3 sm:p-4 md:grid-cols-[minmax(0,1fr)_180px] xl:grid-cols-[minmax(0,1fr)_180px_auto] print:hidden">
          {!bundle && (
            <fieldset className="min-w-0 md:col-span-2 xl:col-span-3">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <legend className="text-sm font-medium text-slate-900">Bundles to compare</legend>
                  <p className="text-xs text-slate-500">Select at least two starred bundles.</p>
                </div>
                <div className="flex items-center gap-2 text-xs">
                  <button
                    type="button"
                    className="font-medium text-slate-600 hover:text-slate-950"
                    onClick={() => setSelectedBundleSlugs(bundles.map((item) => item.slug))}
                  >
                    Select all
                  </button>
                  <span className="text-slate-300">|</span>
                  <button
                    type="button"
                    className="font-medium text-slate-600 hover:text-slate-950"
                    onClick={() => setSelectedBundleSlugs([])}
                  >
                    Clear
                  </button>
                </div>
              </div>
              <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                {bundles.map((item) => {
                  const checked = selectedBundleSlugs.includes(item.slug);
                  return (
                    <label
                      key={item.slug}
                      className={`flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2.5 text-sm transition ${
                        checked
                          ? "border-slate-900 bg-white text-slate-950 shadow-sm"
                          : "border-slate-200 bg-white/60 text-slate-600 hover:border-slate-300"
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={(event) =>
                          setSelectedBundleSlugs((current) =>
                            event.target.checked
                              ? [...current, item.slug]
                              : current.filter((slug) => slug !== item.slug),
                          )
                        }
                        className="size-4 accent-slate-900"
                      />
                      <span className="min-w-0 truncate font-medium">{item.name}</span>
                    </label>
                  );
                })}
              </div>
            </fieldset>
          )}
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
            disabled={loading || !focus.trim() || !comparisonReady}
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

        {loading && (
          <div className="flex flex-col items-center justify-center gap-3 rounded-2xl border border-dashed border-slate-200 py-16 text-center">
            <Loader2 className="size-6 animate-spin text-emerald-500" />
            <div>
              <p className="text-sm font-medium text-slate-700">
                {generationStatus === "queued" ? "Report queued" : "Analyzing bundle posts"}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                You can keep this window open while the report is generated in the background.
              </p>
            </div>
          </div>
        )}

        {!report && !loading && (
          <div className="rounded-2xl border border-dashed border-slate-200 py-16 text-center text-sm text-slate-400">
            {bundle
              ? `Generate a source and tone report for ${bundle.name}.`
              : selectedBundleSlugs.length < 2
                ? "Select at least two bundles to generate a comparison report."
                : "Generate a report for the selected bundles."}
          </div>
        )}

        {report && (
          <article className="bundle-print-report min-w-0 space-y-6" id="starred-bundle-report">
            <header className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-200 pb-4">
              <div>
                <p className="text-xs font-semibold tracking-widest text-slate-400 uppercase">
                  Media monitoring report
                </p>
                <h2 className="mt-1 text-2xl font-bold text-slate-950">
                  {bundle ? bundle.name : "Starred Bundle Comparison"}
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Focus: {report.focus} · Posts from{" "}
                  {bundleCoverage(report) || `${report.period.from} to ${report.period.to}`}
                </p>
                {report.coverage && (
                  <p className="mt-1 text-xs text-slate-400">
                    Requested: last {report.period.days} days. Posts from before saving started are
                    not available.
                  </p>
                )}
              </div>
              <div className="flex flex-wrap gap-2 print:hidden">
                <CopyTextReportControl buildText={(level) => bundleTextReport(report, level)} />
                <Button variant="outline" onClick={() => void savePdf()} disabled={pdfLoading}>
                  {pdfLoading ? (
                    <Loader2 className="mr-2 size-4 animate-spin" />
                  ) : (
                    <FileDown className="mr-2 size-4" />
                  )}{" "}
                  Save as PDF
                </Button>
              </div>
            </header>

            <div className="bundle-print-metrics grid gap-3 sm:grid-cols-3">
              <Metric label="Posts covered" value={report.totals.posts} />
              <Metric label="Media sources" value={report.totals.sources} />
              <Metric label="Bundles compared" value={report.totals.bundles} />
            </div>

            <section>
              <h3 className="mb-1 text-sm font-semibold text-slate-900">
                Individual bundle analysis
              </h3>
              <p className="mb-3 text-xs text-slate-500">
                Separate findings for every selected bundle.
              </p>
              <div className="grid gap-4 lg:grid-cols-3">
                {report.bundles.map((bundle) => (
                  <BundleAnalysisCard key={bundle.slug} bundle={bundle} />
                ))}
              </div>
            </section>

            <EngagementSection report={report} />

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
                    const total = Math.max(1, source.positive + source.negative + source.neutral);
                    return (
                      <div
                        key={`${source.id}-${source.name}`}
                        className="bundle-print-source-row border-b border-slate-100 p-3 last:border-b-0"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-3 text-sm">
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
                        <div className="mt-1 flex flex-wrap gap-3 text-[11px] text-slate-500">
                          <span className="text-emerald-700">Positive {source.positive}</span>
                          <span className="text-rose-700">Negative {source.negative}</span>
                          <span>Neutral {source.neutral}</span>
                          {!!source.unanalyzed && <span>Not analyzed {source.unanalyzed}</span>}
                          <span className="ml-auto capitalize">
                            {source.positive + source.negative + source.neutral === 0
                              ? "Tone not analyzed"
                              : `Dominant: ${source.dominant_tone}`}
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
              <TimelineChart rows={report.timeline} hourly={report.timeline_unit === "hour"} />
            </section>

            <ReportPostsTable key={reportId} reportId={reportId} />

            <p className="text-[11px] text-slate-400">
              Generated {new Date(report.generated_at).toLocaleString()}. Tone is AI-classified
              toward the selected focus; activity counts come directly from saved feed posts.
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
      <p className="mt-1 text-3xl font-bold tabular-nums text-slate-950">
        {value.toLocaleString("en-PH")}
      </p>
    </div>
  );
}

function BundleAnalysisCard({
  bundle,
}: {
  bundle: StudioBundleComparisonReport["bundles"][number];
}) {
  const analyzed = bundle.positive + bundle.negative + bundle.neutral;
  const total = Math.max(1, analyzed);
  const toneStyles = {
    positive: "border-emerald-200 bg-emerald-50 text-emerald-700",
    negative: "border-rose-200 bg-rose-50 text-rose-700",
    neutral: "border-slate-200 bg-slate-100 text-slate-700",
    mixed: "border-amber-200 bg-amber-50 text-amber-700",
  } as const;

  return (
    <article className="bundle-print-card flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h4 className="truncate text-sm font-semibold text-slate-900">{bundle.name}</h4>
          <p className="mt-1 text-xs text-slate-500">
            {bundle.post_count} posts · {bundle.source_count} sources
          </p>
          {!!bundle.unanalyzed && (
            <p className="text-[11px] text-slate-400">
              Tone from {analyzed} of {bundle.post_count} posts
            </p>
          )}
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

function hourLabel(date: string) {
  return new Intl.DateTimeFormat("en-PH", { hour: "numeric", timeZone: "Asia/Manila" }).format(
    new Date(date),
  );
}

function TimelineChart({
  rows,
  hourly,
}: {
  rows: StudioBundleComparisonReport["timeline"];
  hourly: boolean;
}) {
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
    <div className="bundle-print-chart rounded-2xl border border-slate-200 p-4">
      <div className="flex h-44 items-end gap-1.5" aria-label="Daily coverage chart">
        {visible.map((row) => {
          const height = row.total === 0 ? 0 : Math.max(8, (row.total / max) * 100);
          const label = hourly ? hourLabel(row.date) : row.date.slice(5);
          return (
            <div
              key={row.date}
              className="flex h-full min-w-0 flex-1 flex-col"
              title={`${label}: ${row.total} posts (${row.positive} positive, ${row.negative} negative, ${row.neutral} neutral${row.unanalyzed ? `, ${row.unanalyzed} not analyzed` : ""})`}
            >
              <span className="text-center text-[10px] font-medium text-slate-600 tabular-nums">
                {row.total}
              </span>
              <div className="relative min-h-0 flex-1">
                <div
                  className="absolute inset-x-0 bottom-0 mx-auto flex max-w-16 flex-col-reverse overflow-hidden rounded-t-sm"
                  style={{ height: `${height}%` }}
                >
                  <span className="bg-emerald-500" style={{ flex: row.positive }} />
                  <span className="bg-rose-500" style={{ flex: row.negative }} />
                  <span className="bg-slate-400" style={{ flex: row.neutral }} />
                  <span className="bg-slate-200" style={{ flex: row.unanalyzed ?? 0 }} />
                </div>
              </div>
              <span className="mt-1 truncate text-center text-[9px] text-slate-400">{label}</span>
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
        {visible.some((row) => row.unanalyzed) && (
          <span>
            <i className="mr-1 inline-block size-2 rounded-full bg-slate-200" />
            Not analyzed
          </span>
        )}
      </div>
    </div>
  );
}
