import { ExternalLink, Lightbulb } from "lucide-react";
import { FeatureForm } from "@/components/feature-form";
import { FeatureStatus, SourceBadge } from "@/components/domain";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { getFeatures, getViewer } from "@/lib/data";
import { safeUrl, timeAgo } from "@/lib/format";

export const metadata = { title: "Content Opportunities" };

export default async function OpportunitiesPage() {
  const [viewer, features] = await Promise.all([getViewer(), getFeatures()]);
  const waiting = features.filter((f) => f.status === "waiting").length;
  return (
    <div className="space-y-6 fade-in">
      <PageHeader label="Research" title="Content Opportunities"
        description="Company features come first. When none are waiting, the agent reads Reddit's public RSS feeds as a fallback — clearly labelled, with no invented engagement numbers." />
      <div className="grid gap-6 lg:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader label={`${features.length} total · ${waiting} waiting`} title="Opportunities" />
          {features.length === 0 ? (
            <EmptyState icon={<Lightbulb className="size-4" />} title="No opportunities yet">Add your first product feature.</EmptyState>
          ) : (
            <ol className="divide-y divide-border">
              {features.map((f, i) => {
                const url = safeUrl(f.source_url);
                const body = f.source === "reddit" ? (f.description ?? "").split("\n\n").slice(1).join(" ") : f.description;
                return (
                  <li key={f.id} className="flex gap-4 px-5 py-4">
                    <span className="w-6 pt-0.5 font-mono text-xs text-fg-3 tabular-nums">{i + 1}</span>
                    <div className="min-w-0 flex-1 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="text-sm font-medium">{f.title}</p>
                        <SourceBadge source={f.source} />
                        <FeatureStatus status={f.status} />
                      </div>
                      {body && <p className="line-clamp-2 text-[13px] text-fg-2">{body}</p>}
                      <p className="flex flex-wrap gap-x-3 text-xs text-fg-3">
                        {f.audience && <span>Audience: {f.audience}</span>}
                        {f.tone && <span>Tone: {f.tone}</span>}
                        {typeof f.source_meta?.subreddit === "string" && <span>{f.source_meta.subreddit}</span>}
                        <span>{timeAgo(f.created_at)}</span>
                        {url && <a href={url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 text-accent hover:underline">Source <ExternalLink className="size-3" /></a>}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </Card>
        <div id="new" className="scroll-mt-20">
          <Card>
            <CardHeader label="Create content" title="Add a product feature" />
            <div className="p-5">
              {viewer.canEdit ? <FeatureForm /> : <p className="text-sm text-fg-3">Viewers can&apos;t add features.</p>}
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
