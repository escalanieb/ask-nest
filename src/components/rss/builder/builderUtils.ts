import type { StudioSourceKind } from "../../../services/api/rssStudioApi";

export type PlatformGroup = "all" | "facebook" | "x" | "threads" | "reddit" | "web";

export const SOURCE_KIND_LABELS: Record<StudioSourceKind, string> = {
  fb_page: "Facebook Page",
  fb_group: "Facebook Group",
  fb_search: "Facebook Search",
  x_profile: "X Profile",
  x_search: "X Search",
  threads_profile: "Threads",
  threads_search: "Threads Search",
  reddit_sub: "Reddit",
  web: "Website",
};

export const PLATFORM_PILLS: Array<{ id: PlatformGroup; label: string }> = [
  { id: "all", label: "All" },
  { id: "facebook", label: "Facebook" },
  { id: "x", label: "X" },
  { id: "threads", label: "Threads" },
  { id: "reddit", label: "Reddit" },
  { id: "web", label: "Web" },
];

export function platformGroupForKind(kind: StudioSourceKind | string): PlatformGroup {
  if (kind.startsWith("fb_")) return "facebook";
  if (kind.startsWith("x_")) return "x";
  if (kind.startsWith("threads_")) return "threads";
  if (kind === "reddit_sub") return "reddit";
  return "web";
}

export function platformBadgeClasses(kind: StudioSourceKind | string): string {
  switch (platformGroupForKind(kind)) {
    case "facebook":
      return "border-blue-200 bg-blue-50 text-blue-700";
    case "x":
      return "border-slate-300 bg-slate-100 text-slate-800";
    case "threads":
      return "border-neutral-300 bg-neutral-100 text-neutral-800";
    case "reddit":
      return "border-orange-200 bg-orange-50 text-orange-700";
    default:
      return "border-emerald-200 bg-emerald-50 text-emerald-700";
  }
}

export function detectSourceKindFromUrl(rawUrl: string): StudioSourceKind {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "web";
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname;

    if (/(^|\.)(facebook\.com|fb\.com)$/i.test(host)) {
      if (/^\/groups?\//i.test(path)) return "fb_group";
      if (/^\/search\b/i.test(path)) return "fb_search";
      return "fb_page";
    }
    if (/(^|\.)(x\.com|twitter\.com)$/i.test(host)) {
      return /^\/(i\/)?search\b/i.test(path) ? "x_search" : "x_profile";
    }
    if (/(^|\.)(threads\.com|threads\.net)$/i.test(host)) {
      return /^\/search\b/i.test(path) ? "threads_search" : "threads_profile";
    }
    if (/(^|\.)reddit\.com$/i.test(host) && /^\/r\/[^/]+/i.test(path)) {
      return "reddit_sub";
    }
  } catch {
    return "web";
  }
  return "web";
}

export function suggestSourceNameFromUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim();
  if (!trimmed) return "";
  try {
    const parsed = new URL(/^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`);
    const segments = parsed.pathname.split("/").filter(Boolean);
    if (segments[0] === "r" && segments[1]) {
      return `r/${segments[1]}`;
    }
    if (segments[0] && !["groups", "people", "search", "i"].includes(segments[0].toLowerCase())) {
      return segments[0].replace(/^@/, "").replace(/[-_.]+/g, " ");
    }
    if (segments[1] && ["groups", "people"].includes(segments[0].toLowerCase())) {
      return segments[1].replace(/[-_.]+/g, " ");
    }
    return parsed.hostname.replace(/^www\./i, "");
  } catch {
    return "";
  }
}

export function shortTimeAgo(iso: string | null | undefined): string {
  if (!iso) return "Never";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "Never";
  const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days}d ago`;
}

export function shortCompactAge(iso: string | null | undefined): string {
  if (!iso) return "";
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return "";
  const mins = Math.max(1, Math.floor((Date.now() - ms) / 60_000));
  if (mins < 60) return `${mins}m`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h`;
  return `${Math.floor(hrs / 24)}d`;
}

const BUNDLE_PILL_COLORS = [
  "border-sky-200 bg-sky-50 text-sky-700 hover:bg-sky-100",
  "border-violet-200 bg-violet-50 text-violet-700 hover:bg-violet-100",
  "border-amber-200 bg-amber-50 text-amber-800 hover:bg-amber-100",
  "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
  "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
  "border-indigo-200 bg-indigo-50 text-indigo-700 hover:bg-indigo-100",
];

export function bundlePillClasses(slug: string): string {
  let hash = 0;
  for (let i = 0; i < slug.length; i += 1) {
    hash = (hash * 31 + slug.charCodeAt(i)) >>> 0;
  }
  return BUNDLE_PILL_COLORS[hash % BUNDLE_PILL_COLORS.length];
}
