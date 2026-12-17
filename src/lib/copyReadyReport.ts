import type { BatchSummaryReport, NewsItem } from "@/types/insight";
import type { StudioBundleComparisonReport } from "@/services/api/rssStudioApi";

type TextReportInput = {
  asOf: string | Date;
  sentiment: string;
  traditionalMedia: number;
  personalities: number;
  explainer: string;
  recommendations: string[];
};

function titleCase(value: string | null | undefined) {
  const clean = String(value || "neutral")
    .trim()
    .toLowerCase();
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

function timestamp(value: string | Date) {
  const date = value instanceof Date ? value : new Date(value);
  return `${new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).format(date)} PHT`;
}

function concise(value: string | null | undefined, limit = 240) {
  const clean = String(value || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "";
  const firstSentence = clean.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? clean;
  if (firstSentence.length <= limit) return firstSentence;
  const shortened = firstSentence
    .slice(0, limit + 1)
    .replace(/\s+\S*$/, "")
    .trim();
  return `${shortened}…`;
}

function reportText(input: TextReportInput) {
  const recommendation = input.recommendations.map((item) => concise(item)).find(Boolean);
  return [
    `Social Media Posts Analysis • As of ${timestamp(input.asOf)}`,
    "",
    `- General Sentiment: ${titleCase(input.sentiment)}`,
    `- Total Traditional Media Observed: ${input.traditionalMedia}`,
    `- Total Personalities Observed: ${input.personalities}`,
    "",
    "- General Sentiment Explainer:",
    concise(input.explainer, 300) || "No sentiment explainer was provided.",
    "",
    "- Recommendations for Consideration:",
    `- ${recommendation || "Continue monitoring for meaningful changes in sentiment."}`,
  ].join("\n");
}

export function storyTextReport(story: NewsItem) {
  return reportText({
    asOf: story.updated_at || new Date(),
    sentiment: story.sentiment?.overall_sentiment || "neutral",
    traditionalMedia: story.source?.trim() ? 1 : 0,
    personalities: story.analysis_subject?.trim() ? 1 : 0,
    explainer: story.summary || "No story summary was provided.",
    recommendations: story.reco_action ? [story.reco_action] : [],
  });
}

export function batchTextReport(report: BatchSummaryReport) {
  const media = new Set(
    report.links
      .map((link) => link.source?.trim())
      .filter((source): source is string => Boolean(source)),
  );
  const hasSpecificSubject = Boolean(
    report.analysis_subject && report.analysis_subject !== "Multiple analysis subjects",
  );
  const themes = (report.themes ?? [])
    .map((item) => item.theme)
    .filter((theme) => theme.toLowerCase() !== "insufficient recurring themes")
    .slice(0, 2);
  const sentiment = report.average_sentiment;
  const explainer = [
    `Across ${report.completed_items} completed analyses: ${sentiment.positive}% positive, ${sentiment.negative}% negative, and ${sentiment.neutral}% neutral.`,
    `Highest risk: ${report.highest_risk_level}/5.`,
    themes.length ? `Key themes: ${themes.join("; ")}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return reportText({
    asOf: report.generated_at,
    sentiment: report.dominant_sentiment,
    traditionalMedia: media.size,
    personalities: hasSpecificSubject ? 1 : 0,
    explainer,
    recommendations: report.recommendations ?? [],
  });
}

export function bundleTextReport(report: StudioBundleComparisonReport) {
  const toneCounts = report.sources.reduce(
    (counts, source) => {
      counts.positive += source.positive;
      counts.negative += source.negative;
      counts.neutral += source.neutral;
      return counts;
    },
    { positive: 0, negative: 0, neutral: 0 },
  );
  const maximum = Math.max(toneCounts.positive, toneCounts.negative, toneCounts.neutral);
  const leaders = Object.entries(toneCounts).filter(([, count]) => count === maximum);
  const sentiment = leaders.length === 1 ? leaders[0][0] : "mixed";
  return reportText({
    asOf: report.generated_at,
    sentiment,
    traditionalMedia: report.totals.sources,
    personalities: report.focus.trim() ? 1 : 0,
    explainer: report.ai.summary || report.bundles.map((bundle) => bundle.summary).join(" "),
    recommendations: report.ai.insights,
  });
}

export async function copyReportText(text: string) {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.style.position = "fixed";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.select();
  document.execCommand("copy");
  textarea.remove();
}
