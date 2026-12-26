import { useState } from "react";
import { Loader2, Sparkles } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { insightFetch } from "@/services/insightApi";
import { analysisFocusPresets } from "@/components/insight/analysisFocusTemplates";

export function AnalysisFocusFields({
  subject,
  context,
  onSubjectChange,
  onContextChange,
  compact = false,
}: {
  subject: string;
  context: string;
  onSubjectChange: (value: string) => void;
  onContextChange: (value: string) => void;
  compact?: boolean;
}) {
  const [generating, setGenerating] = useState(false);

  const generate = async () => {
    if (!subject.trim()) {
      toast.error("Enter an analysis subject first");
      return;
    }
    setGenerating(true);
    try {
      const response = await insightFetch<{ data: { context: string } }>(
        "/analysis-focus/generate-context",
        "POST",
        { subject: subject.trim(), objective: context.trim() || null },
      );
      onContextChange(response.data.context);
      toast.success("Context template drafted");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not draft a context template");
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className={compact ? "space-y-4" : "min-w-0 space-y-4 rounded-2xl border border-border/60 bg-muted/20 p-3 sm:space-y-5 sm:p-4"}>
      <div>
        <Label htmlFor={compact ? "rss-analysis-subject" : "analysis-subject"}>Analysis focus</Label>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Results will evaluate sentiment specifically about this person, organization, or issue.
        </p>
        <Input
          id={compact ? "rss-analysis-subject" : "analysis-subject"}
          className="mt-2"
          value={subject}
          maxLength={160}
          required
          placeholder="e.g. Alan Peter Cayetano"
          onChange={(event) => onSubjectChange(event.target.value)}
        />
      </div>

      <div>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Label htmlFor={compact ? "rss-analysis-context" : "analysis-context"}>Context template</Label>
          <Button type="button" size="sm" variant="outline" disabled={generating || !subject.trim()} onClick={() => void generate()}>
            {generating ? <Loader2 className="size-3.5 animate-spin" /> : <Sparkles className="size-3.5" />}
            Draft with AI
          </Button>
        </div>
        <div className="mt-2 flex flex-wrap gap-2">
          {analysisFocusPresets.map((preset) => (
            <button
              key={preset.name}
              type="button"
              className="min-h-[44px] max-w-full rounded-full border border-border bg-background px-3 py-1.5 text-xs sm:min-h-0 font-medium text-muted-foreground transition hover:border-primary hover:text-primary"
              onClick={() => onContextChange(preset.context(subject.trim() || "the selected subject"))}
            >
              {preset.name}
            </button>
          ))}
        </div>
        <Textarea
          id={compact ? "rss-analysis-context" : "analysis-context"}
          className="mt-3 min-h-28"
          value={context}
          maxLength={4000}
          placeholder="Define what should count as attributable sentiment and what the analysis should emphasize."
          onChange={(event) => onContextChange(event.target.value)}
        />
        <p className="mt-1 text-right text-[11px] text-muted-foreground">{context.length}/4000</p>
      </div>
    </div>
  );
}
