import Link from "next/link";
import { BarChart3 } from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, PageHeader, Stat } from "@/components/ui";
import { getViewer } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { formatDateTime, safeUrl } from "@/lib/format";
import type { PublishingJob } from "@/lib/types";

export const metadata = { title: "Analytics" };

export default async function AnalyticsPage() {
  const viewer = await getViewer();
  const supabase = await createClient();
  const { data } = await supabase.from("publishing_jobs").select("*").eq("status", "succeeded")
    .order("updated_at", { ascending: false }).limit(50);
  const published = (data ?? []) as PublishingJob[];
  const { data: posts } = await supabase.from("posts").select("id,title").in("id", published.map((p) => p.post_id));
  const titles = Object.fromEntries((posts ?? []).map((p) => [p.id, p.title]));
  const publicCount = published.filter((p) => p.privacy === "public").length;

  return (
    <div className="space-y-6 fade-in">
      <PageHeader label="Performance" title="Analytics"
        description="Only verified numbers are shown. View, like and comment counts need the YouTube Analytics connection, which isn't set up yet." />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Videos uploaded" value={published.length} sub="Recorded by the publisher" />
        <Stat label="Public" value={publicCount} sub="Needs YouTube's API audit" />
        <Stat label="Views" value="—" sub="Not connected" />
        <Stat label="Engagement rate" value="—" sub="Not connected" />
      </div>
      <Card>
        <CardHeader label="YouTube" title="Performance over time" />
        <EmptyState icon={<BarChart3 className="size-4" />} title="No verified performance data yet"
          action={<Link href="/integrations" className="text-sm text-accent hover:underline">See what&apos;s needed →</Link>}>
          Charts appear once the YouTube Analytics API is connected and videos are public. Nothing here is estimated.
        </EmptyState>
      </Card>
      <Card>
        <CardHeader label="Uploads" title="Published videos" />
        {published.length === 0 ? <EmptyState title="Nothing uploaded yet" /> : (
          <ul className="divide-y divide-border">
            {published.map((p) => {
              const url = safeUrl(p.external_url);
              return (
                <li key={p.id} className="flex flex-wrap items-center gap-3 px-5 py-3 text-sm">
                  <span className="min-w-0 flex-1 truncate">{titles[p.post_id] ?? "Untitled"}</span>
                  <Badge tone={p.privacy === "public" ? "ok" : "neutral"}>{p.privacy ?? "unknown"}</Badge>
                  {url && <a href={url} target="_blank" rel="noopener noreferrer" className="text-xs text-accent hover:underline">YouTube</a>}
                  <time className="text-xs text-fg-3">{formatDateTime(p.updated_at, viewer.workspace.timezone)}</time>
                </li>
              );
            })}
          </ul>
        )}
      </Card>
    </div>
  );
}
