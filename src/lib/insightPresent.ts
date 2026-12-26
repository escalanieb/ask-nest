// Plain-language wording for Insight results.

export type Tone = "positive" | "neutral" | "negative" | "mixed";
export type AnalysisStatus = "queued" | "scraping" | "analyzing" | "done" | "failed" | "stopped";

const resultLabels: Record<Tone, string> = {
  positive: "Mostly positive",
  neutral: "Mostly neutral",
  negative: "Mostly negative",
  mixed: "Mixed reactions",
};

/** The stored tone, or null when the post has no result. */
export function toneOf(value?: string | null): Tone | null {
  const tone = value?.toLowerCase() ?? "";
  return Object.hasOwn(resultLabels, tone) ? (tone as Tone) : null;
}

export function statusLabel(status: AnalysisStatus): string {
  if (status === "failed") return "Failed";
  if (status === "queued") return "Queued";
  if (status === "stopped") return "Stopped";
  if (status === "analyzing") return "Being analysed";
  return status === "scraping" ? "Being analysed" : "Ready";
}

export function resultLabel(value: string | null | undefined, status: AnalysisStatus): string {
  const tone = toneOf(value);
  if (tone) return resultLabels[tone];
  return status === "done" ? "No result yet" : statusLabel(status);
}

export function riskLabel(value?: string | number | null): string {
  const score = Number.parseInt(String(value ?? ""), 10);
  if (!(score >= 1 && score <= 5)) return "Risk: not known";
  const word = score <= 2 ? "low" : score === 3 ? "medium" : "high";
  return `Risk: ${word} (${score} of 5)`;
}

export function agreementLabel(value: string): string {
  const text = value.replace(/_/g, " ").trim().toLowerCase();
  if (/partial/.test(text)) return "Comments and reactions partly agree";
  if (/misalign|not align|conflict|diverg|contradict/.test(text)) {
    return "Comments and reactions disagree";
  }
  if (/align/.test(text)) return "Comments and reactions agree";
  return text.charAt(0).toUpperCase() + text.slice(1);
}
