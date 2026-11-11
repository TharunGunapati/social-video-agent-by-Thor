import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function JoinPage() {
  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  if (!claims?.claims?.sub) redirect("/login");
  const { data, error } = await supabase.rpc("claim_default_workspace");
  if (!error && (data === "owner" || data === "already_member")) redirect("/");
  return (
    <main className="grid-bg grid min-h-dvh place-items-center px-4">
      <div className="max-w-md rounded-2xl border border-border bg-surface p-8">
        <p className="label mb-2">Access needed</p>
        <h1 className="text-xl font-semibold">Ask the workspace owner to add you</h1>
        <p className="mt-2 text-sm text-fg-2">
          You&apos;re signed in as <strong>{String(claims.claims.email ?? "this account")}</strong>, but you&apos;re not a member yet.
          The owner can add you from <span className="font-mono text-fg">Settings → Members</span>.
        </p>
        {error && <p className="mt-4 text-sm text-accent">Could not check membership: {error.message}. Has sql/002_v2.sql been run?</p>}
      </div>
    </main>
  );
}
