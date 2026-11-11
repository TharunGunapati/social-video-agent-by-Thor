import Link from "next/link";
import { Clapperboard } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { JobStatus, VideoPlayer } from "@/components/domain";
import { JobControls } from "@/components/job-controls";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { getJobs, getVideoVersions, getViewer, postTitles, signVideos } from "@/lib/data";
import { formatDateTime, shortId } from "@/lib/format";

export const metadata = { title: "Video Studio" };

export default async function VideosPage() {
  const [viewer, videos, jobs] = await Promise.all([getViewer(), getVideoVersions(24), getJobs()]);
  const signed = await signVideos(videos.map((v) => v.video_path ?? ""));
  const titles = await postTitles(jobs.renders.map((r) => r.post_id));
  const active = jobs.renders.some((r) => r.status === "queued" || r.status === "running");

  return (
    <div className="space-y-6 fade-in">
      <PageHeader label="Production" title="Video Studio"
        description="Videos are rendered by GitHub Actions with FFmpeg (1080×1920, H.264/AAC) and stored privately in Supabase. Request renders from a script."
        actions={<AutoRefresh active={active} />} />

      <Card>
        <CardHeader label="Queue" title="Render jobs" />
        {jobs.renders.length === 0 ? <EmptyState title="No render jobs yet">Open a script and choose “Render video”.</EmptyState> : (
          <ul className="divide-y divide-border">
            {jobs.renders.slice(0, 15).map((r) => (
              <li key={r.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                <JobStatus status={r.status} />
                <Link href={`/scripts/${r.post_id}`} className="min-w-0 flex-1 truncate hover:text-accent">{titles[r.post_id] ?? shortId(r.post_id)}</Link>
                <span className="text-xs text-fg-3">{r.voice} · attempt {r.attempts}/{r.max_attempts}</span>
                {r.last_error && <span className="w-full text-xs text-accent sm:order-last">{r.last_error}</span>}
                <time className="text-xs text-fg-3">{formatDateTime(r.created_at, viewer.workspace.timezone)}</time>
                <JobControls kind="render" jobId={r.id} status={r.status} canEdit={viewer.canEdit} />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <section aria-labelledby="library">
        <h2 id="library" className="label mb-3">Library · {videos.length} rendered</h2>
        {videos.length === 0 ? (
          <Card><EmptyState icon={<Clapperboard className="size-4" />} title="No videos rendered yet" /></Card>
        ) : (
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {videos.map((v) => (
              <figure key={v.id} className="space-y-2">
                <VideoPlayer src={signed[v.video_path ?? ""]} title={v.title ?? "video"} />
                <figcaption className="text-xs">
                  <Link href={`/scripts/${v.post_id}`} className="line-clamp-1 font-medium hover:text-accent">{v.title ?? "Untitled"}</Link>
                  <span className="text-fg-3">v{v.version} · {v.duration_seconds ? `${Math.round(Number(v.duration_seconds))}s` : "—"}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
