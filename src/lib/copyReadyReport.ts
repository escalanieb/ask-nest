import type { BatchSummaryReport, NewsItem } from "@/types/insight";
import type { StudioBundleComparisonReport } from "@/services/api/rssStudioApi";

type TextReportInput = {
  asOf: string | Date;
  coverage?: string;
  sentiment: string;
  traditionalMedia: number;
  personalities: number;
  explainer: string;
  recommendations: string[];
};

export type TextReportLevel = "concise" | "standard" | "detailed";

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

/** The dates a bundle report's posts really span, in Philippine time. */
export function bundleCoverage(report: StudioBundleComparisonReport) {
  if (!report.coverage) return "";
  const range = new Intl.DateTimeFormat("en-PH", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Asia/Manila",
  }).formatRange(new Date(report.coverage.from), new Date(report.coverage.to));
  return `${range} PHT`;
}

function shorten(value: string | null | undefined, limit: number, sentenceLimit: number) {
  const clean = String(value || "")
    .replace(/\s+/g, " ")
    .trim();
  if (!clean) return "";
  const sentences = clean.match(/.*?[.!?](?=\s|$)|.+$/g) ?? [clean];
  const selected = sentences.slice(0, sentenceLimit).join(" ").trim();
  if (selected.length <= limit) return selected;
  const shortened = selected
    .slice(0, limit + 1)
    .replace(/\s+\S*$/, "")
    .trim();
  return `${shortened}…`;
}

function reportText(input: TextReportInput, level: TextReportLevel) {
  const settings = {
    concise: {
      explainerLength: 300,
      explainerSentences: 2,
      recommendations: 1,
      recommendationLength: 180,
    },
    standard: {
      explainerLength: 650,
      explainerSentences: 4,
      recommendations: 2,
      recommendationLength: 300,
    },
    detailed: {
      explainerLength: 1600,
      explainerSentences: 10,
      recommendations: 5,
      recommendationLength: 600,
    },
  }[level];
  const recommendations = input.recommendations
    .map((item) => shorten(item, settings.recommendationLength, level === "detailed" ? 4 : 2))
    .filter(Boolean)
    .slice(0, settings.recommendations);
  return [
    `Social Media Posts Analysis • As of ${timestamp(input.asOf)}`,
    ...(input.coverage ? [`Posts from ${input.coverage}`] : []),
    "",
    `- General Sentiment: ${titleCase(input.sentiment)}`,
    `- Total Traditional Media Observed: ${input.traditionalMedia}`,
    `- Total Personalities Observed: ${input.personalities}`,
    "",
    "- General Sentiment Explainer:",
    shorten(input.explainer, settings.explainerLength, settings.explainerSentences) ||
      "No sentiment explainer was provided.",
    "",
    "- Recommendations for Consideration:",
    ...(recommendations.length
      ? recommendations.map((item) => `- ${item}`)
      : ["- Continue monitoring for meaningful changes in sentiment."]),
  ].join("\n");
}

export function storyTextReport(story: NewsItem, level: TextReportLevel = "concise") {
  return reportText(
    {
      asOf: story.updated_at || new Date(),
      sentiment: story.sentiment?.overall_sentiment || "neutral",
      traditionalMedia: story.source?.trim() ? 1 : 0,
      personalities: story.analysis_subject?.trim() ? 1 : 0,
      explainer: story.summary || "No story summary was provided.",
      recommendations: story.reco_action ? [story.reco_action] : [],
    },
    level,
  );
}

export function batchTextReport(report: BatchSummaryReport, level: TextReportLevel = "concise") {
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
  const priorityRisks = (report.top_risks ?? [])
    .slice(0, level === "detailed" ? 3 : 1)
    .map((risk) => `${risk.title} (risk ${risk.risk_level}/5): ${risk.summary || risk.sentiment}`)
    .join(" ");
  const expandedExplainer = [
    report.executive_summary,
    level === "detailed"
      ? `The selected coverage includes ${report.raw_totals.analyzed_comments} analyzed comments, ${report.raw_totals.reactions} reactions, ${report.raw_totals.views} views, and ${report.raw_totals.shares} shares.`
      : "",
    priorityRisks ? `Priority item: ${priorityRisks}` : "",
  ]
    .filter(Boolean)
    .join(" ");
  return reportText(
    {
      asOf: report.generated_at,
      sentiment: report.dominant_sentiment,
      traditionalMedia: media.size,
      personalities: hasSpecificSubject ? 1 : 0,
      explainer: level === "concise" ? explainer : expandedExplainer,
      recommendations: report.recommendations ?? [],
    },
    level,
  );
}

export function bundleTextReport(
  report: StudioBundleComparisonReport,
  level: TextReportLevel = "concise",
) {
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
  return reportText(
    {
      asOf: report.generated_at,
      coverage: bundleCoverage(report),
      sentiment,
      traditionalMedia: report.totals.sources,
      personalities: report.focus.trim() ? 1 : 0,
      explainer: report.ai.summary || report.bundles.map((bundle) => bundle.summary).join(" "),
      recommendations: report.ai.insights,
    },
    level,
  );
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
