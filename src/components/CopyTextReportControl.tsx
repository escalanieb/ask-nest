import { useState } from "react";
import { Copy } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { copyReportText, type TextReportLevel } from "@/lib/copyReadyReport";

export function CopyTextReportControl({
  buildText,
  disabled = false,
  compact = false,
}: {
  buildText: (level: TextReportLevel) => string;
  disabled?: boolean;
  compact?: boolean;
}) {
  const [level, setLevel] = useState<TextReportLevel>("concise");

  return (
    <div className="flex items-center gap-2">
      <select
        aria-label="Text report detail level"
        title="Text report detail level"
        value={level}
        onChange={(event) => setLevel(event.target.value as TextReportLevel)}
        disabled={disabled}
        className={`${compact ? "h-8" : "h-9"} rounded-full border border-border bg-background px-3 text-xs font-medium`}
      >
        <option value="concise">Concise</option>
        <option value="standard">Standard</option>
        <option value="detailed">Detailed</option>
      </select>
      <Button
        type="button"
        variant="outline"
        size={compact ? "sm" : "default"}
        className={compact ? "rounded-full" : undefined}
        disabled={disabled}
        onClick={() =>
          void copyReportText(buildText(level))
            .then(() =>
              toast.success(`${level[0].toUpperCase()}${level.slice(1)} text report copied`),
            )
            .catch(() => toast.error("Could not copy the text report"))
        }
      >
        <Copy className="size-4" /> Copy text report
      </Button>
    </div>
  );
}
