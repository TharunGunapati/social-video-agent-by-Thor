import Link from "next/link";
import { CheckCircle2 } from "lucide-react";
import { AutoRefresh } from "@/components/auto-refresh";
import { PostStatus } from "@/components/domain";
import { Card, CardHeader, EmptyState, PageHeader } from "@/components/ui";
import { getPosts, getViewer } from "@/lib/data";
import { formatDateTime, timeAgo } from "@/lib/format";

export const metadata = { title: "Approval Queue" };

export default async function ApprovalsPage() {
  const [viewer, waiting, recent] = await Promise.all([
    getViewer(),
    getPosts(["awaiting_approval"]),
    getPosts(["approved", "rejected", "changes_requested", "uploaded_private", "published", "publish_failed"]),
  ]);
  const publishing = recent.some((p) => p.status === "approved");

  return (
    <div className="space-y-6 fade-in">
      <PageHeader
        label="Human approval"
        title="Approval Queue"
        description="Approval applies to one exact version. If the script, caption or video changes afterwards, it comes back here."
        actions={<AutoRefresh active={publishing} />}
      />
      <Card>
        <CardHeader label={`${waiting.length} waiting`} title="Ready for review" />
        {waiting.length === 0 ? (
          <EmptyState icon={<CheckCircle2 className="size-4" />} title="Nothing to review">
            Rendered videos appear here. Nothing is published until you approve it.
          </EmptyState>
        ) : (
          <ol className="divide-y divide-border">
            {waiting.map((p, i) => (
              <li key={p.id}>
                <Link href={`/approvals/${p.id}`} className="flex items-center gap-4 px-5 py-3.5 hover:bg-surface-2">
                  <span className="w-6 font-mono text-xs text-fg-3 tabular-nums">{i + 1}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium">{p.title ?? "Untitled"}</span>
                    <span className="block truncate text-xs text-fg-3">{(p.script ?? "").split("\n")[0]}</span>
                  </span>
                  <span className="hidden text-xs text-fg-3 sm:block">{timeAgo(p.updated_at)}</span>
                  <PostStatus status={p.status} />
                </Link>
              </li>
            ))}
          </ol>
        )}
      </Card>

      <Card>
        <CardHeader label="History" title="Recent decisions" />
        {recent.length === 0 ? (
          <EmptyState title="No decisions yet" />
        ) : (
          <ul className="divide-y divide-border">
            {recent.slice(0, 20).map((p) => (
              <li key={p.id}>
                <Link href={`/approvals/${p.id}`} className="flex items-center gap-4 px-5 py-3 hover:bg-surface-2">
                  <span className="min-w-0 flex-1 truncate text-sm">{p.title ?? "Untitled"}</span>
                  <span className="hidden text-xs text-fg-3 sm:block">{formatDateTime(p.updated_at, viewer.workspace.timezone)}</span>
                  <PostStatus status={p.status} />
                </Link>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
