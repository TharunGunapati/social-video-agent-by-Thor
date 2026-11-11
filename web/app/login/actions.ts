"use server";

import { headers } from "next/headers";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";

export type LoginState = { ok: boolean; message: string } | null;

export async function sendMagicLink(_: LoginState, form: FormData): Promise<LoginState> {
  const parsed = z.object({
    email: z.string().trim().email(),
    next: z.string().regex(/^\/[\w\-/]*$/).optional().catch(undefined),
  }).safeParse(Object.fromEntries(form));
  if (!parsed.success) return { ok: false, message: "Enter a valid email address." };

  const h = await headers();
  const origin = `${h.get("x-forwarded-proto") ?? "https"}://${h.get("x-forwarded-host") ?? h.get("host")}`;
  const next = parsed.data.next ?? "/";
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: parsed.data.email,
    options: { emailRedirectTo: `${origin}/auth/callback?next=${encodeURIComponent(next)}` },
  });
  if (error) return { ok: false, message: error.message };
  return { ok: true, message: "Check your email for a sign-in link." };
}
