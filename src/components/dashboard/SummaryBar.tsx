import { useExplore } from "../../hooks/useExplore";
import { noShapeNote } from "../../lib/exploreSummary";

export default function SummaryBar() {
  const { datasetId, sentence, chips, removeChip, clearAll, unmatched } = useExplore();

  return (
    <div
      className="flex min-h-10 max-h-[30%] shrink-0 flex-wrap items-center gap-2 overflow-y-auto border-b border-slate-200 bg-white px-3 py-1.5 [overflow-wrap:anywhere] xl:max-h-none xl:px-4"
      aria-live="polite"
    >
      <p className="text-sm font-medium text-slate-700">{sentence}</p>
      {datasetId && unmatched ? (
        <p className="text-xs text-amber-800">{noShapeNote(unmatched)}</p>
      ) : null}
      {datasetId &&
        chips.map((chip) => (
          <span
            key={chip.id}
            className="inline-flex max-w-full items-center gap-1 rounded-full border border-team bg-team-soft py-0.5 pl-2.5 pr-1 text-xs font-medium text-team"
          >
            {chip.label}
            <button
              type="button"
              aria-label={`Remove filter: ${chip.label}`}
              onClick={() => removeChip(chip)}
              className="flex min-h-[32px] min-w-[32px] shrink-0 items-center justify-center rounded-full hover:bg-white xl:min-h-4 xl:min-w-4"
            >
              ×
            </button>
          </span>
        ))}
      {datasetId && chips.length > 0 && (
        <button
          type="button"
          onClick={clearAll}
          className="min-h-[44px] text-xs font-semibold text-slate-500 underline xl:min-h-0 hover:text-slate-700"
        >
          Clear all
        </button>
      )}
    </div>
  );
}
