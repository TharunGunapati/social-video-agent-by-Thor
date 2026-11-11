import { notFound } from "next/navigation";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActivityFeed, JobStatus, PostStatus, VideoPlayer } from "@/components/domain";
import { JobControls } from "@/components/job-controls";
import { RenderForm, ScriptEditor } from "@/components/script-editor";
import { Badge, ButtonLink, Card, CardHeader, PageHeader } from "@/components/ui";
import { getPost, getViewer, signVideos } from "@/lib/data";
import { formatDateTime, shortId } from "@/lib/format";
import { canRequestRender, canReview } from "@/lib/status";

export const metadata = { title: "Script" };

export default async function ScriptPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [viewer, data] = await Promise.all([getViewer(), getPost(id)]);
  if (!data) notFound();
  const { post, versions, renders, events } = data;
  const current = versions.find((v) => v.id === post.current_version_id) ?? null;
  const latestVideo = versions.find((v) => v.video_path);
  const signed = await signVideos(latestVideo?.video_path ? [latestVideo.video_path] : []);
  const tz = viewer.workspace.timezone;
  const rendering = renders.some((r) => r.status === "queued" || r.status === "running");
  const renderAllowed = viewer.canEdit && canRequestRender(post.status, Boolean(current)) && !current?.video_path;
  const reason = !viewer.canEdit ? "Viewers cannot request renders."
    : post.status === "blocked" ? "This script failed the safety checks. Edit it to try again."
    : rendering ? "A render is already in progress."
    : current?.video_path ? "This version already has a video. Edit the script to render a new one." : undefined;

  return (
    <div className="space-y-6 fade-in">
      <PageHeader label="Script Studio" title={post.title ?? "Untitled"}
        description={<span className="inline-flex items-center gap-2"><PostStatus status={post.status} />{current && <span className="font-mono text-xs text-fg-3">v{current.version}</span>}</span>}
        actions={<><AutoRefresh active={rendering} />{canReview(post.status) && <ButtonLink href={`/approvals/${post.id}`} variant="primary">Review video</ButtonLink>}</>} />

      {post.last_error && (
        <p role="alert" className="rounded-xl border border-accent/30 bg-accent-soft p-4 text-sm text-accent">Last error: {post.last_error}</p>
      )}
      {post.checks?.length > 0 && post.status === "blocked" && (
        <div role="alert" className="rounded-xl border border-accent/30 bg-accent-soft p-4 text-sm text-accent">
          <p className="font-medium">Blocked by safety checks</p>
          <ul className="mt-1 list-disc pl-5">{post.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>
        </div>
      )}

      <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
        <div className="space-y-6">
          <Card>
            <CardHeader label="Editor" title="Script & caption" />
            <div className="p-5">
              {viewer.canEdit ? (
                <ScriptEditor postId={post.id} script={current?.script ?? post.script ?? ""} caption={current?.caption ?? post.caption ?? ""}
                  approved={post.status === "approved"} />
              ) : <p className="whitespace-pre-wrap text-sm">{current?.script}</p>}
            </div>
          </Card>

          <Card>
            <CardHeader label="History" title="Versions" />
            <ul className="divide-y divide-border">
              {versions.map((v) => (
                <li key={v.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  <span className="font-mono text-xs">v{v.version}</span>
                  {v.id === post.current_version_id && <Badge tone="accent">current</Badge>}
                  {v.video_path ? <Badge tone="ok">video</Badge> : <Badge>script</Badge>}
                  <span className="text-xs text-fg-3">{v.model ?? ""}</span>
                  <span className="flex-1 truncate text-fg-2">{v.script.split("\n")[0]}</span>
                  <span className="font-mono text-[11px] text-fg-3" title="Content fingerprint">{v.content_hash.slice(0, 8)}</span>
                  <time className="text-xs text-fg-3">{formatDateTime(v.created_at, tz)}</time>
                </li>
              ))}
            </ul>
          </Card>

          <Card>
            <CardHeader label="Activity" title="What happened to this video" />
            <ActivityFeed events={events} titles={{}} timezone={tz} compact />
          </Card>
        </div>

        <div className="space-y-6">
          <Card>
            <CardHeader label="Video" title="Render" />
            <div className="space-y-4 p-5">
              <VideoPlayer src={latestVideo?.video_path ? signed[latestVideo.video_path] : undefined} title={post.title ?? "video"} />
              {latestVideo && latestVideo.id !== post.current_version_id && (
                <p className="text-xs text-warn">This preview is from v{latestVideo.version}; the script has changed since.</p>
              )}
              <RenderForm postId={post.id} disabled={!renderAllowed || rendering} reason={reason} />
            </div>
          </Card>
          {renders.length > 0 && (
            <Card>
              <CardHeader label="Jobs" title="Render jobs" />
              <ul className="divide-y divide-border">
                {renders.map((r) => (
                  <li key={r.id} className="space-y-1 px-5 py-3 text-sm">
                    <div className="flex items-center gap-2">
                      <JobStatus status={r.status} />
                      <span className="font-mono text-[11px] text-fg-3">{shortId(r.id)}</span>
                      <span className="text-xs text-fg-3">{r.voice} · {r.attempts}/{r.max_attempts}</span>
                      <span className="ml-auto"><JobControls kind="render" jobId={r.id} status={r.status} canEdit={viewer.canEdit} /></span>
                    </div>
                    {r.last_error && <p className="text-xs text-accent">{r.last_error}</p>}
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
