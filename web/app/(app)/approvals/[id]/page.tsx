import { notFound } from "next/navigation";
import Link from "next/link";
import { ExternalLink } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { DecisionPanel } from "@/components/decision-panel";
import { JobStatus, PostStatus, SourceBadge, VideoPlayer } from "@/components/domain";
import { JobControls } from "@/components/job-controls";
import { Badge, ButtonLink, Card, CardHeader, PageHeader } from "@/components/ui";
import { getPost, getViewer, signVideos } from "@/lib/data";
import { formatDateTime, safeUrl } from "@/lib/format";
import { canReview } from "@/lib/status";

export const metadata = { title: "Review" };

const DECISION_TONE = { approved: "ok", rejected: "danger", changes_requested: "warn" } as const;

export default async function ReviewPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();
  const [viewer, data] = await Promise.all([getViewer(), getPost(id)]);
  if (!data) notFound();
  const { post, versions, approvals, publishes, feature } = data;
  const current = versions.find((v) => v.id === post.current_version_id) ?? null;
  const signed = await signVideos(current?.video_path ? [current.video_path] : []);
  const tz = viewer.workspace.timezone;
  const sourceUrl = safeUrl(feature?.source_url);
  const reviewable = canReview(post.status) && current?.video_path && viewer.canEdit;
  const active = publishes.some((j) => j.status === "queued" || j.status === "running");

  return (
    <div className="space-y-6 fade-in">
      <PageHeader label="Review" title={post.title ?? "Untitled"}
        description={<span className="inline-flex flex-wrap items-center gap-2"><PostStatus status={post.status} />{feature && <SourceBadge source={feature.source} />}</span>}
        actions={<><AutoRefresh active={active} /><ButtonLink href={`/scripts/${post.id}`}>Open in Script Studio</ButtonLink></>} />

      <div className="grid gap-6 lg:grid-cols-[320px_1fr]">
        <div className="mx-auto w-full max-w-[260px] space-y-3 lg:max-w-none">
          <VideoPlayer src={current?.video_path ? signed[current.video_path] : undefined} title={post.title ?? "video"} />
          {current?.video_path && signed[current.video_path] && (
            <a href={signed[current.video_path]} download className="block text-center text-xs text-fg-3 hover:text-fg">Download MP4 (link valid 1 hour)</a>
          )}
        </div>

        <div className="space-y-6">
          {reviewable && current && (
            <Card className="border-accent/40">
              <CardHeader label="Decision" title="Approve this exact version?" />
              <div className="p-5">
                <DecisionPanel postId={post.id} versionId={current.id} version={current.version} hash={current.content_hash}
                  privacyNote="Until your Google project passes YouTube's API audit, uploads stay private." />
              </div>
            </Card>
          )}
          {!reviewable && canReview(post.status) && !viewer.canEdit && (
            <p className="rounded-lg border border-border p-3 text-sm text-fg-2">Viewers can watch but not approve.</p>
          )}

          <Card>
            <CardHeader label={current ? `Version ${current.version}${current.model ? ` · ${current.model}` : ""}` : "No version"} title="Script & caption" />
            <div className="grid gap-5 p-5 md:grid-cols-2">
              <div>
                <p className="label mb-2">Spoken script</p>
                <ol className="space-y-1.5 text-sm">
                  {(current?.script ?? "").split("\n").filter(Boolean).map((line, i) => (
                    <li key={i} className="flex gap-3"><span className="w-4 font-mono text-xs text-fg-3">{i + 1}</span><span>{line}</span></li>
                  ))}
                </ol>
              </div>
              <div>
                <p className="label mb-2">Caption / YouTube description</p>
                <p className="whitespace-pre-wrap text-sm text-fg-2">{current?.caption || "—"}</p>
                {post.checks?.length > 0 && (
                  <div className="mt-5">
                    <p className="label mb-2 !text-accent">Safety checks flagged</p>
                    <ul className="list-disc space-y-1 pl-4 text-sm text-accent">{post.checks.map((c, i) => <li key={i}>{c}</li>)}</ul>
                  </div>
                )}
              </div>
            </div>
          </Card>

          <Card>
            <CardHeader label="Evidence" title="Source" />
            <div className="space-y-2 p-5 text-sm">
              {feature ? (
                <>
                  <p className="font-medium">{feature.title}</p>
                  <p className="whitespace-pre-wrap text-fg-2">{feature.description}</p>
                  {sourceUrl && <a href={sourceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">Open source <ExternalLink className="size-3" /></a>}
                  {feature.source === "reddit" && <p className="text-xs text-fg-3">Read from Reddit&apos;s public RSS feed. It has no vote or comment counts, so no engagement claims are made.</p>}
                </>
              ) : <p className="text-fg-3">No linked source.</p>}
            </div>
          </Card>

          <Card>
            <CardHeader label="Audit trail" title="Approval history" />
            {approvals.length === 0 ? <p className="p-5 text-sm text-fg-3">No decisions yet.</p> : (
              <ul className="divide-y divide-border">
                {approvals.map((a) => {
                  const v = versions.find((x) => x.id === a.version_id);
                  return (
                    <li key={a.id} className="flex flex-wrap items-start gap-3 px-5 py-3 text-sm">
                      <Badge tone={DECISION_TONE[a.decision]}>{a.decision.replace("_", " ")}</Badge>
                      <span className="font-mono text-xs text-fg-3">v{v?.version ?? "?"}</span>
                      <span className="flex-1 text-fg-2">{a.note}</span>
                      <time className="text-xs text-fg-3">{formatDateTime(a.created_at, tz)}</time>
                    </li>
                  );
                })}
              </ul>
            )}
          </Card>

          {publishes.length > 0 && (
            <Card>
              <CardHeader label="YouTube" title="Publishing" />
              <ul className="divide-y divide-border">
                {publishes.map((j) => {
                  const url = safeUrl(j.external_url);
                  return (
                    <li key={j.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                      <JobStatus status={j.status} />
                      <span className="text-xs text-fg-3">attempt {j.attempts}/{j.max_attempts}</span>
                      {j.privacy && <Badge>{j.privacy}</Badge>}
                      {url && <Link href={url} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">Open on YouTube</Link>}
                      <span className="flex-1 text-xs text-accent">{j.last_error}</span>
                      <JobControls kind="publish" jobId={j.id} status={j.status} canEdit={viewer.canEdit} />
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
