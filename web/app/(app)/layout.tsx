import { Shell } from "@/components/shell";
import { getViewer } from "@/lib/data";
import { createClient } from "@/lib/supabase/server";
import { signOut } from "./actions";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  const supabase = await createClient();
  const { count } = await supabase.from("posts").select("id", { count: "exact", head: true }).eq("status", "awaiting_approval");
  return (
    <Shell email={viewer.email} role={viewer.role} pending={count ?? 0} signOut={signOut}>
      {children}
    </Shell>
  );
}
