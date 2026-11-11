import { MemberForm } from "@/components/member-form";
import { Badge, Card, CardHeader, PageHeader } from "@/components/ui";
import { getMembers, getViewer } from "@/lib/data";
import { formatDateTime, shortId } from "@/lib/format";

export const metadata = { title: "Settings" };

const ROLES = [
  ["Owner / Admin", "Everything, including adding members."],
  ["Reviewer", "Add features, edit scripts, request renders, approve or reject."],
  ["Viewer", "Read-only."],
];

export default async function SettingsPage() {
  const [viewer, members] = await Promise.all([getViewer(), getMembers()]);
  const canManage = viewer.role === "owner" || viewer.role === "admin";
  return (
    <div className="space-y-6 fade-in">
      <PageHeader label="Workspace" title="Settings" />
      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader label="General" title={viewer.workspace.name} />
          <dl className="grid grid-cols-[140px_1fr] gap-y-3 p-5 text-sm">
            <dt className="text-fg-3">Time zone</dt><dd>{viewer.workspace.timezone}</dd>
            <dt className="text-fg-3">Daily run</dt><dd>00:00 UTC (GitHub Actions)</dd>
            <dt className="text-fg-3">Worker</dt><dd>Hourly, or immediately when dispatch is configured</dd>
            <dt className="text-fg-3">Your role</dt><dd><Badge>{viewer.role}</Badge></dd>
          </dl>
        </Card>
        <Card>
          <CardHeader label="Access" title="Roles" />
          <ul className="divide-y divide-border">
            {ROLES.map(([r, d]) => <li key={r} className="px-5 py-3 text-sm"><p className="font-medium">{r}</p><p className="text-xs text-fg-3">{d}</p></li>)}
          </ul>
        </Card>
      </div>
      <Card>
        <CardHeader label={`${members.length} members`} title="Members" />
        <ul className="divide-y divide-border">
          {members.map((m) => (
            <li key={m.user_id} className="flex items-center gap-3 px-5 py-3 text-sm">
              <span className="font-mono text-xs text-fg-3">{shortId(m.user_id)}</span>
              <span className="flex-1">{m.user_id === viewer.userId ? `${viewer.email ?? "You"} (you)` : "Member"}</span>
              <Badge tone={m.role === "owner" ? "accent" : "neutral"}>{m.role}</Badge>
              <span className="hidden text-xs text-fg-3 sm:block">since {formatDateTime(m.created_at, viewer.workspace.timezone)}</span>
            </li>
          ))}
        </ul>
        {canManage && <div className="border-t border-border p-5"><MemberForm /></div>}
      </Card>
    </div>
  );
}
