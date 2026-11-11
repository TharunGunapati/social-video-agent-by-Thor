import Link from "next/link";
import { FileText } from "lucide-react";
import { PostStatus } from "@/components/domain";
import { ButtonLink, Card, EmptyState, PageHeader } from "@/components/ui";
import { getPosts } from "@/lib/data";
import { timeAgo } from "@/lib/format";

export const metadata = { title: "Script Studio" };

export default async function ScriptsPage() {
  const posts = await getPosts();
  return (
    <div className="space-y-6 fade-in">
      <PageHeader label="Writing" title="Script Studio"
        description="Scripts written by the agent from your features. Edit any script; each save is a new version that must be rendered and approved again."
        actions={<ButtonLink href="/opportunities#new" variant="primary">New feature</ButtonLink>} />
      <Card>
        {posts.length === 0 ? (
          <EmptyState icon={<FileText className="size-4" />} title="No scripts yet"
            action={<ButtonLink href="/opportunities#new">Add a feature</ButtonLink>}>
            Add a product feature. The daily agent run writes its script.
          </EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <caption className="sr-only">Scripts</caption>
              <thead>
                <tr className="border-b border-border text-left">
                  <th scope="col" className="label px-5 py-3 font-normal">#</th>
                  <th scope="col" className="label px-2 py-3 font-normal">Title</th>
                  <th scope="col" className="label hidden px-2 py-3 font-normal md:table-cell">Opening line</th>
                  <th scope="col" className="label px-2 py-3 font-normal">Status</th>
                  <th scope="col" className="label hidden px-5 py-3 text-right font-normal sm:table-cell">Updated</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {posts.map((p, i) => (
                  <tr key={p.id} className="hover:bg-surface-2">
                    <td className="px-5 py-3 font-mono text-xs text-fg-3">{i + 1}</td>
                    <td className="max-w-[260px] px-2 py-3">
                      <Link href={`/scripts/${p.id}`} className="block truncate font-medium hover:text-accent">{p.title ?? "Untitled"}</Link>
                    </td>
                    <td className="hidden max-w-[360px] truncate px-2 py-3 text-fg-3 md:table-cell">{(p.script ?? "").split("\n")[0]}</td>
                    <td className="px-2 py-3"><PostStatus status={p.status} /></td>
                    <td className="hidden px-5 py-3 text-right text-xs text-fg-3 sm:table-cell">{timeAgo(p.updated_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </div>
  );
}
