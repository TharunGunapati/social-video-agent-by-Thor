"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { githubDispatchConfig } from "@/lib/env";
import { WORKSPACE_ID } from "@/lib/data";

export type ActionState = { ok: boolean; message: string } | null;

const uuid = z.string().uuid();

function fail(message: string): ActionState {
  return { ok: false, message };
}

/** Database errors are written for people; pass them through, trimmed. */
function dbError(error: { message: string }): ActionState {
  return fail(error.message.replace(/^.*?ERROR:\s*/, "").slice(0, 300));
}

/** Start a GitHub workflow now. Optional: without a token the hourly schedule picks work up. */
async function dispatch(workflow: "worker.yml" | "daily.yml") {
  const config = githubDispatchConfig();
  if (!config) return "queued";
  try {
    const response = await fetch(
      `https://api.github.com/repos/${config.repo}/actions/workflows/${workflow}/dispatches`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${config.token}`,
          Accept: "application/vnd.github+json",
          "X-GitHub-Api-Version": "2022-11-28",
        },
        body: JSON.stringify({ ref: config.ref }),
        cache: "no-store",
        signal: AbortSignal.timeout(10_000),
      },
    );
    return response.status === 204 ? "started" : "queued";
  } catch {
    return "queued";
  }
}

function refreshAll(postId?: string) {
  revalidatePath("/", "layout");
  if (postId) {
    revalidatePath(`/approvals/${postId}`);
    revalidatePath(`/scripts/${postId}`);
  }
}

const featureSchema = z.object({
  title: z.string().trim().min(3, "Title needs at least 3 characters").max(140),
  description: z.string().trim().min(10, "Describe the feature in at least 10 characters").max(2000),
  audience: z.string().trim().max(140).optional(),
  tone: z.string().trim().max(80).optional(),
});

export async function addFeature(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = featureSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_feature", {
    p_title: parsed.data.title,
    p_description: parsed.data.description,
    p_audience: parsed.data.audience || null,
    p_tone: parsed.data.tone || null,
  });
  if (error) return dbError(error);
  refreshAll();
  return { ok: true, message: "Feature added. The next daily run will write a script for it." };
}

const scriptSchema = z.object({
  postId: uuid,
  script: z.string().trim().min(10, "The script is too short").max(4000),
  caption: z.string().trim().max(2000).optional(),
});

export async function saveScript(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = scriptSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.rpc("save_script_version", {
    p_post: parsed.data.postId,
    p_script: parsed.data.script,
    p_caption: parsed.data.caption ?? "",
    p_title: null,
  });
  if (error) return dbError(error);
  refreshAll(parsed.data.postId);
  return { ok: true, message: "Saved as a new version. Render it again, then it needs a fresh approval." };
}

const renderSchema = z.object({
  postId: uuid,
  voice: z.enum(["gtts", "elevenlabs"]).default("gtts"),
});

export async function requestRender(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = renderSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Invalid render request");
  const supabase = await createClient();
  const { error } = await supabase.rpc("request_render", {
    p_post: parsed.data.postId, p_template: "text_cards", p_voice: parsed.data.voice,
  });
  if (error) return dbError(error);
  const how = await dispatch("worker.yml");
  refreshAll(parsed.data.postId);
  return {
    ok: true,
    message: how === "started"
      ? "Render queued and the worker has been started."
      : "Render queued. The hourly worker will pick it up.",
  };
}

const decisionSchema = z.object({
  postId: uuid,
  versionId: uuid,
  decision: z.enum(["approved", "rejected", "changes_requested"]),
  note: z.string().trim().max(1000).optional(),
});

export async function decide(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = decisionSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Invalid decision");
  const { postId, versionId, decision, note } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_approval", {
    p_post: postId, p_version: versionId, p_decision: decision, p_note: note || null,
  });
  if (error) return dbError(error);
  const how = decision === "approved" ? await dispatch("worker.yml") : null;
  refreshAll(postId);
  if (decision === "approved") {
    return {
      ok: true,
      message: how === "started"
        ? "Approved. Publishing has started."
        : "Approved. The hourly worker will publish it.",
    };
  }
  return { ok: true, message: decision === "rejected" ? "Rejected." : "Changes requested." };
}

const jobSchema = z.object({ kind: z.enum(["render", "publish"]), jobId: uuid });

export async function retryJob(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = jobSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Invalid job");
  const supabase = await createClient();
  const { error } = await supabase.rpc("retry_job", { p_kind: parsed.data.kind, p_job: parsed.data.jobId });
  if (error) return dbError(error);
  await dispatch("worker.yml");
  refreshAll();
  return { ok: true, message: "Job queued again." };
}

export async function cancelJob(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = jobSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail("Invalid job");
  const supabase = await createClient();
  const { error } = await supabase.rpc("cancel_job", { p_kind: parsed.data.kind, p_job: parsed.data.jobId });
  if (error) return dbError(error);
  refreshAll();
  return { ok: true, message: "Job cancelled." };
}

export async function runDailyWorkflow(): Promise<ActionState> {
  const supabase = await createClient();
  const { data: canEdit } = await supabase.rpc("can_edit", { p_workspace: WORKSPACE_ID });
  if (!canEdit) return fail("Only owners, admins and reviewers can start the agent.");
  if (!githubDispatchConfig()) {
    return fail("Add GITHUB_DISPATCH_TOKEN and GITHUB_REPOSITORY in Vercel to start runs from here.");
  }
  const how = await dispatch("daily.yml");
  return how === "started"
    ? { ok: true, message: "Agent run started in GitHub Actions. Progress appears in the activity feed." }
    : fail("GitHub did not accept the request. Check the token's Actions permission.");
}

const memberSchema = z.object({
  email: z.string().trim().email("Enter a valid email"),
  role: z.enum(["admin", "reviewer", "viewer"]),
});

export async function addMember(_: ActionState, form: FormData): Promise<ActionState> {
  const parsed = memberSchema.safeParse(Object.fromEntries(form));
  if (!parsed.success) return fail(parsed.error.issues[0].message);
  const supabase = await createClient();
  const { error } = await supabase.rpc("add_member", {
    p_workspace: WORKSPACE_ID, p_email: parsed.data.email, p_role: parsed.data.role,
  });
  if (error) return dbError(error);
  revalidatePath("/settings");
  return { ok: true, message: `${parsed.data.email} added as ${parsed.data.role}.` };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}
