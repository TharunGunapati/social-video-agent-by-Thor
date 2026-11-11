import type { Metadata } from "next";
import { LoginForm } from "./form";

export const metadata: Metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; error?: string }> }) {
  const { next, error } = await searchParams;
  return (
    <main className="grid-bg grid min-h-dvh place-items-center px-4">
      <div className="w-full max-w-sm fade-in">
        <div className="mb-8 flex items-center gap-2.5">
          <span className="grid size-8 place-items-center rounded-lg bg-accent font-mono text-xs font-bold text-white">SV</span>
          <span className="text-sm font-semibold">Social Video Agent</span>
        </div>
        <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
        <p className="mb-6 mt-1.5 text-sm text-fg-2">Review scripts, approve videos and watch the agent work.</p>
        {error && <p role="alert" className="mb-4 rounded-lg border border-accent/30 bg-accent-soft p-3 text-sm text-accent">That link has expired or was already used. Request a new one.</p>}
        <LoginForm next={next} />
        <p className="label mt-8">Nothing is published without a person&apos;s approval</p>
        <p className="mt-3 text-xs text-fg-3">
          <a href="/privacy" className="hover:text-fg">Privacy</a> · <a href="/terms" className="hover:text-fg">Terms</a>
        </p>
      </div>
    </main>
  );
}
