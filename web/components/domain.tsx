import Link from "next/link";
import {
  AlertTriangle, CheckCircle2, CircleDot, Clapperboard, FileText, Lightbulb, Search, Send, ShieldCheck, XCircle,
} from "lucide-react";
import { Badge, Card, CardHeader, EmptyState, cn } from "@/components/ui";
import { featureStatus, jobStatus, postStatus } from "@/lib/status";
import { formatDateTime, timeAgo } from "@/lib/format";
import type { AgentEvent } from "@/lib/types";

export function PostStatus({ status }: { status: string }) {
  const s = postStatus(status);
  return <Badge tone={s.tone} dot>{s.label}</Badge>;
}
export function JobStatus({ status }: { status: string }) {
  const s = jobStatus(status);
  return <Badge tone={s.tone} dot>{s.label}</Badge>;
}
export function FeatureStatus({ status }: { status: string }) {
  const s = featureStatus(status);
  return <Badge tone={s.tone}>{s.label}</Badge>;
}

const EVENT_ICON: Record<string, typeof CircleDot> = {
  feature: Lightbulb, research: Search, script: FileText, render: Clapperboard, review: ShieldCheck,
  approval: CheckCircle2, publish: Send,
};

const LEVEL_CLASS = {
  info: "text-fg-3 border-border",
  success: "text-ok border-ok/30 bg-ok-soft",
  warning: "text-warn border-warn/30 bg-warn-soft",
  error: "text-accent border-accent/30 bg-accent-soft",
} as const;

export function ActivityFeed({ events, titles, timezone, compact }: {
  events: AgentEvent[]; titles: Record<string, string>; timezone: string; compact?: boolean;
}) {
  if (!events.length) {
    return (
      <EmptyState icon={<CircleDot className="size-4" />} title="No activity yet">
        Agent steps appear here as they happen: discovery, scripts, renders, approvals and publishing.
      </EmptyState>
    );
  }
  return (
    <ol className="divide-y divide-border">
      {events.map((e) => {
        const Icon = e.level === "error" ? XCircle : e.level === "warning" ? AlertTriangle : (EVENT_ICON[e.kind.split(".")[0]] ?? CircleDot);
        const href = e.post_id ? `/scripts/${e.post_id}` : e.feature_id ? "/opportunities" : null;
        const body = (
          <div className="flex gap-3 px-5 py-3">
            <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg border", LEVEL_CLASS[e.level])}>
              <Icon className="size-3.5" aria-hidden />
            </span>
            <div className="min-w-0 flex-1">
              <p className="text-[13px] leading-snug">{e.message}</p>
              <p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-fg-3">
                {e.post_id && titles[e.post_id] && <span className="truncate text-fg-2">{titles[e.post_id]}</span>}
                <time dateTime={e.created_at} title={formatDateTime(e.created_at, timezone)}>{timeAgo(e.created_at)}</time>
                {!compact && <span className="font-mono">{e.kind}</span>}
              </p>
            </div>
          </div>
        );
        return (
          <li key={e.id}>
            {href ? <Link href={href} className="block hover:bg-surface-2">{body}</Link> : body}
          </li>
        );
      })}
    </ol>
  );
}

export type StageState = "idle" | "waiting" | "active" | "attention" | "off";

export function Pipeline({ stages }: {
  stages: { key: string; label: string; color: string; count: number | null; state: StageState; note: string }[];
}) {
  return (
    <Card>
      <CardHeader label="Workflow" title="Discover → Research → Script → Voiceover → Render → Review → Publish → Analyze" />
      <ol className="grid grid-cols-2 gap-px bg-border sm:grid-cols-4 xl:grid-cols-8">
        {stages.map((s, i) => (
          <li key={s.key} className="relative bg-surface p-4">
            <span className="absolute inset-x-0 top-0 h-0.5" style={{ background: s.state === "off" ? "var(--border)" : s.color, opacity: s.state === "idle" ? 0.35 : 1 }} aria-hidden />
            <p className="label">{String(i + 1).padStart(2, "0")} · {s.label}</p>
            <p className="mt-2 font-mono text-2xl tabular-nums">{s.count ?? "—"}</p>
            <p className="mt-1 flex items-center gap-1.5 text-xs text-fg-3">
              <span className={cn("size-1.5 rounded-full",
                s.state === "active" && "pulse-dot bg-warn",
                s.state === "attention" && "bg-accent",
                s.state === "waiting" && "bg-info",
                s.state === "idle" && "bg-fg-3",
                s.state === "off" && "bg-border-strong")} aria-hidden />
              {s.note}
            </p>
          </li>
        ))}
      </ol>
    </Card>
  );
}

export function VideoPlayer({ src, title }: { src: string | undefined; title: string }) {
  if (!src) {
    return (
      <div className="grid aspect-[9/16] w-full place-items-center rounded-xl border border-dashed border-border-strong bg-surface-2 text-center text-xs text-fg-3">
        <span className="px-6">No rendered video yet</span>
      </div>
    );
  }
  return (
    <video controls preload="metadata" playsInline className="aspect-[9/16] w-full rounded-xl border border-border bg-black" aria-label={`Video preview: ${title}`}>
      <source src={src} type="video/mp4" />
    </video>
  );
}

export function SourceBadge({ source }: { source: string }) {
  const label = source === "company" ? "Company feature" : source === "reddit" ? "Reddit · RSS" : source.toUpperCase();
  return <Badge tone={source === "company" ? "info" : "neutral"}>{label}</Badge>;
}
