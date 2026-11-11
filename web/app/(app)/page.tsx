import { ArrowUpRight, CheckCircle2, FileText, Lightbulb, Play, Send } from "lucide-react";
import Link from "next/link";
import { AutoRefresh } from "@/components/auto-refresh";
import { ActivityFeed, Pipeline, type StageState } from "@/components/domain";
import { RunButton } from "@/components/forms";
import { Card, CardHeader, PageHeader, Stat } from "@/components/ui";
import { getEvents, getOverview, getViewer, postTitles } from "@/lib/data";
import { githubDispatchConfig } from "@/lib/env";
import { PIPELINE } from "@/lib/status";
import { runDailyWorkflow } from "./actions";

export const metadata = { title: "Overview" };

function week(n: number) {
  return n > 0 ? `+${n} in the last 7 days` : "None in the last 7 days";
}

export default async function OverviewPage() {
  const [viewer, overview, events] = await Promise.all([getViewer(), getOverview(), getEvents(12)]);
  const titles = await postTitles(events.map((e) => e.post_id ?? ""));
  const { kpis, pipeline } = overview;
  const busy = pipeline.renderRunning > 0 || pipeline.publishRunning > 0 || pipeline.render > 0 || pipeline.publish > 0;

  const state = (n: number, running = 0, attention = false): StageState =>
    running > 0 ? "active" : n > 0 ? (attention ? "attention" : "waiting") : "idle";
  const stages = PIPELINE.map((s) => {
    switch (s.key) {
      case "discover": return { ...s, count: pipeline.discover, state: state(pipeline.discover), note: "features waiting" };
      case "research": return { ...s, count: pipeline.research, state: state(pipeline.research), note: "sources in 24h" };
      case "script": return { ...s, count: pipeline.script, state: state(pipeline.script), note: "scripts ready" };
      case "voice": return { ...s, count: pipeline.voice, state: state(pipeline.voice, pipeline.renderRunning), note: "made during render" };
      case "render": return { ...s, count: pipeline.render, state: state(pipeline.render, pipeline.renderRunning), note: pipeline.renderRunning ? "rendering now" : "queued" };
      case "review": return { ...s, count: pipeline.review, state: state(pipeline.review, 0, true), note: "need your review" };
      case "publish": return { ...s, count: pipeline.publish, state: state(pipeline.publish, pipeline.publishRunning), note: pipeline.publishRunning ? "uploading now" : "approved, queued" };
      default: return { ...s, count: null, state: "off" as StageState, note: "analytics not connected" };
    }
  });

  const quick = [
    { href: "/opportunities#new", icon: Lightbulb, title: "Create content from a feature", body: "Add a real product feature for the agent." },
    { href: "/scripts", icon: FileText, title: "Review and edit scripts", body: "Edit, save a version, request a render." },
    { href: "/approvals", icon: CheckCircle2, title: "Open approval queue", body: kpis.awaiting ? `${kpis.awaiting} waiting for you` : "Nothing waiting" },
    { href: "/calendar", icon: Send, title: "Recent publishing activity", body: "What went out, and what failed." },
  ];

  return (
    <div className="space-y-6 fade-in">
      <PageHeader
        label={viewer.workspace.name}
        title="Command center"
        description="Every number here comes from your Supabase data. Nothing is published until a person approves the exact version."
        actions={
          <>
            <AutoRefresh active={busy} />
            {viewer.canEdit && githubDispatchConfig() && (
              <RunButton action={runDailyWorkflow}><Play className="size-3.5" /> Run agent now</RunButton>
            )}
          </>
        }
      />

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Stat label="Opportunities" value={kpis.opportunities} sub={week(kpis.opportunitiesWeek)} />
        <Stat label="Scripts generated" value={kpis.scripts} sub={week(kpis.scriptsWeek)} />
        <Stat label="Videos rendered" value={kpis.videos} sub={week(kpis.videosWeek)} />
        <Stat label="Awaiting approval" value={kpis.awaiting} tone={kpis.awaiting ? "accent" : undefined}
          sub={kpis.awaiting ? <Link className="text-accent hover:underline" href="/approvals">Review now →</Link> : "Queue is clear"} />
        <Stat label="Published" value={kpis.published} sub={week(kpis.publishedWeek)} />
        <Stat label="Failed jobs" value={kpis.failed} tone={kpis.failed ? "danger" : undefined}
          sub={kpis.failed ? <Link className="text-accent hover:underline" href="/agent">Inspect →</Link> : "No failures"} />
      </div>

      <Pipeline stages={stages} />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader label="Live" title="Agent activity" action={<Link href="/agent" className="text-xs text-fg-3 hover:text-fg">All activity →</Link>} />
          <ActivityFeed events={events} titles={titles} timezone={viewer.workspace.timezone} />
        </Card>
        <Card>
          <CardHeader label="Shortcuts" title="Quick actions" />
          <ul className="divide-y divide-border">
            {quick.map(({ href, icon: Icon, title, body }) => (
              <li key={href}>
                <Link href={href} className="group flex items-start gap-3 px-5 py-4 hover:bg-surface-2">
                  <Icon className="mt-0.5 size-4 text-fg-3 group-hover:text-accent" aria-hidden />
                  <span className="flex-1">
                    <span className="block text-[13px] font-medium">{title}</span>
                    <span className="block text-xs text-fg-3">{body}</span>
                  </span>
                  <ArrowUpRight className="size-3.5 text-fg-3 opacity-0 transition-opacity group-hover:opacity-100" aria-hidden />
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
