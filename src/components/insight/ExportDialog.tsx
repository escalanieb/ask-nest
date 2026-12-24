import { useCallback, useMemo, useState } from "react";
import { Clipboard, ClipboardCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import type { NewsItem } from "@/types/insight";

// ── Emoji map for reactions ───────────────────────────────────────────────────
const REACTION_EMOJI: Record<string, string> = {
  like: "👍",
  love: "❤️",
  care: "🤗",
  haha: "😂",
  wow: "😮",
  sad: "😢",
  angry: "😡",
};

const REACTION_LABEL: Record<string, string> = {
  like: "Like",
  love: "Love",
  care: "Care",
  haha: "Haha",
  wow: "Wow",
  sad: "Sad",
  angry: "Angry",
};

// ── Helpers ───────────────────────────────────────────────────────────────────

function stripPercent(value?: string | null): string {
  if (!value) return "0";
  return String(value).replace("%", "").trim();
}

/** Split a paragraph into bullet sentences. */
function sentenceBullets(paragraph?: string | null): string {
  if (!paragraph?.trim()) return "";
  // Split on ". " or ".\n" keeping the period
  const sentences = paragraph
    .split(/(?<=\.)\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  return sentences.map((s) => `• ${s}`).join("\n");
}

function formatDatetime(iso: string): string {
  return new Intl.DateTimeFormat("en-PH", {
    month: "long",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
    hour12: true,
    timeZone: "Asia/Manila",
  }).format(new Date(iso));
}

function reactionBreakdownLines(news: NewsItem): string {
  if (news.source_type === "reels" || news.like_count_only) {
    const lines: string[] = [];
    lines.push(`👍 Like – ${(news.like_count ?? 0).toLocaleString()}`);
    if ((news.share_count ?? 0) > 0) {
      lines.push(`↪️ Share – ${(news.share_count ?? 0).toLocaleString()}`);
    }
    return lines.join("\n");
  }

  const reactions = news.reactions;
  const total = news.reaction_count ?? 0;
  if (!reactions || total === 0) return "No reaction data available.";

  return Object.entries(reactions)
    .filter(([, count]) => (count ?? 0) > 0)
    .sort(([, a], [, b]) => (b ?? 0) - (a ?? 0))
    .map(([key, count]) => {
      const emoji = REACTION_EMOJI[key] ?? "•";
      const label = REACTION_LABEL[key] ?? key;
      const pct = total > 0 ? Math.round(((count ?? 0) / total) * 100) : 0;
      return `${emoji} ${label} – ${(count ?? 0).toLocaleString()} (${pct}%)`;
    })
    .join("\n");
}

function buildExportText(
  news: NewsItem,
  includeRecoAction: boolean,
  includeAnalysisReport: boolean,
): string {
  const sentiment = news.sentiment;
  const totalComments =
    news.actual_facebook_comment_count ?? sentiment?.total_comments ?? news.comment_count ?? 0;
  const scrapedComments =
    news.scrape_comment_count ?? sentiment?.analyzed_comments ?? news.comment_count ?? 0;
  const samplingApplied = news.sampling_applied ?? scrapedComments < totalComments;

  const positive = stripPercent(sentiment?.positive);
  const negative = stripPercent(sentiment?.negative);
  const neutral = stripPercent(sentiment?.neutral);

  const lines: string[] = [];

  // ── Header ──────────────────────────────────────────
  const title = news.title?.trim() || "Untitled";
  lines.push(`${title}`);
  lines.push(news.link ?? "");
  lines.push("");

  // ── Date ────────────────────────────────────────────
  lines.push(`Date and Time Created: ${formatDatetime(news.created_at)}`);
  lines.push("");

  // ── Sampling note ───────────────────────────────────
  if (samplingApplied) {
    lines.push(
      `From a Random Sampling of *${scrapedComments}* Comments out of ${totalComments}, with 95% Confidence Rate +/- of 3% margin of error:`,
    );
  } else {
    lines.push(`From all ${totalComments} Comments:`);
  }
  lines.push("");

  // ── Sentiment percentages ───────────────────────────
  lines.push(`${positive}% Positive`);
  lines.push(`${negative}% Negative`);
  lines.push(`${neutral}% Neutral`);
  lines.push("");

  // ── Reaction breakdown ──────────────────────────────
  lines.push("Reaction Breakdown:");
  lines.push(reactionBreakdownLines(news));
  lines.push("");
  lines.push("—");
  lines.push("");

  // ── Summary ─────────────────────────────────────────
  lines.push("Summary:");
  lines.push(sentenceBullets(news.summary));

  // ── Optional: Recommended Action ────────────────────
  if (includeRecoAction && news.reco_action?.trim()) {
    lines.push("");
    lines.push("—");
    lines.push("");
    lines.push("Recommended Action:");
    lines.push(news.reco_action.trim());
  }

  // ── Optional: Analysis Report ───────────────────────
  if (includeAnalysisReport && sentiment) {
    const reportLines: string[] = [];

    if (sentiment.risk_level) reportLines.push(`Risk Level: ${sentiment.risk_level}`);
    if (sentiment.reaction_tone)
      reportLines.push(
        `Reaction Tone: ${sentiment.reaction_tone.charAt(0).toUpperCase() + sentiment.reaction_tone.slice(1)}`,
      );
    if (sentiment.signal_alignment)
      reportLines.push(
        `Signal Alignment: ${sentiment.signal_alignment.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())}`,
      );
    if (sentiment.dominant_reaction)
      reportLines.push(
        `Dominant Reaction: ${REACTION_EMOJI[sentiment.dominant_reaction] ?? ""} ${
          REACTION_LABEL[sentiment.dominant_reaction] ?? sentiment.dominant_reaction
        }${sentiment.dominant_reaction_percentage ? ` (${sentiment.dominant_reaction_percentage}%)` : ""}`,
      );
    if (sentiment.reaction_summary) {
      reportLines.push("");
      reportLines.push("Reaction Summary:");
      reportLines.push(sentiment.reaction_summary.trim());
    }

    if (reportLines.length > 0) {
      lines.push("");
      lines.push("—");
      lines.push("");
      lines.push("Analysis Report:");
      lines.push(reportLines.join("\n"));
    }
  }

  return lines.join("\n");
}

// ── Component ─────────────────────────────────────────────────────────────────

interface ExportDialogProps {
  news: NewsItem | null;
  onClose: () => void;
}

export function ExportDialog({ news, onClose }: ExportDialogProps) {
  const [includeRecoAction, setIncludeRecoAction] = useState(false);
  const [includeAnalysisReport, setIncludeAnalysisReport] = useState(false);
  const [copied, setCopied] = useState(false);

  const text = useMemo(() => {
    if (!news) return "";
    return buildExportText(news, includeRecoAction, includeAnalysisReport);
  }, [news, includeRecoAction, includeAnalysisReport]);

  const handleCopy = useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Fallback for non-HTTPS contexts
      const el = document.createElement("textarea");
      el.value = text;
      document.body.appendChild(el);
      el.select();
      document.execCommand("copy");
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  }, [text]);

  return (
    <Dialog open={!!news} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-2xl gap-0 overflow-x-hidden overflow-y-auto p-0">
        {/* Header */}
        <DialogHeader className="border-b border-border/60 px-3 pb-3 pt-4 sm:px-6 sm:pb-4 sm:pt-6">
          <DialogTitle className="flex items-center gap-2 text-base font-semibold">
            <Clipboard className="size-4 text-primary" />
            Quick Export
          </DialogTitle>
          <DialogDescription className="text-xs text-muted-foreground">
            Build and copy a formatted report text to your clipboard.
          </DialogDescription>
        </DialogHeader>

        <div className="flex flex-col gap-0">
          {/* Optional section toggles */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-border/40 bg-muted/30 px-3 py-2 sm:px-6 sm:py-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mr-2">
              Include:
            </p>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-foreground/80 sm:min-h-0">
              <input
                type="checkbox"
                checked={includeRecoAction}
                onChange={(event) => setIncludeRecoAction(event.target.checked)}
                className="size-4 accent-primary"
              />
              Recommended Action
            </label>
            <label className="flex min-h-[44px] cursor-pointer items-center gap-2 text-sm text-foreground/80 sm:min-h-0">
              <input
                type="checkbox"
                checked={includeAnalysisReport}
                onChange={(event) => setIncludeAnalysisReport(event.target.checked)}
                className="size-4 accent-primary"
              />
              Analysis Report
            </label>
          </div>

          {/* Text preview */}
          <textarea
            readOnly
            value={text}
            aria-label="Report text preview"
            className="h-[min(360px,40dvh)] min-h-24 w-full min-w-0 resize-none bg-background px-3 py-4 font-mono text-xs leading-relaxed text-foreground/90 focus-visible:outline-primary sm:px-6"
            spellCheck={false}
          />

          {/* Footer */}
          <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border/60 bg-muted/20 px-3 py-3 sm:px-6 sm:py-4">
            <Button variant="ghost" size="sm" onClick={onClose}>
              Close
            </Button>
            <Button
              size="sm"
              onClick={handleCopy}
              className={`gap-1.5 transition-all ${
                copied ? "bg-emerald-600 hover:bg-emerald-600 text-white" : ""
              }`}
            >
              {copied ? (
                <>
                  <ClipboardCheck className="size-3.5" />
                  Copied!
                </>
              ) : (
                <>
                  <Clipboard className="size-3.5" />
                  Copy to Clipboard
                </>
              )}
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
