import Link from "next/link";
import { Play } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActivityFeed, JobStatus } from "@/components/domain";
import { RunButton } from "@/components/forms";
import { JobControls } from "@/components/job-controls";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { getEvents, getJobs, getViewer, postTitles } from "@/lib/data";
import { githubDispatchConfig } from "@/lib/env";
import { formatDateTime, shortId } from "@/lib/format";
import type { JobStatus as JS } from "@/lib/types";
import { runDailyWorkflow } from "../actions";

export const metadata = { title: "AI Agent Studio" };

const STEPS = [
  ["Pick topic", "Waiting company feature first; otherwise a Reddit RSS topic."],
  ["Write script", "Claude writes it (Gemini as fallback) using only the source facts."],
  ["Safety checks", "Blocks invented numbers, launch claims, crowd claims and repeats."],
  ["Render", "GitHub Actions + FFmpeg, voice by gTTS or ElevenLabs, saved to private storage."],
  ["Human review", "You approve one exact version. Edits need a new approval."],
  ["Publish", "Approved versions upload to YouTube; retries never double-upload."],
];

export default async function AgentPage() {
  const [viewer, jobs, events] = await Promise.all([getViewer(), getJobs(), getEvents(40)]);
  const titles = await postTitles([...jobs.renders, ...jobs.publishes].map((j) => j.post_id).concat(events.map((e) => e.post_id ?? "")));
  const active = (s: JS) => s === "queued" || s === "running";
  const busy = jobs.renders.some((j) => active(j.status)) || jobs.publishes.some((j) => active(j.status));
  const dispatchReady = Boolean(githubDispatchConfig());
  const rows = [
    ...jobs.renders.map((j) => ({ ...j, kind: "render" as const, at: j.created_at })),
    ...jobs.publishes.map((j) => ({ ...j, kind: "publish" as const, at: j.created_at })),
  ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 30);

  return (
    <div className="space-y-6 fade-in">
      <PageHeader label="Automation" title="AI Agent Studio"
        description="The agent runs in GitHub Actions every day at 00:00 UTC and keeps going with your browser closed. Every state below is read from Supabase."
        actions={<>
          <AutoRefresh active={busy} />
          {viewer.canEdit && (dispatchReady
            ? <RunButton action={runDailyWorkflow}><Play className="size-3.5" /> Start a run</RunButton>
            : <span className="max-w-xs text-xs text-fg-3">To start runs from here, add GITHUB_DISPATCH_TOKEN and GITHUB_REPOSITORY in Vercel.</span>)}
        </>} />

      <Card>
        <CardHeader label="Workflow" title="How a run works" />
        <ol className="grid gap-px bg-border sm:grid-cols-2 lg:grid-cols-3">
          {STEPS.map(([title, body], i) => (
            <li key={title} className="bg-surface p-4">
              <p className="label">{String(i + 1).padStart(2, "0")}</p>
              <p className="mt-1 text-sm font-medium">{title}</p>
              <p className="mt-1 text-xs text-fg-3">{body}</p>
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid gap-6 xl:grid-cols-[1fr_400px]">
        <Card>
          <CardHeader label="Jobs" title="Render & publishing jobs" />
          {rows.length === 0 ? <EmptyState title="No jobs yet">Jobs appear when a script is written or a render is requested.</EmptyState> : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <caption className="sr-only">Jobs</caption>
                <thead><tr className="border-b border-border text-left">
                  {["Job", "Content", "Status", "Attempts", "Created", ""].map((h) => <th key={h} scope="col" className="label px-4 py-3 font-normal">{h}</th>)}
                </tr></thead>
                <tbody className="divide-y divide-border">
                  {rows.map((j) => (
                    <tr key={j.id} className="align-top">
                      <td className="px-4 py-3"><span className="font-mono text-xs">{j.kind}</span><br /><span className="font-mono text-[11px] text-fg-3">{shortId(j.id)}</span></td>
                      <td className="max-w-[240px] px-4 py-3">
                        <Link href={`/scripts/${j.post_id}`} className="line-clamp-1 hover:text-accent">{titles[j.post_id] ?? shortId(j.post_id)}</Link>
                        {j.last_error && <p className="mt-1 text-xs text-accent">{j.last_error}</p>}
                      </td>
                      <td className="px-4 py-3"><JobStatus status={j.status} /></td>
                      <td className="px-4 py-3 font-mono text-xs">{j.attempts}/{j.max_attempts}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-xs text-fg-3">{formatDateTime(j.at, viewer.workspace.timezone)}</td>
                      <td className="px-4 py-3"><JobControls kind={j.kind} jobId={j.id} status={j.status} canEdit={viewer.canEdit} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
        <Card>
          <CardHeader label="Log" title="Agent events" />
          <ActivityFeed events={events} titles={titles} timezone={viewer.workspace.timezone} />
        </Card>
      </div>
    </div>
  );
}
