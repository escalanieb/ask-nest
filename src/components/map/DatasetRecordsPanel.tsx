import { useEffectiveMapSource } from "../../stores/useMapSourceStore";
import { useExplore } from "../../hooks/useExplore";
import { deepestArea } from "../../lib/exploreSummary";
import { geographicPrefix } from "../../lib/datasetQuery";
import { useAuthStore } from "../../stores/useAuthStore";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useDatasetLayerStore } from "../../stores/useDatasetLayerStore";
import {
  fetchDataset,
  fetchMapPanelRecords,
  type MapPanelRecord,
} from "../../services/api/datasetApi";
import { useFilterStore } from "../../stores/useFilterStore";
import {
  fetchTipasEvents,
  fetchTipasEventAttendees,
  type TipasAttendee,
} from "../../services/api/tipasApi";

// Reset pages whenever dataset layer or area level changes
const MAX_COLUMNS = 6;

export default function DatasetRecordsPanel() {
  const source = useEffectiveMapSource();
  const selectedId = useDatasetLayerStore((s) => s.activeLayerDatasetId);
  const activeLayerDatasetId = source === "imported" ? selectedId : null;
  const allFilters = useDatasetLayerStore((s) => s.filtersByDataset);
  const filters = activeLayerDatasetId ? (allFilters[activeLayerDatasetId] ?? {}) : {};
  const geoFilters = useFilterStore();
  const choroplethSelection = useDatasetLayerStore((s) => s.choroplethSelection);
  const canUseTipas = useAuthStore((s) => !!s.user?.capabilities?.includes("tipas.use"));
  const tipasAttendeesSelected = useFilterStore((s) => s.showTipasAttendees);
  const showTipasAttendees = source === "tipas" && canUseTipas && tipasAttendeesSelected;
  const selectedTipasEventId = useFilterStore((s) => s.selectedTipasEventId);

  const selectedArea = deepestArea(useExplore().area);
  const psgcPrefix = choroplethSelection?.prefix ?? geographicPrefix(geoFilters);
  const context = JSON.stringify([
    activeLayerDatasetId,
    psgcPrefix,
    showTipasAttendees,
    selectedTipasEventId,
    filters,
  ]);
  const [showAllColumns, setShowAllColumns] = useState(false);
  const [pagination, setPagination] = useState({ context, page: 1 });
  const page = pagination.context === context ? pagination.page : 1;
  const setPage = (next: number | ((previous: number) => number)) =>
    setPagination({ context, page: typeof next === "function" ? next(page) : next });

  const { data: dataset, isLoading: dsLoading } = useQuery({
    queryKey: ["dataset", activeLayerDatasetId],
    queryFn: () => fetchDataset(activeLayerDatasetId!),
    enabled: !!activeLayerDatasetId && !showTipasAttendees,
    staleTime: 1000 * 60 * 5,
  });

  const {
    data: records,
    isLoading: recLoading,
    isError: recError,
    refetch: retryRecords,
  } = useQuery({
    queryKey: ["map-panel-records", activeLayerDatasetId, psgcPrefix, page, filters],
    queryFn: () => fetchMapPanelRecords(activeLayerDatasetId!, psgcPrefix, page, filters),
    enabled: !!activeLayerDatasetId && !showTipasAttendees,
    staleTime: 1000 * 30,
  });

  const {
    data: tipasRecords,
    isLoading: tipasLoading,
    isError: tipasError,
    refetch: retryTipas,
  } = useQuery({
    queryKey: ["tipas-panel-attendees", selectedTipasEventId, psgcPrefix, page],
    queryFn: () =>
      fetchTipasEventAttendees(selectedTipasEventId!, {
        psgc_prefix: psgcPrefix ?? "",
        page: String(page),
      }),
    enabled: showTipasAttendees && !!selectedTipasEventId,
    staleTime: 1000 * 30,
  });

  const { data: events = [] } = useQuery({
    queryKey: ["tipas-events"],
    queryFn: fetchTipasEvents,
    enabled: source === "tipas" && !selectedTipasEventId,
    staleTime: 300_000,
  });

  if (showTipasAttendees && !selectedTipasEventId) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-400 text-xs gap-2 px-6 text-center">
        <svg
          className="h-8 w-8 text-slate-300"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
          />
        </svg>
        <p className="font-semibold text-slate-500">All TIPAS events</p>
        <p>
          {events.reduce((sum, event) => sum + event.registered_count, 0)} registered ·{" "}
          {events.reduce((sum, event) => sum + event.checked_in_count, 0)} checked in across these
          events
        </p>
        <button
          className="underline font-semibold"
          onClick={() => document.getElementById("tipas-map-event")?.focus()}
        >
          Choose an event to view attendee records
        </button>
        <p className="text-[10px] text-slate-400">
          Select one event under Map data → TIPAS to see the attendee list for this area.
        </p>
      </div>
    );
  }

  if (!showTipasAttendees && !activeLayerDatasetId) {
    return (
      <div className="flex flex-col items-center justify-center h-full text-slate-400 text-xs gap-2 px-6 text-center">
        <svg
          className="h-8 w-8 text-slate-300"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
          strokeWidth={1.5}
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M9 20l-5.447-2.724A1 1 0 013 16.382V5.618a1 1 0 011.447-.894L9 7m0 13l6-3m-6 3V7m6 10l4.553 2.276A1 1 0 0021 18.382V7.618a1 1 0 00-.553-.894L15 4m0 13V4m0 0L9 7"
          />
        </svg>
        <p>Pick an event or list on the right to see its records here.</p>
      </div>
    );
  }

  if (showTipasAttendees ? tipasError : recError)
    return (
      <button
        className="p-4 text-xs"
        onClick={() => (showTipasAttendees ? retryTipas() : retryRecords())}
      >
        Could not load records. Retry
      </button>
    );

  const isLoading = showTipasAttendees ? tipasLoading : dsLoading || recLoading;
  const total = showTipasAttendees ? (tipasRecords?.total ?? 0) : (records?.total ?? 0);
  const rows = showTipasAttendees ? (tipasRecords?.data ?? []) : (records?.data ?? []);
  const title = showTipasAttendees ? "TIPAS Event Attendees" : (dataset?.name ?? "Loading…");
  const areaLabel = choroplethSelection?.name ?? selectedArea?.name ?? "All Areas";
  const perPage = 20;
  const totalPages = Math.ceil(total / perPage);

  const fieldDefs = dataset?.field_definitions ?? [];
  const preferredKeys = dataset?.layer_config.tooltip_fields?.map((field) => field.field) ?? [];
  const displayFields = preferredKeys.length
    ? fieldDefs.filter((field) => preferredKeys.includes(field.key))
    : fieldDefs;
  const orderedFields = [
    ...displayFields.filter((f) => f.type !== "url"),
    ...displayFields.filter((f) => f.type === "url"),
  ];
  // Configured display fields first, then the dataset's own first fields, never raw JSON.
  const fallbackFields = fieldDefs.filter((f) => !orderedFields.includes(f));
  const allColumns = !showTipasAttendees ? [...orderedFields, ...fallbackFields] : [];
  const columns = showAllColumns ? allColumns : allColumns.slice(0, MAX_COLUMNS);
  const hiddenColumns = allColumns.length - columns.length;

  return (
    <div className="flex h-full flex-col overflow-hidden">
      {/* Sub-header: dataset + area context */}
      <div className="shrink-0 border-b border-slate-100 bg-team-soft px-3 py-2">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[10px] font-bold text-team truncate">{title}</p>
            <p className="text-[9px] text-slate-500 truncate">{areaLabel}</p>
          </div>
          <div className="shrink-0 rounded-md bg-team px-2 py-1 flex items-center gap-1">
            <svg
              className="h-3 w-3 text-team"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z"
              />
            </svg>
            <span className="text-white font-bold text-[11px] tabular-nums">
              {isLoading ? "—" : total.toLocaleString()}
            </span>
          </div>
        </div>
      </div>

      {/* Table */}
      <div role="region" aria-label="Scrollable results" tabIndex={0} className="relative min-h-0 min-w-0 flex-1 overflow-auto overscroll-x-contain">
        {isLoading ? (
          <div className="flex items-center justify-center h-20 text-slate-400 text-xs gap-2">
            <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
              <circle
                className="opacity-25"
                cx="12"
                cy="12"
                r="10"
                stroke="currentColor"
                strokeWidth="4"
              />
              <path
                className="opacity-75"
                fill="currentColor"
                d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z"
              />
            </svg>
            Loading records…
          </div>
        ) : rows.length === 0 ? (
          <div className="flex flex-col items-center justify-center h-20 text-slate-400 text-xs gap-1">
            <svg
              className="h-5 w-5 text-slate-300"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={1.5}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
              />
            </svg>
            No records match. Try removing a filter above the map.
          </div>
        ) : showTipasAttendees ? (
          <table className="w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
              <tr>
                <th className="px-3 py-2 text-left font-semibold text-slate-500 text-[10px] uppercase tracking-wide w-8">
                  #
                </th>
                <th className="px-3 py-2 text-left font-semibold text-slate-500 text-[10px] uppercase tracking-wide">
                  Name
                </th>
                <th className="px-3 py-2 text-left font-semibold text-slate-500 text-[10px] uppercase tracking-wide">
                  Email
                </th>
                <th className="px-3 py-2 text-left font-semibold text-slate-500 text-[10px] uppercase tracking-wide">
                  Origin (City / Province)
                </th>
                <th className="px-3 py-2 text-left font-semibold text-slate-500 text-[10px] uppercase tracking-wide">
                  Status
                </th>
                <th className="px-3 py-2 text-left font-semibold text-slate-500 text-[10px] uppercase tracking-wide">
                  Reg Type
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(rows as TipasAttendee[]).map((row, idx) => (
                <tr key={row.id} className="hover:bg-team-soft transition-colors">
                  <td className="px-3 py-2 text-slate-400 tabular-nums">
                    {(page - 1) * perPage + idx + 1}
                  </td>
                  <td className="px-3 py-2 text-slate-900 font-semibold">
                    {row.first_name} {row.last_name}
                  </td>
                  <td className="px-3 py-2 text-slate-600">{row.email ?? "—"}</td>
                  <td className="px-3 py-2 text-slate-600 max-w-[160px] truncate">
                    {row.city || row.municipality || "—"}
                    {row.province ? `, ${row.province}` : ""}
                  </td>
                  <td className="px-3 py-2">
                    <span
                      className={`inline-flex rounded-full px-2.5 py-0.5 text-[9px] font-bold leading-5 ${
                        row.checked_in_at
                          ? "bg-green-100 text-green-800"
                          : "bg-amber-100 text-amber-800"
                      }`}
                    >
                      {row.checked_in_at ? "Checked-in" : "Registered"}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-slate-500 text-[10px] uppercase font-semibold">
                    {row.registration_type ?? "—"}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="min-w-full text-xs border-collapse">
            <thead className="sticky top-0 bg-slate-50 border-b border-slate-200 z-10">
              <tr>
                <th className="px-3 py-2 text-left font-semibold text-slate-500 text-[10px] uppercase tracking-wide w-8">
                  #
                </th>
                {columns.length > 0 ? (
                  columns.map((col) => (
                    <th
                      key={col.key}
                      className="px-3 py-2 text-left font-semibold text-slate-500 text-[10px] uppercase tracking-wide"
                    >
                      {col.label}
                    </th>
                  ))
                ) : (
                  <th className="px-3 py-2 text-left font-semibold text-slate-500 text-[10px] uppercase tracking-wide">
                    Data
                  </th>
                )}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {(rows as MapPanelRecord[]).map((row, idx) => (
                <tr key={row.id} className="hover:bg-team-soft transition-colors">
                  <td className="px-3 py-2 text-slate-400 tabular-nums">{idx + 1}</td>
                  {columns.length > 0 ? (
                    columns.map((col) => (
                      <td key={col.key} className="px-3 py-2 text-slate-700 max-w-[160px] truncate">
                        {String(row.data[col.key] ?? "—")}
                      </td>
                    ))
                  ) : (
                    <td className="px-3 py-2 text-slate-600 text-[11px]">
                      {Object.entries(row.data)
                        .map(([k, v]) => `${k}: ${String(v ?? "—")}`)
                        .join(" · ")}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {!showTipasAttendees && (hiddenColumns > 0 || showAllColumns) && (
        <div className="shrink-0 border-t border-slate-100 bg-white px-3 py-1 text-right">
          <button
            type="button"
            className="text-[11px] font-semibold text-team underline"
            onClick={() => setShowAllColumns((v) => !v)}
          >
            {showAllColumns ? "Show fewer columns" : `Show all columns (+${hiddenColumns})`}
          </button>
        </div>
      )}

      {/* Footer */}
      {!isLoading && rows.length > 0 && totalPages > 1 && (
        <div className="shrink-0 border-t border-slate-100 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2">
          <button
            onClick={() => setPage((p) => Math.max(1, p - 1))}
            disabled={page === 1}
            className="rounded px-2 py-1 text-[10px] font-medium text-slate-600 border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            ← Prev
          </button>
          <span className="text-[10px] text-slate-400 tabular-nums">
            {page} / {totalPages}
          </span>
          <button
            onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            disabled={page === totalPages}
            className="rounded px-2 py-1 text-[10px] font-medium text-slate-600 border border-slate-200 hover:bg-slate-100 disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
          >
            Next →
          </button>
        </div>
      )}
    </div>
  );
}
