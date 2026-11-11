import Link from "next/link";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Badge, Card, CardHeader, PageHeader, buttonClass, cn } from "@/components/ui";
import { getPosts, getViewer } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { dayKey, monthGrid, parseMonth, shiftMonth } from "@/lib/calendar";
import { postStatus, type Tone } from "@/lib/status";
import type { PublishingJob } from "@/lib/types";

export const metadata = { title: "Publishing Calendar" };

const LEGEND: [string, Tone][] = [
  ["Draft / script", "info"], ["Awaiting approval", "accent"], ["Approved / scheduled", "ok"],
  ["Published", "ok"], ["Failed", "danger"],
];

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const { month: monthParam } = await searchParams;
  const viewer = await getViewer();
  const tz = viewer.workspace.timezone;
  const { year, month } = parseMonth(monthParam, new Date(), tz);
  const supabase = await createClient();
  const [posts, jobsResult] = await Promise.all([
    getPosts(),
    supabase.from("publishing_jobs").select("*").order("scheduled_for", { ascending: false }).limit(200),
  ]);
  const jobs = (jobsResult.data ?? []) as PublishingJob[];
  const titleOf = Object.fromEntries(posts.map((p) => [p.id, p.title ?? "Untitled"]));

  type Item = { id: string; postId: string; title: string; label: string; tone: Tone };
  const byDay = new Map<string, Item[]>();
  const add = (iso: string, item: Item) => {
    const key = dayKey(iso, tz);
    byDay.set(key, [...(byDay.get(key) ?? []), item]);
  };
  const jobPosts = new Set(jobs.map((j) => j.post_id));
  for (const j of jobs) {
    const label = j.status === "succeeded" ? (j.privacy === "public" ? "Published" : "Uploaded · private")
      : j.status === "failed" ? "Publish failed" : j.status === "cancelled" ? "Cancelled" : "Scheduled";
    const tone: Tone = j.status === "succeeded" ? "ok" : j.status === "failed" ? "danger" : j.status === "cancelled" ? "neutral" : "ok";
    add(j.status === "succeeded" ? j.updated_at : j.scheduled_for, { id: j.id, postId: j.post_id, title: titleOf[j.post_id] ?? "Untitled", label, tone });
  }
  for (const p of posts) {
    if (jobPosts.has(p.id)) continue;
    const s = postStatus(p.status);
    add(p.updated_at, { id: p.id, postId: p.id, title: p.title ?? "Untitled", label: s.label, tone: s.tone });
  }

  const cells = monthGrid(year, month);
  const today = dayKey(new Date().toISOString(), tz);
  const monthName = new Intl.DateTimeFormat("en-GB", { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(Date.UTC(year, month, 1)));

  return (
    <div className="space-y-6 fade-in">
      <PageHeader label={`Times shown in ${tz}`} title="Publishing Calendar"
        description="Approved videos publish as soon as the worker runs; scheduled publishing times arrive in a later phase." />
      <Card>
        <CardHeader title={monthName} action={
          <div className="flex gap-1">
            <Link aria-label="Previous month" href={`/calendar?month=${shiftMonth(year, month, -1)}`} className={cn(buttonClass.base, buttonClass.ghost, "w-9 px-0")}><ChevronLeft className="size-4" /></Link>
            <Link href="/calendar" className={cn(buttonClass.base, buttonClass.ghost)}>Today</Link>
            <Link aria-label="Next month" href={`/calendar?month=${shiftMonth(year, month, 1)}`} className={cn(buttonClass.base, buttonClass.ghost, "w-9 px-0")}><ChevronRight className="size-4" /></Link>
          </div>} />
        <div className="flex flex-wrap gap-2 border-b border-border px-5 py-3">
          {LEGEND.map(([l, t]) => <Badge key={l} tone={t} dot>{l}</Badge>)}
        </div>
        <div className="overflow-x-auto">
          <div className="grid min-w-[720px] grid-cols-7" role="grid" aria-label={monthName}>
            {["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d) => (
              <div key={d} role="columnheader" className="label border-b border-border px-3 py-2">{d}</div>
            ))}
            {cells.map((key, i) => (
              <div key={key ?? `x${i}`} role="gridcell" className={cn("min-h-28 border-b border-r border-border p-2", !key && "bg-surface-2/40")}>
                {key && (
                  <>
                    <p className={cn("mb-1 font-mono text-[11px]", key === today ? "text-accent" : "text-fg-3")}>{Number(key.slice(8))}</p>
                    <ul className="space-y-1">
                      {(byDay.get(key) ?? []).slice(0, 4).map((it) => (
                        <li key={it.id}>
                          <Link href={`/approvals/${it.postId}`} title={`${it.title} · ${it.label}`}
                            className={cn("block truncate rounded-md border px-1.5 py-1 text-[11px]",
                              it.tone === "danger" ? "border-accent/30 bg-accent-soft text-accent"
                              : it.tone === "ok" ? "border-ok/30 bg-ok-soft text-ok"
                              : it.tone === "accent" ? "border-accent/40 text-accent"
                              : "border-border bg-surface-2 text-fg-2")}>
                            {it.title}
                          </Link>
                        </li>
                      ))}
                      {(byDay.get(key)?.length ?? 0) > 4 && <li className="text-[11px] text-fg-3">+{byDay.get(key)!.length - 4} more</li>}
                    </ul>
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </Card>
    </div>
  );
}
