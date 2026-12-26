import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { FileSpreadsheet, Loader2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { rssErrorMessage } from "../../../lib/rssReader";
import {
  rssStudioApi,
  type StudioBundleComparisonReport,
  type StudioEngagement,
  type StudioReaction,
  type StudioReportPost,
  type StudioReportPostSort,
} from "../../../services/api/rssStudioApi";

const REACTIONS: [StudioReaction, string][] = [
  ["like", "Like"],
  ["love", "Love"],
  ["care", "Care"],
  ["haha", "Haha"],
  ["wow", "Wow"],
  ["sad", "Sad"],
  ["anger", "Angry"],
];

const SORTS: [StudioReportPostSort, string][] = [
  ["published_at", "Newest"],
  ["reactions", "Most reactions"],
  ["comments", "Most comments"],
  ["shares", "Most shares"],
];

const number = new Intl.NumberFormat("en-PH");
const dateTime = new Intl.DateTimeFormat("en-PH", {
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZone: "Asia/Manila",
});

const count = (value: number | null | undefined) => (value == null ? "—" : number.format(value));
const time = (value: string | null) => (value ? dateTime.format(new Date(value)) : "—");

function PostLink({ post }: { post: StudioReportPost }) {
  return (
    <a
      href={post.link}
      target="_blank"
      rel="noreferrer"
      className="line-clamp-2 font-medium text-slate-800 hover:underline"
    >
      {post.title || "Untitled post"}
    </a>
  );
}

export function EngagementSection({ report }: { report: StudioBundleComparisonReport }) {
  const totals = report.totals.engagement;
  if (!totals) return null;

  return (
    <section>
      <h3 className="mb-1 text-sm font-semibold text-slate-900">Reactions, comments and shares</h3>
      <p className="mb-3 text-xs text-slate-500">
        {totals.collected === 0
          ? "No numbers have been collected for these posts yet."
          : `Numbers collected for ${number.format(totals.collected)} of ${number.format(totals.posts)} posts. They are a snapshot and keep changing on Facebook. Share counts of reels may be unreliable.`}
      </p>
      {totals.collected > 0 && (
        <div className="space-y-4">
          <div role="region" aria-label="Scrollable report table" tabIndex={0} className="relative min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-2xl border border-slate-200">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-500">
                <tr>
                  <th className="px-3 py-2 font-medium">Bundle</th>
                  <NumberHeadings
                    labels={["Reactions", "Comments", "Shares", "Posts with numbers"]}
                  />
                </tr>
              </thead>
              <tbody>
                {report.bundles.map((bundle) => (
                  <EngagementRow key={bundle.slug} name={bundle.name} numbers={bundle.engagement} />
                ))}
                {report.bundles.length > 1 && (
                  <EngagementRow name="All bundles (each post once)" numbers={totals} strong />
                )}
              </tbody>
            </table>
          </div>

          {!!report.top_posts?.length && (
            <div role="region" aria-label="Scrollable report table" tabIndex={0} className="relative min-w-0 max-w-full overflow-x-auto overscroll-x-contain rounded-2xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-500">
                  <tr>
                    <th className="px-3 py-2 font-medium">Top posts by engagement</th>
                    <NumberHeadings labels={["Reactions", "Comments", "Shares", "Collected at"]} />
                  </tr>
                </thead>
                <tbody>
                  {report.top_posts.map((post) => (
                    <tr key={post.id} className="bundle-print-row border-t border-slate-100">
                      <td className="max-w-md px-3 py-2">
                        <PostLink post={post} />
                        <span className="text-slate-500">
                          {post.source_name} · {time(post.published_at)}
                          {post.type === "reel" ? " · Reel" : ""}
                        </span>
                      </td>
                      <NumberCells
                        values={[
                          count(post.reactions),
                          count(post.comments),
                          count(post.shares),
                          time(post.collected_at),
                        ]}
                      />
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function NumberHeadings({ labels }: { labels: string[] }) {
  return labels.map((label) => (
    <th key={label} className="px-3 py-2 text-right font-medium whitespace-nowrap">
      {label}
    </th>
  ));
}

function NumberCells({ values }: { values: string[] }) {
  return values.map((value, index) => (
    <td key={index} className="px-3 py-2 text-right whitespace-nowrap tabular-nums">
      {value}
    </td>
  ));
}

function EngagementRow({
  name,
  numbers,
  strong = false,
}: {
  name: string;
  numbers?: StudioEngagement;
  strong?: boolean;
}) {
  const known = numbers && numbers.collected > 0 ? numbers : null;
  return (
    <tr
      className={`bundle-print-row border-t border-slate-100 text-slate-800 ${strong ? "font-semibold" : ""}`}
    >
      <td className="px-3 py-2">{name}</td>
      <NumberCells
        values={[
          count(known?.reactions),
          count(known?.comments),
          count(known?.shares),
          numbers ? `${number.format(numbers.collected)} of ${number.format(numbers.posts)}` : "—",
        ]}
      />
    </tr>
  );
}

export function ReportPostsTable({ reportId }: { reportId: string }) {
  const [sort, setSort] = useState<StudioReportPostSort>("published_at");
  const [page, setPage] = useState(1);
  const [downloading, setDownloading] = useState(false);
  const [downloadError, setDownloadError] = useState("");
  const posts = useQuery({
    queryKey: ["rss-report-posts", reportId, sort, page],
    queryFn: () => rssStudioApi.getReportPosts(reportId, sort, page),
    placeholderData: (previous) => previous,
  });

  const download = async () => {
    setDownloading(true);
    setDownloadError("");
    try {
      await rssStudioApi.downloadReportExcel(reportId);
    } catch (err) {
      setDownloadError(rssErrorMessage(err));
    } finally {
      setDownloading(false);
    }
  };

  const error = downloadError || (posts.error ? rssErrorMessage(posts.error) : "");

  return (
    <section className="print:hidden">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Raw data</h3>
          <p className="text-xs text-slate-500">
            {posts.data ? `${number.format(posts.data.total)} posts, each listed once. ` : ""}
            Reels have no like/love/haha breakdown.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            aria-label="Sort posts"
            value={sort}
            onChange={(event) => {
              setSort(event.target.value as StudioReportPostSort);
              setPage(1);
            }}
            className="h-9 rounded-lg border border-slate-200 bg-white px-3 text-sm"
          >
            {SORTS.map(([value, label]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </select>
          <Button variant="outline" onClick={() => void download()} disabled={downloading}>
            {downloading ? (
              <Loader2 className="mr-2 size-4 animate-spin" />
            ) : (
              <FileSpreadsheet className="mr-2 size-4" />
            )}
            Download Excel
          </Button>
        </div>
      </div>

      {error && (
        <p className="mb-3 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </p>
      )}

      <div className="max-h-[480px] overflow-auto rounded-2xl border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="sticky top-0 bg-slate-50 text-slate-500">
            <tr>
              <th className="px-3 py-2 font-medium">Post</th>
              <th className="px-3 py-2 font-medium">Bundles</th>
              <th className="px-3 py-2 font-medium">Tone</th>
              <NumberHeadings
                labels={[
                  "Reactions",
                  "Comments",
                  "Shares",
                  ...REACTIONS.map(([, label]) => label),
                  "Collected at",
                ]}
              />
            </tr>
          </thead>
          <tbody>
            {posts.data?.data.map((post) => (
              <tr key={post.id} className="border-t border-slate-100 align-top">
                <td className="min-w-64 px-3 py-2">
                  <PostLink post={post} />
                  <span className="text-slate-500">
                    {post.source_name} · {time(post.published_at)}
                    {post.type === "reel" ? " · Reel" : ""}
                  </span>
                </td>
                <td className="min-w-32 px-3 py-2 text-slate-600">{post.bundles.join(", ")}</td>
                <td className="px-3 py-2 text-slate-600 capitalize">{post.tone ?? "—"}</td>
                <NumberCells
                  values={[
                    count(post.reactions),
                    count(post.comments),
                    count(post.shares),
                    ...REACTIONS.map(([key]) => count(post.reaction_breakdown?.[key])),
                    post.collected_at ? time(post.collected_at) : "Not collected yet",
                  ]}
                />
              </tr>
            ))}
          </tbody>
        </table>
        {posts.isPending && (
          <p className="p-6 text-center text-sm text-slate-400">Loading posts…</p>
        )}
      </div>

      {posts.data && posts.data.last_page > 1 && (
        <div className="mt-3 flex items-center justify-end gap-3 text-xs text-slate-500">
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1}
            onClick={() => setPage(page - 1)}
          >
            Previous
          </Button>
          Page {posts.data.page} of {posts.data.last_page}
          <Button
            variant="outline"
            size="sm"
            disabled={page >= posts.data.last_page}
            onClick={() => setPage(page + 1)}
          >
            Next
          </Button>
        </div>
      )}
    </section>
  );
}
