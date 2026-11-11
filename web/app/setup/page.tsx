import { hasSupabaseEnv } from "@/lib/env";
import { redirect } from "next/navigation";

export default function SetupPage() {
  if (hasSupabaseEnv()) redirect("/");
  return (
    <main className="grid-bg grid min-h-dvh place-items-center px-4">
      <div className="max-w-lg rounded-2xl border border-border bg-surface p-8">
        <p className="label mb-2">Setup</p>
        <h1 className="text-xl font-semibold">Connect Supabase</h1>
        <p className="mt-2 text-sm text-fg-2">
          Add these environment variables in Vercel (Project → Settings → Environment Variables), then redeploy:
        </p>
        <pre className="mt-4 overflow-x-auto rounded-lg border border-border bg-surface-2 p-3 font-mono text-xs">{`NEXT_PUBLIC_SUPABASE_URL
NEXT_PUBLIC_SUPABASE_ANON_KEY`}</pre>
      </div>
    </main>
  );
}
