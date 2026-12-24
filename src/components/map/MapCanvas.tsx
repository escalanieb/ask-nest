import { currentMapSource, useEffectiveMapSource } from "../../stores/useMapSourceStore";
import { geographicPrefix, datasetLayerKey } from "../../lib/datasetQuery";
import { usesDatasetWorkspace } from "../../lib/teamAccess";
import {
  buildDatasetLayer,
  summarizeDatasetArea,
  datasetBoundaryCodes,
} from "../../lib/datasetLayer";
import DatasetCoverage from "./DatasetCoverage";
import { createBoundaryLoader, boundaryAttribution } from "../../services/mapBoundaries";
import BarangayLayer, { BarangayNotice } from "./BarangayLayer";
import {
  TIPAS_GEO_VERSION,
  TIPAS_PLACEMENT_VERSION,
  createTipasPlacer,
  tipasEventMapCode,
  type TipasPlacement,
} from "../../services/tipasPlacement";
import { useAuthStore } from "../../stores/useAuthStore";
import { useEffect, useRef, useState, useCallback, type JSX } from "react";
import {
  MapContainer,
  TileLayer,
  GeoJSON,
  CircleMarker,
  Circle,
  Marker,
  Popup,
  useMapEvents,
} from "react-leaflet";
import { Link } from "react-router-dom";
import type { Layer, PathOptions, LeafletMouseEvent } from "leaflet";
import "leaflet/dist/leaflet.css";
import { useQuery } from "@tanstack/react-query";
import { useMapStore } from "../../stores/useMapStore";
import { useFilterStore } from "../../stores/useFilterStore";
import { useDatasetLayerStore } from "../../stores/useDatasetLayerStore";
import type { ChoroplethSelection } from "../../stores/useDatasetLayerStore";
import { useDisasterStore } from "../../stores/useDisasterStore";
import { useTrayStore } from "../../stores/useTrayStore";
import {
  fetchDataset,
  fetchDatasetLayer,
  fetchMapPanelRecords,
  filterQuery,
} from "../../services/api/datasetApi";
import type { Dataset, LayerDataPoint, LayerResponse } from "../../services/api/datasetApi";
import { disasterApi } from "../../services/api/disasterApi";
import type { DisasterEvent } from "../../services/api/disasterApi";
import {
  fetchTipasEvents,
  fetchTipasAttendeesDistribution,
  type TipasDistributionPoint,
  type TipasEvent,
} from "../../services/api/tipasApi";
import { queryClient } from "../../lib/queryClient";
import NestLogo from "../NestLogo";

// Fix Leaflet default icon paths broken by bundlers
import L from "leaflet";
import iconUrl from "leaflet/dist/images/marker-icon.png";
import iconRetinaUrl from "leaflet/dist/images/marker-icon-2x.png";
import shadowUrl from "leaflet/dist/images/marker-shadow.png";

delete (L.Icon.Default.prototype as unknown as Record<string, unknown>)._getIconUrl;
L.Icon.Default.mergeOptions({ iconUrl, iconRetinaUrl, shadowUrl });

const PH_CENTER: [number, number] = [12.8797, 121.774];
const PH_OVERVIEW_ZOOM = 5;
const PH_BOUNDS: L.LatLngBoundsExpression = [
  [4.3, 114],
  [22, 127.5],
];
// The country itself, used to frame the whole-country view at any container size.
const PH_FIT_BOUNDS = L.latLngBounds([4.5, 116.6], [21.3, 126.8]);

const loadBoundaries = createBoundaryLoader(fetch, `${import.meta.env.BASE_URL}maps/ph-2019/`);
// TIPAS pins are placed independently of the displayed boundary level / centroidMap.
const placeTipasEvent = createTipasPlacer(loadBoundaries);

const GEO_LEVEL_TYPES = {
  region: "Region",
  province: "Province",
  municity: "City/Municipality",
} as const;

// Module-level map instance — set once on mount, kept for future use

// Centroid cache: psgcCode → lat/lng — populated during onEachFeature for municity level
const centroidMap = new Map<string, { lat: number; lng: number }>();

// Active Philippine volcanoes — static list
const PH_VOLCANOES = [
  { name: "Mayon", lat: 13.2575, lng: 123.6853 },
  { name: "Taal", lat: 14.0113, lng: 120.9931 },
  { name: "Bulusan", lat: 12.7693, lng: 124.0547 },
  { name: "Kanlaon", lat: 10.4119, lng: 123.1322 },
  { name: "Pinatubo", lat: 15.1429, lng: 120.3496 },
  { name: "Camiguin de Babuyanes", lat: 18.8333, lng: 121.8581 },
  { name: "Didicas", lat: 19.0797, lng: 122.2025 },
  { name: "Smith Volcano", lat: 20.525, lng: 121.9194 },
  { name: "Musuan", lat: 7.8789, lng: 125.0694 },
  { name: "Ragang", lat: 7.6789, lng: 124.5017 },
  { name: "Apo", lat: 6.988, lng: 125.2711 },
  { name: "Hibok-Hibok", lat: 9.2028, lng: 124.6716 },
  { name: "Leonard Kniaseff", lat: 8.5764, lng: 124.0458 },
  { name: "Parker", lat: 6.11, lng: 124.8886 },
];

// Renders all municity dots for the active choropleth layer
function AllChoroplethDots({ layerData }: { layerData: LayerResponse | undefined }) {
  if (!layerData?.layer_data.length) return null;
  return (
    <>
      {layerData.layer_data.map((pt) => {
        const pos = centroidMap.get(pt.psgc_code);
        if (!pos) return null;
        return (
          <CircleMarker
            key={pt.psgc_code}
            center={[pos.lat, pos.lng]}
            radius={5}
            pathOptions={{
              color: "#ffffff",
              fillColor: "#dc2626",
              fillOpacity: 0.9,
              weight: 1.5,
            }}
          />
        );
      })}
    </>
  );
}

// Renders count numbers on municity centroids
function ChoroplethNumbers({
  layerData,
  level,
}: {
  layerData: LayerResponse | undefined;
  level: "region" | "province" | "municity";
}) {
  if (!layerData?.layer_data.length) return null;
  return (
    <>
      {[...buildDatasetLayer(layerData, level).values()].map((pt) => {
        const pos = centroidMap.get(pt.psgc_code);
        if (!pos) return null;
        const icon = L.divIcon({
          html: `<span class="dataset-count-badge">${pt.count.toLocaleString()}</span>`,
          className: "dataset-count-icon",
          iconSize: [48, 28],
          iconAnchor: [24, 14],
        });
        return (
          <Marker
            key={`num-${pt.psgc_code}`}
            position={[pos.lat, pos.lng]}
            icon={icon}
            interactive={false}
            keyboard={false}
          />
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------
// Disaster layer helpers
// ---------------------------------------------------------------------------

const SEVERITY_COLOR: Record<string, string> = {
  low: "#22c55e", // green
  medium: "#f97316", // orange
  high: "#ef4444", // red
};

function severityColor(s: string): string {
  return SEVERITY_COLOR[s] ?? "#94a3b8";
}

function timeAgo(iso: string | null): string {
  if (!iso) return "";
  const diff = (Date.now() - new Date(iso).getTime()) / 1000;
  if (diff < 3600) return `${Math.round(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.round(diff / 3600)}h ago`;
  return `${Math.round(diff / 86400)}d ago`;
}

// Renders live earthquake markers from the backend API
function EarthquakeLayer() {
  const enabled = useDisasterStore((s) => s.earthquakesEnabled);
  const { data: response } = useQuery({
    queryKey: ["disasters", "earthquake"],
    queryFn: () => disasterApi.list({ type: "earthquake", limit: 200 }),
    enabled,
    staleTime: 1000 * 60 * 10,
    refetchInterval: enabled ? 1000 * 60 * 10 : false,
  });

  if (!enabled) return null;
  const events: DisasterEvent[] = response?.data ?? [];

  return (
    <>
      {events.map((eq) => {
        if (eq.lat === null || eq.lng === null) return null;
        const mag = eq.metrics?.magnitude ?? 1;
        const color = severityColor(eq.severity);
        const label = mag >= 1 ? mag.toFixed(1) : "";
        const size = mag >= 5 ? 30 : mag >= 3 ? 26 : 22;
        const half = size / 2;
        const icon = L.divIcon({
          html: `<div style="width:${size}px;height:${size}px;position:relative;display:flex;align-items:center;justify-content:center;overflow:visible"><div class="disaster-marker__ring" style="position:absolute;inset:0;border-radius:50%;background:${color};opacity:0.45;"></div><div class="disaster-marker__ring disaster-marker__ring--slow" style="position:absolute;inset:0;border-radius:50%;background:${color};opacity:0.25;"></div><div style="position:relative;width:${size}px;height:${size}px;border-radius:50%;background:${color};display:flex;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:9px;font-weight:700;color:#fff;box-shadow:0 4px 14px ${color}80,0 1px 4px rgba(0,0,0,0.22);">${label}</div></div>`,
          className: "",
          iconSize: [size, size],
          iconAnchor: [half, half],
        });
        return (
          <Marker key={eq.external_id} position={[eq.lat, eq.lng]} icon={icon}>
            <Popup>
              <strong>{eq.title}</strong>
              <br />
              {eq.location_label && (
                <span>
                  {eq.location_label}
                  <br />
                </span>
              )}
              {eq.metrics?.depth_km != null && (
                <span>
                  Depth: {eq.metrics.depth_km} km
                  <br />
                </span>
              )}
              <span className="text-xs text-gray-500">{timeAgo(eq.event_started_at)}</span>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}

// Renders GDACS disaster alerts from the backend API
function GdacsLayer() {
  const enabled = useDisasterStore((s) => s.earthquakesEnabled); // will have own toggle in sidebar
  const { data: response } = useQuery({
    queryKey: ["disasters", "gdacs"],
    queryFn: () => disasterApi.list({ source: "GDACS", limit: 100 }),
    enabled,
    staleTime: 1000 * 60 * 15,
    refetchInterval: enabled ? 1000 * 60 * 15 : false,
  });

  if (!enabled) return null;
  const events: DisasterEvent[] = response?.data ?? [];

  return (
    <>
      {events.map((ev) => {
        if (ev.lat === null || ev.lng === null) return null;
        const color = severityColor(ev.severity);
        const gdacsIcon = L.divIcon({
          html: `<div style="width:18px;height:18px;position:relative;display:flex;align-items:center;justify-content:center;overflow:visible"><div class="disaster-marker__ring" style="position:absolute;inset:0;border-radius:50%;background:${color};opacity:0.45;"></div><div class="disaster-marker__ring disaster-marker__ring--slow" style="position:absolute;inset:0;border-radius:50%;background:${color};opacity:0.25;"></div><div style="position:relative;width:18px;height:18px;border-radius:50%;background:${color};box-shadow:0 4px 14px ${color}80,0 1px 4px rgba(0,0,0,0.22);"></div></div>`,
          className: "",
          iconSize: [18, 18],
          iconAnchor: [9, 9],
        });
        return (
          <Marker key={ev.external_id} position={[ev.lat, ev.lng]} icon={gdacsIcon}>
            <Popup>
              <strong>{ev.title}</strong>
              <br />
              {ev.location_label && (
                <span>
                  {ev.location_label}
                  <br />
                </span>
              )}
              <span className="text-xs">Alert: {ev.metrics?.alert_level ?? ev.severity}</span>
              <br />
              <span className="text-xs text-gray-500">{timeAgo(ev.event_started_at)}</span>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}

// Renders ReliefWeb humanitarian reports (PH centroid markers)
function ReliefWebLayer() {
  const enabled = useDisasterStore((s) => s.floodsEnabled); // will have own toggle
  const { data: response } = useQuery({
    queryKey: ["disasters", "reliefweb"],
    queryFn: () => disasterApi.list({ source: "ReliefWeb", limit: 50 }),
    enabled,
    staleTime: 1000 * 60 * 30,
    refetchInterval: false,
  });

  if (!enabled) return null;
  const events: DisasterEvent[] = response?.data ?? [];

  return (
    <>
      {events.map((ev) => {
        if (ev.lat === null || ev.lng === null) return null;
        return (
          <Marker
            key={ev.external_id}
            position={[ev.lat, ev.lng]}
            icon={L.divIcon({
              html: `<div style="width:16px;height:16px;position:relative;display:flex;align-items:center;justify-content:center;overflow:visible"><div class="disaster-marker__ring" style="position:absolute;inset:0;border-radius:50%;background:#3b82f6;opacity:0.45;animation-duration:3s;"></div><div style="position:relative;width:16px;height:16px;border-radius:50%;background:#3b82f6;box-shadow:0 4px 14px rgba(59,130,246,0.65),0 1px 4px rgba(0,0,0,0.22);"></div></div>`,
              className: "",
              iconSize: [16, 16],
              iconAnchor: [8, 8],
            })}
          >
            <Popup maxWidth={300}>
              <div
                style={{
                  fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
                }}
              >
                {ev.metrics?.url ? (
                  <a
                    href={ev.metrics.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      fontSize: "12px",
                      fontWeight: 700,
                      color: "#1d4ed8",
                      textDecoration: "none",
                      lineHeight: 1.3,
                      display: "block",
                      marginBottom: "6px",
                    }}
                    onMouseEnter={(e) => (e.currentTarget.style.textDecoration = "underline")}
                    onMouseLeave={(e) => (e.currentTarget.style.textDecoration = "none")}
                  >
                    {ev.title}
                  </a>
                ) : (
                  <strong
                    style={{
                      fontSize: "12px",
                      display: "block",
                      marginBottom: "6px",
                    }}
                  >
                    {ev.title}
                  </strong>
                )}
                {ev.summary && (
                  <p
                    style={{
                      fontSize: "10px",
                      color: "#475569",
                      margin: "0 0 8px",
                      lineHeight: 1.4,
                    }}
                  >
                    {ev.summary.length > 120 ? ev.summary.slice(0, 120) + "…" : ev.summary}
                  </p>
                )}
                {ev.metrics?.url && (
                  <a
                    href={ev.metrics.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "4px",
                      background: "#3b82f6",
                      color: "#fff",
                      fontSize: "10px",
                      fontWeight: 600,
                      padding: "4px 10px",
                      borderRadius: "6px",
                      textDecoration: "none",
                    }}
                  >
                    Open on ReliefWeb
                    <svg
                      width="10"
                      height="10"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2.5"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    >
                      <path d="M18 13v6a2 2 0 01-2 2H5a2 2 0 01-2-2V8a2 2 0 012-2h6" />
                      <polyline points="15 3 21 3 21 9" />
                      <line x1="10" y1="14" x2="21" y2="3" />
                    </svg>
                  </a>
                )}
              </div>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}

// Renders static Philippine active volcano markers
function VolcanoLayer() {
  const enabled = useDisasterStore((s) => s.volcanoesEnabled);
  if (!enabled) return null;
  return (
    <>
      {PH_VOLCANOES.map((v) => {
        const icon = L.divIcon({
          html: `<div style="width:20px;height:20px;position:relative;display:flex;align-items:center;justify-content:center;overflow:visible"><div class="disaster-marker__ring" style="position:absolute;inset:0;border-radius:50%;background:#7c3aed;opacity:0.45;animation-duration:3.5s;"></div><div class="disaster-marker__ring disaster-marker__ring--slow" style="position:absolute;inset:0;border-radius:50%;background:#7c3aed;opacity:0.25;animation-duration:3.5s;"></div><div style="position:relative;width:20px;height:20px;border-radius:50%;background:#7c3aed;display:flex;align-items:center;justify-content:center;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:11px;font-weight:900;color:#fff;box-shadow:0 4px 14px rgba(124,58,237,0.65),0 1px 4px rgba(0,0,0,0.22);">!</div></div>`,
          className: "",
          iconSize: [20, 20],
          iconAnchor: [10, 10],
        });
        return (
          <Marker key={v.name} position={[v.lat, v.lng]} icon={icon}>
            <Popup>
              <strong>{v.name}</strong>
              <br />
              <span className="text-xs text-gray-500">Active Volcano</span>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}

// Renders live Philippines typhoon markers from the dedicated endpoint
function TyphoonLayer() {
  const enabled = useDisasterStore((s) => s.typhoonsEnabled);
  const { data: response } = useQuery({
    queryKey: ["disasters", "typhoon", "ph"],
    queryFn: () => disasterApi.typhoonPh(50),
    enabled,
    staleTime: 1000 * 60 * 5,
    refetchInterval: enabled ? 1000 * 60 * 5 : false,
  });

  if (!enabled) return null;
  const events: DisasterEvent[] = response?.data ?? [];

  return (
    <>
      {events.map((tc) => {
        if (tc.lat === null || tc.lng === null) return null;

        const color = severityColor(tc.severity);
        const stormName: string = (tc.metrics?.storm_name as string) ?? tc.title;
        const windKph: number | null = (tc.metrics?.wind_speed as number) ?? null;
        const alertLevel: string = (tc.metrics?.alert_level as string) ?? tc.severity;
        const gdacsUrl: string | null = (tc.metrics?.url as string) ?? null;

        // Parse storm bbox for impact zone ring: "lonMin lonMax latMin latMax"
        const rawBbox = (tc.metrics?.storm_bbox as string) ?? "";
        let impactCircle: JSX.Element | null = null;
        if (rawBbox) {
          const [lonMin, lonMax, latMin, latMax] = rawBbox.split(" ").map(parseFloat);
          const centerLat = (latMin + latMax) / 2;
          const centerLng = (lonMin + lonMax) / 2;
          // Approximate radius from bbox height in degrees → km (1° ≈ 111 km)
          const radiusKm = ((latMax - latMin) / 2) * 111;
          // Circle Marker is in pixels (shrinks relative to geographic map when zooming).
          // We import Circle from react-leaflet to represent a fixed geographic circle in meters.
          const radiusMeters = radiusKm * 1000;
          impactCircle = (
            <Circle
              key={`${tc.external_id}-bbox`}
              center={[centerLat, centerLng]}
              radius={radiusMeters}
              pathOptions={{
                color,
                fillColor: color,
                fillOpacity: 0.06,
                weight: 1.5,
                opacity: 0.4,
                dashArray: "6 4",
              }}
            />
          );
        }

        // Spiral typhoon icon using CSS/Unicode
        const size = 36;
        const half = size / 2;
        const tcIcon = L.divIcon({
          html: `<div style="width:${size}px;height:${size}px;position:relative;display:flex;align-items:center;justify-content:center;overflow:visible">
            <div class="disaster-marker__ring" style="position:absolute;inset:-8px;border-radius:50%;background:${color};opacity:0.25;animation-duration:1.8s;"></div>
            <div class="disaster-marker__ring disaster-marker__ring--slow" style="position:absolute;inset:-16px;border-radius:50%;background:${color};opacity:0.12;animation-duration:2.8s;"></div>
            <div style="position:relative;width:${size}px;height:${size}px;border-radius:50%;background:${color};display:flex;align-items:center;justify-content:center;box-shadow:0 4px 18px ${color}90,0 1px 6px rgba(0,0,0,0.3);">
              <span style="font-size:18px;line-height:1;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.4))">🌀</span>
            </div>
            <div style="position:absolute;top:${size + 4}px;left:50%;transform:translateX(-50%);white-space:nowrap;background:${color};color:#fff;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif;font-size:9px;font-weight:800;padding:2px 6px;border-radius:4px;box-shadow:0 2px 6px rgba(0,0,0,0.3);letter-spacing:0.03em">${stormName}</div>
          </div>`,
          className: "",
          iconSize: [size, size],
          iconAnchor: [half, half],
        });

        return (
          <span key={tc.external_id} style={{ display: "contents" }}>
            {impactCircle}
            <Marker position={[tc.lat, tc.lng]} icon={tcIcon}>
              <Popup maxWidth={280}>
                <div
                  style={{
                    fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "6px",
                      marginBottom: "6px",
                    }}
                  >
                    <span style={{ fontSize: "18px" }}>🌀</span>
                    <strong style={{ fontSize: "12px", lineHeight: 1.3 }}>{stormName}</strong>
                  </div>
                  <div
                    style={{
                      display: "inline-block",
                      background:
                        tc.severity === "high"
                          ? "#fee2e2"
                          : tc.severity === "medium"
                            ? "#ffedd5"
                            : "#dcfce7",
                      color,
                      fontSize: "9px",
                      fontWeight: 700,
                      padding: "2px 8px",
                      borderRadius: "999px",
                      marginBottom: "8px",
                      textTransform: "uppercase",
                      letterSpacing: "0.05em",
                    }}
                  >
                    {alertLevel} Alert
                  </div>
                  {windKph != null && (
                    <p
                      style={{
                        fontSize: "11px",
                        margin: "0 0 4px",
                        color: "#374151",
                      }}
                    >
                      💨 Max winds: <strong>{Math.round(windKph)} km/h</strong>
                    </p>
                  )}
                  {tc.location_label && (
                    <p
                      style={{
                        fontSize: "10px",
                        color: "#6b7280",
                        margin: "0 0 4px",
                      }}
                    >
                      📍 {tc.location_label}
                    </p>
                  )}
                  <p
                    style={{
                      fontSize: "10px",
                      color: "#9ca3af",
                      margin: "0 0 8px",
                    }}
                  >
                    {timeAgo(tc.event_started_at)} · GDACS
                  </p>
                  {gdacsUrl && (
                    <a
                      href={gdacsUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      style={{
                        display: "inline-flex",
                        alignItems: "center",
                        gap: "4px",
                        background: color,
                        color: "#fff",
                        fontSize: "10px",
                        fontWeight: 600,
                        padding: "4px 10px",
                        borderRadius: "6px",
                        textDecoration: "none",
                      }}
                    >
                      View on GDACS ↗
                    </a>
                  )}
                </div>
              </Popup>
            </Marker>
          </span>
        );
      })}
    </>
  );
}

// Placeholder for flood overlay
function FloodLayer() {
  const enabled = useDisasterStore((s) => s.floodsEnabled);
  if (!enabled) return null;
  return null; // Flood data integration pending
}

// Registers map click handler for background deselect
function MapInstanceCapture({ datasetWorkspace }: { datasetWorkspace: boolean }) {
  useMapEvents({
    click() {
      useMapStore.getState().setSelectedLocation(null);
      useFilterStore.getState().setActiveRegion(null);
      if (datasetWorkspace) useMapStore.getState().setMapAreaLevel("region");
      useDatasetLayerStore.getState().setChoroplethSelection(null);
    },
  });
  return null;
}

interface GeoFeatureProperties {
  ADM1_PCODE?: string;
  ADM2_PCODE?: string;
  ADM3_PCODE?: string;
  ADM1_EN?: string;
  ADM2_EN?: string;
  ADM3_EN?: string;
  name?: string;
}

const defaultStyle: PathOptions = {
  color: "#94a3b8",
  weight: 1,
  fillColor: "#cbd5e1",
  fillOpacity: 0.35,
};

const hoverStyle: PathOptions = {
  fillColor: "#fca5a5",
  fillOpacity: 0.5,
  weight: 1.5,
  color: "#dc2626",
};

const selectedStyle: PathOptions = {
  fillColor: "#ef4444",
  fillOpacity: 0.35,
  weight: 2,
  color: "#b91c1c",
};

// ---------------------------------------------------------------------------
// Choropleth colour scale (light red → deep red) — 5 buckets
// ---------------------------------------------------------------------------
const CHOROPLETH_COLORS = [
  "#fee2e2", // red-100
  "#fca5a5", // red-300
  "#f87171", // red-400
  "#dc2626", // red-600
  "#991b1b", // red-800
];

function choroplethStyle(
  psgcCode: string,
  layerMap: Map<string, LayerDataPoint>,
  maxVal: number,
): PathOptions {
  const point = layerMap.get(psgcCode);
  if (!point || maxVal === 0)
    return {
      ...defaultStyle,
      fillColor: CHOROPLETH_COLORS[0],
      fillOpacity: 0.5,
    };
  const ratio = point.display_value / maxVal;
  const idx = Math.min(Math.floor(ratio * CHOROPLETH_COLORS.length), CHOROPLETH_COLORS.length - 1);
  return {
    color: "#dc2626",
    weight: 1,
    fillColor: CHOROPLETH_COLORS[idx],
    fillOpacity: 0.65,
  };
}

// ---------------------------------------------------------------------------
// Module-level helper: read fresh choropleth style from query cache.
// Used in mouse-event handlers to avoid stale-closure bugs.
// ---------------------------------------------------------------------------
function tipasMaximum(points: TipasDistributionPoint[], level: string): number {
  const counts = new Map<string, number>();
  const length = level === "region" ? 2 : level === "province" ? 4 : 6;
  for (const point of points) {
    const key = point.psgc_code.slice(0, length);
    counts.set(key, (counts.get(key) ?? 0) + point.count);
  }
  return Math.max(1, ...counts.values());
}

function getChoroplethStyleFromCache(psgcCode: string): PathOptions {
  const showChoropleth = useMapStore.getState().showChoropleth;
  const showTipasAttendees =
    currentMapSource() === "tipas" &&
    useMapStore.getState().showChoropleth &&
    useAuthStore.getState().user?.capabilities?.includes("tipas.use") &&
    useFilterStore.getState().showTipasAttendees;
  const level = useMapStore.getState().mapAreaLevel;

  if (showTipasAttendees && showChoropleth) {
    const selectedEventId = useFilterStore.getState().selectedTipasEventId;
    const cachedDistribution = queryClient.getQueryData<TipasDistributionPoint[]>([
      "tipas-attendees-distribution",
      selectedEventId,
    ]);
    const prefixFilter = geographicPrefix(useFilterStore.getState());
    const distribution = prefixFilter
      ? cachedDistribution?.filter((point) => point.psgc_code.startsWith(prefixFilter))
      : cachedDistribution;
    if (distribution?.length) {
      const tipasMap = new Map(distribution.map((d) => [d.psgc_code, d.count]));
      const tipasMaxVal = tipasMaximum(distribution, level);

      const prefix =
        level === "region"
          ? psgcCode.substring(0, 2)
          : level === "province"
            ? psgcCode.substring(0, 4)
            : psgcCode;

      let count = 0;
      for (const [key, val] of tipasMap.entries()) {
        if (key.startsWith(prefix)) count += val;
      }

      if (count === 0) {
        return {
          ...defaultStyle,
          fillColor: CHOROPLETH_COLORS[0],
          fillOpacity: 0.5,
        };
      }

      const ratio = count / tipasMaxVal;
      const idx = Math.min(
        Math.floor(ratio * CHOROPLETH_COLORS.length),
        CHOROPLETH_COLORS.length - 1,
      );
      return {
        color: "#ef4444",
        weight: 1,
        fillColor: CHOROPLETH_COLORS[idx],
        fillOpacity: 0.65,
      };
    }
    return defaultStyle;
  }

  const layerId =
    currentMapSource() === "imported" ? useDatasetLayerStore.getState().activeLayerDatasetId : null;
  if (!layerId || !showChoropleth) return defaultStyle;

  const datasetWorkspace = usesDatasetWorkspace(useAuthStore.getState().user);
  const dataset = queryClient.getQueryData<Dataset>(["dataset", layerId]);
  if (
    datasetWorkspace &&
    (!dataset?.is_active || (dataset.political_entry && dataset.layer_config.show_on_map === false))
  ) {
    return defaultStyle;
  }
  const key = datasetWorkspace
    ? ["layer", layerId, {}, geographicPrefix(useFilterStore.getState())]
    : datasetLayerKey(layerId);
  const cached = queryClient.getQueryData<LayerResponse>(key);
  if (!cached?.layer_data.length) return defaultStyle;

  const m = buildDatasetLayer(cached, level);
  const mv = Math.max(...Array.from(m.values(), (point) => point.display_value), 1);
  return choroplethStyle(psgcCode, m, mv);
}

async function eventAreaCentre(code: string) {
  const area = code.endsWith("00000") ? code : code.slice(0, 6) + "000";
  const level = area.endsWith("0000000")
    ? "region"
    : area.endsWith("00000")
      ? "province"
      : "municity";
  const collection = await loadBoundaries(
    level,
    level === "region" ? undefined : area.slice(0, 2) + "0000000",
    level === "municity" ? area.slice(0, 4) + "00000" : undefined,
  );
  const field =
    level === "region" ? "ADM1_PCODE" : level === "province" ? "ADM2_PCODE" : "ADM3_PCODE";
  const feature = collection?.features.find(
    (feature) => String(feature.properties?.[field] ?? "").replace(/^PH/, "") === area,
  );
  if (!feature) return null;
  const center = L.geoJSON(feature).getBounds().getCenter();
  return { lat: center.lat, lng: center.lng };
}

function ImportedEventVenue({ data }: { data: LayerResponse | undefined }) {
  const meta = data?.dataset.event_metadata;
  const exact = meta?.latitude != null && meta?.longitude != null;
  const { data: areaCentre } = useQuery({
    queryKey: ["event-venue-area", meta?.venue_psgc],
    queryFn: () => eventAreaCentre(meta!.venue_psgc!),
    enabled: !!meta?.venue_psgc && !exact,
    staleTime: 86_400_000,
  });
  if (!meta) return null;
  const point = exact
    ? { lat: meta.latitude!, lng: meta.longitude! }
    : meta.venue_psgc
      ? areaCentre
      : undefined;
  if (!point) return null;
  return (
    <CircleMarker
      center={[point.lat, point.lng]}
      radius={9}
      pathOptions={{ color: "#0f172a", fillColor: "#fff", fillOpacity: 1 }}
    >
      <Popup>
        <strong>{meta.name}</strong>
        <p>
          {meta.date} · {meta.venue}
        </p>
        <p>
          {meta.category} · {meta.organizer} · {meta.status}
        </p>
        <p>
          {exact ? "Supplied venue coordinates" : "Approximate area centre"}. Event venue; attendees
          are shaded by residence.
        </p>
        <p>{data?.summary?.total ?? 0} filtered attendees</p>
        <Link to={"/datasets/" + data!.dataset.id + "/records"}>View filtered records</Link>
      </Popup>
    </CircleMarker>
  );
}

type TipasEventGroup = { pos: TipasPlacement; events: TipasEvent[] };

function useTipasEventLocations(enabled: boolean, selectedEventId: number | null, prefix?: string) {
  const {
    data: events = [],
    refetch: retryEvents,
    isFetching: isFetchingEvents,
  } = useQuery({
    queryKey: ["tipas-events"],
    queryFn: fetchTipasEvents,
    enabled,
    staleTime: 1000 * 60 * 5,
  });

  const candidates = enabled
    ? events
        .filter((event) => selectedEventId === null || event.id === selectedEventId)
        .map((event) => ({ event, code: tipasEventMapCode(event) }))
        .filter(({ code }) => !code || !prefix || code.startsWith(prefix))
    : [];

  const codes = [
    ...new Set(candidates.map(({ code }) => code).filter((code) => code !== null)),
  ].sort();
  const {
    data: placements,
    isError: placementError,
    isFetching: isFetchingPlacements,
    refetch: retryPlacements,
  } = useQuery({
    queryKey: ["tipas-placements", TIPAS_GEO_VERSION, TIPAS_PLACEMENT_VERSION, codes],
    queryFn: async () =>
      Object.fromEntries(
        await Promise.all(codes.map(async (code) => [code, await placeTipasEvent(code)] as const)),
      ),
    enabled: enabled && codes.length > 0,
    staleTime: 1000 * 60 * 5,
  });

  const groups: Record<string, TipasEventGroup> = {};
  const unmapped: TipasEvent[] = [];
  for (const { event, code } of candidates) {
    const pos = code ? placements?.[code] : null;
    if (pos) {
      (groups[`${pos.areaCode}:${pos.accuracy}`] ??= { pos, events: [] }).events.push(event);
    } else if (!code || pos === null) {
      unmapped.push(event);
    }
  }
  return {
    groups,
    unmapped,
    placementError,
    isFetching: isFetchingEvents || isFetchingPlacements,
    retry: () => {
      void retryEvents();
      if (codes.length) void retryPlacements();
    },
  };
}

function TipasEventsLayer({ groups }: { groups: Record<string, TipasEventGroup> }) {
  return (
    <>
      {Object.entries(groups).map(([psgcCode, { pos, events: cityEvents }]) => {
        const count = cityEvents.length;

        // Custom icon displaying the number of events if > 1
        const icon = L.divIcon({
          html: `<div style="width:28px;height:28px;position:relative;display:flex;align-items:center;justify-content:center;overflow:visible">
            <div class="disaster-marker__ring" style="position:absolute;inset:-4px;border-radius:50%;background:#ef4444;opacity:0.35;animation-duration:2.5s;"></div>
            <div style="position:relative;width:28px;height:28px;border-radius:50%;background:#ef4444;display:flex;align-items:center;justify-content:center;box-shadow:0 3px 10px rgba(239,68,68,0.5),0 1px 3px rgba(0,0,0,0.22);border:2px solid #fff;">
              <span style="font-size:11px;line-height:1;font-weight:bold;color:#fff">${count > 1 ? count : "📅"}</span>
            </div>
          </div>`,
          className: "",
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        });

        return (
          <Marker key={psgcCode} position={[pos.lat, pos.lng]} icon={icon}>
            <Popup maxWidth={320}>
              <div
                style={{
                  fontFamily: "-apple-system,BlinkMacSystemFont,'Segoe UI',sans-serif",
                  padding: "2px",
                }}
                className="w-full"
              >
                <strong
                  style={{
                    fontSize: "14px",
                    display: "block",
                    marginBottom: "6px",
                    color: "#1e293b",
                  }}
                  className="border-b border-slate-100 pb-1.5"
                >
                  {count > 1 ? `${count} events` : cityEvents[0].name}
                </strong>

                <div
                  style={{ maxHeight: "220px", overflowY: "auto" }}
                  className="space-y-4 divide-y divide-slate-100 pr-1 scrollbar-thin"
                >
                  {cityEvents.map((evt, idx) => (
                    <div
                      key={evt.id}
                      style={{ paddingTop: idx > 0 ? "10px" : "0" }}
                      className="first:pt-0"
                    >
                      {count > 1 && (
                        <span
                          style={{
                            fontSize: "12px",
                            fontWeight: 750,
                            color: "#ef4444",
                            display: "block",
                            marginBottom: "4px",
                          }}
                        >
                          {evt.name}
                        </span>
                      )}
                      {evt.description && (
                        <p
                          style={{
                            fontSize: "11px",
                            color: "#64748b",
                            margin: "0 0 6px",
                            lineHeight: "1.4",
                          }}
                        >
                          {evt.description}
                        </p>
                      )}
                      <div style={{ fontSize: "11px", color: "#334155" }} className="space-y-1">
                        <p>
                          Approximate {pos.accuracy}-level location:{" "}
                          <span className="font-semibold text-slate-700">
                            {evt.location ?? "Unknown"}
                          </span>
                        </p>
                        <p>
                          📅 Date:{" "}
                          <span className="font-medium">
                            {new Date(evt.start_time).toLocaleDateString()}
                          </span>
                        </p>
                        <p>
                          👥 Registered:{" "}
                          <span className="font-bold text-red-600">{evt.registered_count}</span> |
                          ✅ Checked-in:{" "}
                          <span className="font-bold text-green-600">{evt.checked_in_count}</span>
                        </p>
                      </div>
                      <div style={{ marginTop: "8px" }}>
                        <button
                          onClick={() => {
                            useFilterStore.getState().setSelectedTipasEventId(evt.id);
                            useFilterStore.getState().setShowTipasAttendees(true);
                            useTrayStore.getState().show("results");
                          }}
                          style={{
                            width: "100%",
                            textAlign: "center",
                            borderRadius: "5px",
                            background: "#ef4444",
                            color: "#fff",
                            fontSize: "10px",
                            fontWeight: 600,
                            padding: "4px 8px",
                            cursor: "pointer",
                            border: "none",
                          }}
                        >
                          View Attendees Distribution
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </Popup>
          </Marker>
        );
      })}
    </>
  );
}

// ---------------------------------------------------------------------------
// Leaflet Map Pan/Zoom Controller
// ---------------------------------------------------------------------------
import { useMap } from "react-leaflet";

function MapPanZoomController({ datasetWorkspace }: { datasetWorkspace: boolean }) {
  const map = useMap();
  const selectedLocation = useMapStore((s) => s.selectedLocation);
  const hasLocation = !!(selectedLocation?.lat && selectedLocation?.lng);
  // The whole country shows until an area is chosen.
  const showOverview = useFilterStore((s) =>
    datasetWorkspace ? !s.activeRegion : !s.activeRegion && !hasLocation,
  );
  const overviewRef = useRef(showOverview);

  // Leaflet clamps the fit to the current zoom floor, so lift it before measuring.
  const countryZoom = useCallback(() => {
    if (datasetWorkspace) map.setMinZoom(0);
    return map.getBoundsZoom(PH_FIT_BOUNDS);
  }, [map, datasetWorkspace]);

  const fitCountry = useCallback(() => {
    if (!map.getContainer().clientWidth || !map.getContainer().clientHeight) return;
    map.invalidateSize({ animate: false });
    const zoom = countryZoom();
    if (datasetWorkspace) map.setMinZoom(zoom);
    map.setView(PH_FIT_BOUNDS.getCenter(), zoom, { animate: false });
  }, [map, datasetWorkspace, countryZoom]);

  useEffect(() => {
    overviewRef.current = showOverview;
  }, [showOverview]);

  // Re-measure whenever the container changes size, such as when the panel dock opens.
  useEffect(() => {
    const el = map.getContainer();
    const observer = new ResizeObserver(() => {
      if (!el.clientWidth || !el.clientHeight) return;
      if (overviewRef.current) {
        fitCountry();
      } else {
        map.invalidateSize({ animate: false });
        if (datasetWorkspace) {
          const floor = countryZoom();
          map.setMinZoom(floor);
        }
      }
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, [map, datasetWorkspace, fitCountry, countryZoom]);

  useEffect(() => {
    if (showOverview) {
      fitCountry();
    } else if (selectedLocation?.lat && selectedLocation?.lng) {
      // Zoom levels: 8 for Region, 9 for Province, 11 for City/Municity
      const zoomLevel =
        selectedLocation.type === "Region" ? 8 : selectedLocation.type === "Province" ? 9 : 11;
      map.setView([selectedLocation.lat, selectedLocation.lng], zoomLevel, {
        animate: !window.matchMedia("(prefers-reduced-motion: reduce)").matches,
        duration: 1.2,
      });
    }
    return () => {
      if (map.getPane("mapPane")) map.stop();
    };
  }, [selectedLocation, map, showOverview, fitCountry]);

  return null;
}

export default function MapCanvas({ datasetWorkspace = false }: { datasetWorkspace?: boolean }) {
  const selectedLocation = useMapStore((s) => s.selectedLocation);
  const setSelectedLocation = useMapStore((s) => s.setSelectedLocation);
  const mapAreaLevel = useMapStore((s) => s.mapAreaLevel);
  const showChoropleth = useMapStore((s) => s.showChoropleth);
  const showDots = useMapStore((s) => s.showDots);
  const showNumbers = useMapStore((s) => s.showNumbers);
  const activeRegion = useFilterStore((s) => s.activeRegion);
  const activeProvince = useFilterStore((s) => s.activeProvince);
  const activeCityMuni = useFilterStore((s) => s.activeCityMuni);
  // Bumped after every addData() so the choropleth style effect reruns immediately
  const [geoVersion, setGeoVersion] = useState(0);

  // Sync active dropdown selection to selectedLocation (which sets lat/lng for map flying)
  useEffect(() => {
    const selectedLevel = activeCityMuni ? "municity" : activeProvince ? "province" : "region";
    const targetLevel = datasetWorkspace ? selectedLevel : mapAreaLevel;
    const targetCode =
      targetLevel === "municity"
        ? activeCityMuni
        : targetLevel === "province"
          ? activeProvince
          : activeRegion;

    if (!targetCode) {
      setSelectedLocation(null);
      return;
    }

    const pos = centroidMap.get(targetCode);
    if (pos) {
      setSelectedLocation({
        psgcCode: targetCode,
        name: "Selected Location",
        type: GEO_LEVEL_TYPES[targetLevel],
        lat: pos.lat,
        lng: pos.lng,
      });
    }
  }, [
    activeCityMuni,
    activeProvince,
    activeRegion,
    mapAreaLevel,
    geoVersion,
    datasetWorkspace,
    setSelectedLocation,
  ]);

  const canUseDatasets = useAuthStore((s) => !!s.user?.capabilities?.includes("datasets.use"));
  const selectedDatasetId = useDatasetLayerStore((s) => s.activeLayerDatasetId);
  const source = useEffectiveMapSource();
  const { data: workspaceDataset } = useQuery({
    queryKey: ["dataset", selectedDatasetId],
    queryFn: () => fetchDataset(selectedDatasetId!),
    enabled: datasetWorkspace && !!selectedDatasetId,
    staleTime: 1000 * 60 * 5,
  });
  const tableOnly =
    datasetWorkspace &&
    workspaceDataset?.political_entry &&
    workspaceDataset.layer_config.show_on_map === false;
  const activeLayerDatasetId =
    source === "imported" &&
    canUseDatasets &&
    !tableOnly &&
    (!datasetWorkspace || workspaceDataset?.is_active)
      ? selectedDatasetId
      : null;
  const allFilters = useDatasetLayerStore((s) => s.filtersByDataset);
  const datasetFilters =
    activeLayerDatasetId && !datasetWorkspace ? (allFilters[activeLayerDatasetId] ?? {}) : {};
  const geoFilters = useFilterStore();
  const datasetPrefix = geographicPrefix(geoFilters);
  const choroplethSelection = useDatasetLayerStore((s) => s.choroplethSelection);
  const setChoroplethSelection = useDatasetLayerStore((s) => s.setChoroplethSelection);
  const geoJsonRef = useRef<L.GeoJSON | null>(null);
  const [geoReady, setGeoReady] = useState(false);
  const attachGeoJson = useCallback((layer: L.GeoJSON | null) => {
    geoJsonRef.current = layer;
    if (layer) setGeoReady(true);
  }, []);
  const [geoLoading, setGeoLoading] = useState(false);
  const [loadedBoundaries, setLoadedBoundaries] = useState<{ level: string; codes: Set<string> }>(
    () => ({ level: "", codes: new Set() }),
  );
  const [geoError, setGeoError] = useState<string | null>(null);
  const [loadKey, setLoadKey] = useState(0);

  // Draggable popup position (set when a choropleth area is clicked)
  const [dragPosition, setDragPosition] = useState<{
    selection: ChoroplethSelection;
    x: number;
    y: number;
  } | null>(null);
  const popupPos =
    choroplethSelection &&
    (dragPosition?.selection === choroplethSelection
      ? dragPosition
      : {
          x: Math.max(8, choroplethSelection.x - 120),
          y: Math.max(8, choroplethSelection.y - 200),
        });
  const dragState = useRef<{
    startX: number;
    startY: number;
    origX: number;
    origY: number;
  } | null>(null);

  // Fetch choropleth layer data
  const {
    data: layerData,
    isFetching: layerLoading,
    isError: layerError,
    refetch: retryLayer,
  } = useQuery({
    queryKey: ["layer", activeLayerDatasetId, datasetFilters, datasetPrefix],
    queryFn: () => fetchDatasetLayer(activeLayerDatasetId!, datasetFilters, datasetPrefix),
    enabled: !!activeLayerDatasetId,
    staleTime: 1000 * 60 * 5,
  });

  const canUseTipas = useAuthStore((s) => !!s.user?.capabilities?.includes("tipas.use"));
  const tipasEventsSelected = useFilterStore((s) => s.showTipasEvents);
  const tipasAttendeesSelected = useFilterStore((s) => s.showTipasAttendees);
  const showTipasEvents =
    source === "tipas" && canUseTipas && (tipasEventsSelected || !tipasAttendeesSelected);
  const showTipasAttendees = source === "tipas" && canUseTipas && tipasAttendeesSelected;
  const selectedTipasEventId = useFilterStore((s) => s.selectedTipasEventId);
  const tipasEventLocations = useTipasEventLocations(
    showTipasEvents,
    selectedTipasEventId,
    datasetPrefix,
  );

  // Fetch TIPAS distribution data
  const {
    data: unfilteredTipasDistribution = [],
    isError: tipasDistributionError,
    refetch: retryDistribution,
  } = useQuery({
    queryKey: ["tipas-attendees-distribution", selectedTipasEventId],
    queryFn: () => fetchTipasAttendeesDistribution(selectedTipasEventId ?? undefined),
    enabled: showTipasAttendees,
    staleTime: 1000 * 30,
  });

  const tipasDistribution = datasetPrefix
    ? unfilteredTipasDistribution.filter((point) => point.psgc_code.startsWith(datasetPrefix))
    : unfilteredTipasDistribution;
  const tipasMaxVal = tipasMaximum(tipasDistribution, mapAreaLevel);

  const layerMap = useCallback((): Map<string, LayerDataPoint> => {
    return layerData ? buildDatasetLayer(layerData, mapAreaLevel) : new Map();
  }, [layerData, mapAreaLevel]);

  const maxVal = Math.max(...Array.from(layerMap().values(), (point) => point.display_value), 1);

  // Counts include all matching active records, including locations the map cannot draw.
  // Share the same query as the records panel to avoid a second request when it is open.
  const areaPrefix = choroplethSelection?.prefix;
  const {
    data: areaRecords,
    isError: areaCountError,
    refetch: retryAreaCount,
  } = useQuery({
    queryKey: ["map-panel-records", activeLayerDatasetId, areaPrefix, 1, datasetFilters],
    queryFn: () => fetchMapPanelRecords(activeLayerDatasetId!, areaPrefix, 1, datasetFilters),
    enabled: !!activeLayerDatasetId && !!areaPrefix,
    staleTime: 30_000,
  });
  const popupCount = activeLayerDatasetId ? areaRecords?.total : choroplethSelection?.count;

  // Geography clicks may fetch a different subset after the popup opens.
  useEffect(() => {
    const selection = useDatasetLayerStore.getState().choroplethSelection;
    if (!selection || !activeLayerDatasetId || !layerData || layerLoading) return;
    const details = summarizeDatasetArea(layerData.layer_data, selection.prefix);
    if (
      selection.count !== details.count ||
      JSON.stringify(selection.tooltip) !== JSON.stringify(details.tooltip)
    ) {
      useDatasetLayerStore.getState().setChoroplethSelection({ ...selection, ...details });
    }
  }, [layerData, layerLoading, activeLayerDatasetId, choroplethSelection?.prefix]);

  // Re-apply styles when selectedLocation, layer data, or TIPAS distribution changes
  useEffect(() => {
    if (!geoJsonRef.current) return;
    const lm = layerMap();
    geoJsonRef.current.eachLayer((layer) => {
      const l = layer as L.Path & { feature?: GeoJSON.Feature };
      const props = l.feature?.properties as GeoFeatureProperties | undefined;
      // Pick the PCODE that matches the current level
      const rawCode =
        mapAreaLevel === "region"
          ? (props?.ADM1_PCODE ?? "")
          : mapAreaLevel === "province"
            ? (props?.ADM2_PCODE ?? "")
            : (props?.ADM3_PCODE ?? props?.ADM2_PCODE ?? "");
      const code = rawCode.startsWith("PH") ? rawCode.slice(2) : rawCode;

      let styleToApply = defaultStyle;
      if (code === selectedLocation?.psgcCode) {
        styleToApply = selectedStyle;
      } else if (showTipasAttendees && showChoropleth) {
        // Calculate counts based on map level prefix
        const prefix =
          mapAreaLevel === "region"
            ? code.substring(0, 2)
            : mapAreaLevel === "province"
              ? code.substring(0, 4)
              : code;
        let count = 0;
        for (const point of tipasDistribution) {
          if (point.psgc_code.startsWith(prefix)) count += point.count;
        }

        if (count === 0) {
          styleToApply = {
            ...defaultStyle,
            fillColor: CHOROPLETH_COLORS[0],
            fillOpacity: 0.5,
          };
        } else {
          const ratio = count / tipasMaxVal;
          const idx = Math.min(
            Math.floor(ratio * CHOROPLETH_COLORS.length),
            CHOROPLETH_COLORS.length - 1,
          );
          styleToApply = {
            color: "#ef4444",
            weight: 1,
            fillColor: CHOROPLETH_COLORS[idx],
            fillOpacity: 0.65,
          };
        }
      } else if (activeLayerDatasetId && showChoropleth) {
        styleToApply = choroplethStyle(code, lm, maxVal);
      }

      l.setStyle(styleToApply);
    });
  }, [
    selectedLocation,
    mapAreaLevel,
    layerData,
    activeLayerDatasetId,
    showChoropleth,
    maxVal,
    layerMap,
    geoVersion,
    showTipasAttendees,
    tipasDistribution,
    tipasMaxVal,
  ]);

  // Load GeoJSON whenever level or (for municity) activeRegion changes
  useEffect(() => {
    let cancelled = false;

    async function load() {
      if (!geoJsonRef.current) return;

      setGeoLoading(true);
      setGeoError(null);

      try {
        if (mapAreaLevel === "region") {
          const data = await loadBoundaries("region");
          if (cancelled) return;
          if (!data || data.features.length === 0) {
            setGeoError("Could not load region boundaries. Check your connection and try again.");
            return;
          }
          geoJsonRef.current.clearLayers();
          geoJsonRef.current.addData(data);
          setLoadedBoundaries({
            level: mapAreaLevel,
            codes: datasetBoundaryCodes(data, mapAreaLevel),
          });
          setGeoVersion((v) => v + 1);
        } else if (mapAreaLevel === "province") {
          const merged = await loadBoundaries("province");
          if (cancelled) return;
          if (merged.features.length === 0) {
            setGeoError("Could not load province boundaries. Check your connection and try again.");
            return;
          }
          geoJsonRef.current.clearLayers();
          geoJsonRef.current.addData(merged);
          setLoadedBoundaries({
            level: mapAreaLevel,
            codes: datasetBoundaryCodes(merged, mapAreaLevel),
          });
          setGeoVersion((v) => v + 1);
        } else if (mapAreaLevel === "municity") {
          if (!activeRegion) {
            geoJsonRef.current.clearLayers();
            setLoadedBoundaries({ level: mapAreaLevel, codes: new Set() });
            setGeoLoading(false);
            return;
          }
          const merged = await loadBoundaries("municity", activeRegion);
          if (cancelled) return;
          if (merged.features.length === 0) {
            setGeoError(
              "Could not load city/municipality boundaries. Check your connection and try again.",
            );
            return;
          }
          centroidMap.clear();
          geoJsonRef.current.clearLayers();
          geoJsonRef.current.addData(merged);
          setLoadedBoundaries({
            level: mapAreaLevel,
            codes: datasetBoundaryCodes(merged, mapAreaLevel),
          });
          setGeoVersion((v) => v + 1);
        }
      } catch (error) {
        if (!cancelled)
          setGeoError(
            error instanceof Error ? error.message : "Could not load local boundaries. Retry.",
          );
      } finally {
        if (!cancelled) setGeoLoading(false);
      }
    }

    load();
    return () => {
      cancelled = true;
    };
  }, [mapAreaLevel, activeRegion, loadKey, geoReady]);

  // onEachFeature is captured by Leaflet at layer-creation time and reused for
  // all subsequent addData() calls. Use getState() throughout to avoid stale
  // closures — the ref object itself is stable across renders.
  function onEachFeature(feature: GeoJSON.Feature, layer: Layer) {
    const props = feature.properties as GeoFeatureProperties;

    // Read level at bind time (called synchronously during addData)
    const level = useMapStore.getState().mapAreaLevel;

    // Pick the area PCODE for this level
    const areaRaw =
      level === "region"
        ? (props.ADM1_PCODE ?? "")
        : level === "province"
          ? (props.ADM2_PCODE ?? "")
          : (props.ADM3_PCODE ?? props.ADM2_PCODE ?? "");
    const psgcCode = areaRaw.startsWith("PH") ? areaRaw.slice(2) : areaRaw;

    // Human-readable name for this level
    const name =
      level === "region"
        ? (props.ADM1_EN ?? props.name ?? "Unknown")
        : level === "province"
          ? (props.ADM2_EN ?? props.ADM1_EN ?? props.name ?? "Unknown")
          : (props.ADM3_EN ?? props.ADM2_EN ?? props.name ?? "Unknown");

    // For province/municity features, also capture the parent region code
    const regionRaw = props.ADM1_PCODE ?? "";
    const regionCode = regionRaw.startsWith("PH") ? regionRaw.slice(2) : regionRaw;

    // Store centroid for dot rendering (all levels).
    // Use true polygon centroid (average of all vertices) instead of bounding-box
    // center — bounding-box midpoints can fall outside irregular polygons (e.g. Taguig).
    const geom = feature.geometry;
    // Only Polygon and MultiPolygon have a .coordinates array (GeometryCollection does not)
    const geomCoords =
      geom?.type === "Polygon" || geom?.type === "MultiPolygon" ? geom.coordinates : null;
    if (geomCoords) {
      // Flatten all [lng, lat] pairs from Polygon or MultiPolygon geometries
      const flatCoords: [number, number][] = [];
      const flatRings = (rings: unknown): void => {
        if (!Array.isArray(rings)) return;
        if (typeof rings[0] === "number") {
          // It's a single coordinate pair [lng, lat]
          flatCoords.push(rings as [number, number]);
        } else {
          for (const child of rings as unknown[]) flatRings(child);
        }
      };
      flatRings(geomCoords);
      if (flatCoords.length > 0) {
        let sumLat = 0,
          sumLng = 0;
        for (const [lng, lat] of flatCoords) {
          sumLat += lat;
          sumLng += lng;
        }
        centroidMap.set(psgcCode, {
          lat: sumLat / flatCoords.length,
          lng: sumLng / flatCoords.length,
        });
      }
    } else {
      // Fallback to bounding box if geometry type is not Polygon/MultiPolygon
      const bounds = (layer as L.Polygon).getBounds?.();
      if (bounds) {
        const c = bounds.getCenter();
        centroidMap.set(psgcCode, { lat: c.lat, lng: c.lng });
      }
    }

    const path = layer as L.Path;

    path.on("mouseover", () => {
      const isSelected = useMapStore.getState().selectedLocation?.psgcCode === psgcCode;
      if (!isSelected) path.setStyle(hoverStyle);
    });

    path.on("mouseout", () => {
      const isSelected = useMapStore.getState().selectedLocation?.psgcCode === psgcCode;
      if (!isSelected) {
        // Restore correct style: choropleth (from cache), or default
        path.setStyle(getChoroplethStyleFromCache(psgcCode));
      }
    });

    path.on("click", (e: LeafletMouseEvent) => {
      L.DomEvent.stopPropagation(e);

      geoJsonRef.current?.eachLayer((l) => {
        (l as L.Path).setStyle(defaultStyle);
      });
      path.setStyle(selectedStyle);

      const bounds = (layer as L.Polygon).getBounds();
      const center = bounds.getCenter();
      const level = useMapStore.getState().mapAreaLevel;

      useMapStore.getState().setSelectedLocation({
        psgcCode,
        name,
        type: GEO_LEVEL_TYPES[level],
        lat: center.lat,
        lng: center.lng,
      });

      // Store selection for the draggable choropleth popup + dot marker
      const dsId =
        currentMapSource() === "imported"
          ? useDatasetLayerStore.getState().activeLayerDatasetId
          : null;
      const tipasActive =
        currentMapSource() === "tipas" &&
        useMapStore.getState().showChoropleth &&
        useAuthStore.getState().user?.capabilities?.includes("tipas.use") &&
        useFilterStore.getState().showTipasAttendees;

      if (tipasActive) {
        const distribution =
          queryClient.getQueryData<TipasDistributionPoint[]>([
            "tipas-attendees-distribution",
            useFilterStore.getState().selectedTipasEventId,
          ]) ?? [];

        const prefix =
          level === "region"
            ? psgcCode.substring(0, 2)
            : level === "province"
              ? psgcCode.substring(0, 4)
              : psgcCode.substring(0, 6); // Include barangays within the city.

        let count = 0;
        for (const pt of distribution) {
          if (pt.psgc_code.startsWith(prefix)) {
            count += pt.count;
          }
        }

        useDatasetLayerStore.getState().setChoroplethSelection({
          psgcCode,
          prefix,
          name,
          lat: center.lat,
          lng: center.lng,
          count,
          tooltip: {
            "TIPAS Attendees": {
              Total: count,
            },
          },
          x: e.containerPoint.x,
          y: e.containerPoint.y,
        } satisfies ChoroplethSelection);
      } else if (dsId && !datasetWorkspace) {
        const cached = queryClient.getQueryData<LayerResponse>(datasetLayerKey(dsId));
        // Aggregate all records whose psgc_code starts with the area prefix
        const prefix =
          level === "region"
            ? psgcCode.substring(0, 2)
            : level === "province"
              ? psgcCode.substring(0, 4)
              : psgcCode.substring(0, 6); // Include barangays within the city.
        const details = summarizeDatasetArea(cached?.layer_data ?? [], prefix);
        useDatasetLayerStore.getState().setChoroplethSelection({
          psgcCode,
          prefix,
          name,
          lat: center.lat,
          lng: center.lng,
          count: details.count,
          tooltip: details.tooltip,
          x: e.containerPoint.x,
          y: e.containerPoint.y,
        } satisfies ChoroplethSelection);
      }

      const selection = useDatasetLayerStore.getState().choroplethSelection;
      if (level === "region") {
        useFilterStore.getState().setActiveRegion(psgcCode);
      } else if (level === "province") {
        // Derive parent region from ADM1_PCODE; fall back to code prefix
        const derived = regionCode || psgcCode.substring(0, 2) + "0000000";
        useFilterStore.getState().setActiveRegion(derived);
        useFilterStore.getState().setActiveProvince(psgcCode);
      } else if (level === "municity") {
        useFilterStore.getState().setActiveCityMuni(psgcCode);
      }
      useDatasetLayerStore.getState().setChoroplethSelection(selection);
    });
  }

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={PH_CENTER}
        zoom={PH_OVERVIEW_ZOOM}
        zoomSnap={0.25}
        maxBounds={datasetWorkspace ? PH_BOUNDS : undefined}
        maxBoundsViscosity={datasetWorkspace ? 1 : undefined}
        className="h-full w-full"
        zoomControl={true}
        attributionControl={true}
      >
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          maxZoom={19}
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <GeoJSON
          attribution={boundaryAttribution}
          ref={attachGeoJson}
          data={{ type: "FeatureCollection", features: [] } as GeoJSON.GeoJsonObject}
          style={defaultStyle}
          onEachFeature={onEachFeature}
        />
        {activeLayerDatasetId && <ImportedEventVenue data={layerData} />}
        {activeLayerDatasetId && showDots && <AllChoroplethDots layerData={layerData} />}
        {activeLayerDatasetId && showNumbers && (
          <ChoroplethNumbers layerData={layerData} level={mapAreaLevel} />
        )}
        <EarthquakeLayer />
        <GdacsLayer />
        <ReliefWebLayer />
        <VolcanoLayer />
        <TyphoonLayer />
        <FloodLayer />
        {showTipasEvents && <TipasEventsLayer groups={tipasEventLocations.groups} />}
        <BarangayLayer />
        <MapPanZoomController datasetWorkspace={datasetWorkspace} />
        <MapInstanceCapture datasetWorkspace={datasetWorkspace} />
      </MapContainer>
      <BarangayNotice />
      {showTipasEvents &&
        (tipasEventLocations.unmapped.length > 0 || tipasEventLocations.placementError) && (
          <div className="absolute bottom-8 left-3 right-3 z-[800] max-h-[55%] max-w-72 overflow-y-auto rounded-lg bg-white px-3 py-2 text-xs text-slate-700 shadow">
            {tipasEventLocations.placementError && (
              <p role="status">Could not load TIPAS event locations.</p>
            )}
            {tipasEventLocations.unmapped.length > 0 && (
              <details>
                <summary className="cursor-pointer font-medium">
                  {tipasEventLocations.unmapped.length}{" "}
                  {tipasEventLocations.unmapped.length === 1 ? "TIPAS event" : "TIPAS events"}{" "}
                  without a map location
                </summary>
                <ul className="mt-1 max-h-32 list-disc overflow-auto pl-4">
                  {tipasEventLocations.unmapped.map((event) => (
                    <li key={event.id}>{event.name}</li>
                  ))}
                </ul>
              </details>
            )}
            <button
              type="button"
              className="mt-1 font-semibold underline disabled:opacity-50"
              disabled={tipasEventLocations.isFetching}
              onClick={tipasEventLocations.retry}
            >
              Retry event locations
            </button>
          </div>
        )}
      {tableOnly && (
        <p
          role="status"
          className="absolute left-4 right-4 top-16 z-[800] max-w-[calc(100%-2rem)] w-fit rounded-lg bg-white px-3 py-2 text-xs font-medium text-slate-700 shadow"
        >
          This record category isn't shown on the map.
        </p>
      )}

      {/* Loading overlay */}
      {geoLoading && (
        <div className="pointer-events-none absolute bottom-8 left-1/2 z-[800] -translate-x-1/2">
          <div className="flex items-center gap-3 rounded-2xl bg-white/95 px-4 py-2.5 shadow-lg ring-1 ring-slate-200 backdrop-blur-sm">
            <NestLogo width={52} />
            <div className="w-px h-5 bg-slate-200" />
            <div className="flex items-center gap-1.5">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  className="h-1.5 w-1.5 rounded-full bg-team"
                  style={{
                    animation: `nest-pulse-soft 1.1s ease-in-out ${i * 0.18}s infinite`,
                  }}
                />
              ))}
              <span className="ml-1.5 text-xs font-medium text-slate-600">Loading map areas…</span>
            </div>
          </div>
        </div>
      )}

      {/* Municity hint — shown when no region is selected */}
      {mapAreaLevel === "municity" && !activeRegion && !geoLoading && !geoError && (
        <div className="pointer-events-none absolute left-1/2 top-16 z-[800] w-[min(340px,90%)] xl:top-4 -translate-x-1/2">
          <div className="flex items-center gap-2.5 rounded-xl bg-white/90 px-4 py-3 shadow-lg ring-1 ring-slate-200 backdrop-blur-sm">
            <svg
              className="h-4 w-4 shrink-0 text-slate-400"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
              />
            </svg>
            <p className="text-xs text-slate-600">
              Select a <span className="font-semibold">Region</span> in the Filters panel to view
              cities &amp; municipalities.
            </p>
          </div>
        </div>
      )}

      {/* Error banner */}
      {geoError && (
        <div className="absolute left-1/2 top-16 z-[800] w-[min(420px,90%)] xl:top-4 -translate-x-1/2">
          <div className="flex items-start gap-3 rounded-xl bg-white px-4 py-3 shadow-lg ring-1 ring-red-200">
            <svg
              className="mt-0.5 h-4 w-4 shrink-0 text-red-500"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 9v2m0 4h.01M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z"
              />
            </svg>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-semibold text-red-700">Map areas could not be loaded</p>
              <p className="mt-0.5 text-[11px] text-slate-500">{geoError}</p>
            </div>
            <div className="flex shrink-0 items-center gap-2">
              <button
                onClick={() => setLoadKey((k) => k + 1)}
                className="rounded-lg bg-team px-2.5 py-1 text-[11px] font-medium text-white hover:bg-team-strong transition-colors"
              >
                Retry
              </button>
              <button
                onClick={() => setGeoError(null)}
                className="rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 hover:bg-slate-100 transition-colors"
              >
                Dismiss
              </button>
            </div>
          </div>
        </div>
      )}
      {showTipasAttendees && showChoropleth && (
        <div className="pointer-events-none absolute bottom-8 right-4 z-[800] rounded-xl bg-white p-3 shadow text-xs">
          <strong>TIPAS attendee residence distribution</strong>
          <p>
            {selectedTipasEventId ? "Selected event" : "All events"} ·{" "}
            {tipasDistribution.reduce((sum, point) => sum + point.count, 0)} mapped attendees
          </p>
          <div className="flex h-3 my-2">
            {CHOROPLETH_COLORS.map((color) => (
              <span key={color} className="flex-1" style={{ background: color }} />
            ))}
          </div>
          <p>0–{tipasMaxVal} attendees per residence area</p>
        </div>
      )}
      {activeLayerDatasetId && (layerLoading || layerError) && (
        <div
          role="status"
          className="absolute top-16 left-4 z-[800] rounded bg-white p-3 text-xs shadow"
        >
          {layerError ? (
            <button onClick={() => retryLayer()}>Could not load filtered map data. Retry</button>
          ) : (
            "Loading filtered map data…"
          )}
        </div>
      )}
      {showTipasAttendees && tipasDistributionError && (
        <button
          className="absolute top-16 left-4 z-[800] rounded bg-white p-3 text-xs shadow"
          onClick={() => retryDistribution()}
        >
          Could not load TIPAS distribution. Retry
        </button>
      )}
      {/* Choropleth legend */}
      {activeLayerDatasetId && layerData && showChoropleth && (
        <div className="pointer-events-none absolute bottom-8 right-4 z-[800]">
          <div className="rounded-xl bg-white/95 px-4 py-3 shadow-lg ring-1 ring-slate-200 backdrop-blur-sm min-w-[160px]">
            <p className="text-[10px] font-bold uppercase tracking-wide text-slate-400 mb-2">
              {layerData.dataset.name}
            </p>
            <DatasetCoverage
              data={layerData}
              level={mapAreaLevel}
              boundaries={loadedBoundaries.codes}
              loading={geoLoading || loadedBoundaries.level !== mapAreaLevel}
              error={!!geoError}
            />
            <div className="flex items-center gap-1.5 mb-1">
              {CHOROPLETH_COLORS.map((c, i) => (
                <div key={i} className="h-3 flex-1 rounded-sm" style={{ backgroundColor: c }} />
              ))}
            </div>
            <div className="flex justify-between text-[9px] text-slate-400">
              <span>0</span>
              <span>{maxVal.toLocaleString()}</span>
            </div>
          </div>
        </div>
      )}

      {/* ── Draggable choropleth detail popup ── */}
      {!datasetWorkspace && choroplethSelection && popupPos && (
        <div
          className="absolute z-[900] w-72 rounded-2xl bg-white shadow-2xl ring-1 ring-slate-200 select-none overflow-hidden"
          style={{ left: popupPos.x, top: popupPos.y }}
          onPointerDown={(e) => {
            // Only drag on the card itself, not interactive children
            if ((e.target as HTMLElement).closest("a,button")) return;
            dragState.current = {
              startX: e.clientX,
              startY: e.clientY,
              origX: popupPos.x,
              origY: popupPos.y,
            };
            e.currentTarget.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            if (!dragState.current) return;
            setDragPosition({
              selection: choroplethSelection,
              x: dragState.current.origX + (e.clientX - dragState.current.startX),
              y: dragState.current.origY + (e.clientY - dragState.current.startY),
            });
          }}
          onPointerCancel={() => {
            dragState.current = null;
          }}
          onPointerUp={() => {
            dragState.current = null;
          }}
        >
          {/* Drag handle / header */}
          <div className="flex items-center gap-2 bg-team px-4 py-3 cursor-grab active:cursor-grabbing">
            <svg
              className="h-3.5 w-3.5 text-team shrink-0"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth={2}
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M8 9h.01M8 15h.01M16 9h.01M16 15h.01M12 9h.01M12 15h.01"
              />
            </svg>
            <div className="flex-1 min-w-0">
              <p className="text-xs font-bold text-white truncate">{choroplethSelection.name}</p>
              {layerData && (
                <p className="text-[9px] text-team truncate">{layerData.dataset.name}</p>
              )}
            </div>
            <button
              aria-label="Close area details"
              onClick={() => setChoroplethSelection(null)}
              className="shrink-0 rounded-full p-1 text-team hover:bg-team-soft0 hover:text-white transition-colors"
            >
              <svg
                className="h-3.5 w-3.5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={2.5}
              >
                <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
              </svg>
            </button>
          </div>

          {/* Stats */}
          <div className="px-4 pt-3 pb-1">
            <div className="flex items-center justify-between mb-3">
              <span className="text-[10px] font-bold uppercase tracking-wide text-slate-400">
                Total Records
              </span>
              <span className="text-2xl font-bold text-team tabular-nums">
                {activeLayerDatasetId && areaCountError ? (
                  <button className="text-xs underline" onClick={() => retryAreaCount()}>
                    Retry count
                  </button>
                ) : (
                  (popupCount?.toLocaleString() ?? "…")
                )}
              </span>
            </div>
          </div>

          {/* Footer — link to records */}
          {activeLayerDatasetId && (
            <div className="px-4 pb-3">
              <Link
                to={`/datasets/${activeLayerDatasetId}/records${filterQuery(datasetFilters, choroplethSelection.prefix)}`}
                className="flex items-center justify-center gap-1.5 rounded-lg bg-team-soft border border-team px-3 py-2 text-xs font-semibold text-team hover:bg-team-soft transition-colors"
              >
                View all records
                <svg
                  className="h-3.5 w-3.5"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth={2}
                >
                  <path strokeLinecap="round" strokeLinejoin="round" d="M9 5l7 7-7 7" />
                </svg>
              </Link>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
