import Link from "next/link";
import type { ReactNode } from "react";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <main className="grid-bg min-h-dvh px-4 py-16">
      <article className="mx-auto max-w-2xl space-y-5 text-[15px] leading-relaxed text-fg-2 [&_h2]:mt-8 [&_h2]:text-base [&_h2]:font-semibold [&_h2]:text-fg">
        <Link href="/" className="label hover:text-fg">Social Video Agent · ReStructure AI</Link>
        <h1 className="text-3xl font-semibold tracking-tight text-fg">{title}</h1>
        <p className="label">Last updated {updated}</p>
        {children}
      </article>
    </main>
  );
}
