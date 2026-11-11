import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type {
  AgentEvent, Approval, ContentVersion, Feature, Member, Post, PublishingJob, RenderJob,
} from "@/lib/types";

export const WORKSPACE_ID = "00000000-0000-0000-0000-000000000001";

function must<T>(result: { data: T | null; error: { message: string } | null }, what: string): T {
  if (result.error) throw new Error(`Could not load ${what}: ${result.error.message}`);
  return (result.data ?? []) as T;
}

/** The signed-in user and their role. Redirects when not signed in or not a member. */
export const getViewer = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getClaims();
  const userId = data?.claims?.sub as string | undefined;
  const email = (data?.claims?.email as string | undefined) ?? null;
  if (!userId) redirect("/login");
  const { data: role } = await supabase.rpc("member_role", { p_workspace: WORKSPACE_ID });
  if (!role) redirect("/join");
  const { data: workspace } = await supabase
    .from("workspaces").select("id,name,timezone").eq("id", WORKSPACE_ID).single();
  return {
    userId,
    email,
    role: role as Member["role"],
    canEdit: ["owner", "admin", "reviewer"].includes(role as string),
    workspace: workspace ?? { id: WORKSPACE_ID, name: "Workspace", timezone: "Europe/London" },
  };
});

async function count(table: string, apply?: (q: any) => any) { // eslint-disable-line @typescript-eslint/no-explicit-any
  const supabase = await createClient();
  let query = supabase.from(table).select("id", { count: "exact", head: true });
  if (apply) query = apply(query);
  const { count: n, error } = await query;
  if (error) throw new Error(`Could not count ${table}: ${error.message}`);
  return n ?? 0;
}

export async function getOverview() {
  const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
  const [
    opportunities, opportunitiesWeek, scripts, scriptsWeek, videos, videosWeek,
    awaiting, published, publishedWeek, renderFailed, publishFailed,
    waitingFeatures, researchToday, scriptStage, renderQueued, renderRunning, publishQueued, publishRunning,
  ] = await Promise.all([
    count("features"),
    count("features", (q) => q.gte("created_at", weekAgo)),
    count("posts"),
    count("posts", (q) => q.gte("created_at", weekAgo)),
    count("content_versions", (q) => q.not("video_path", "is", null)),
    count("content_versions", (q) => q.not("video_path", "is", null).gte("created_at", weekAgo)),
    count("posts", (q) => q.eq("status", "awaiting_approval")),
    count("publishing_jobs", (q) => q.eq("status", "succeeded")),
    count("publishing_jobs", (q) => q.eq("status", "succeeded").gte("updated_at", weekAgo)),
    count("render_jobs", (q) => q.eq("status", "failed")),
    count("publishing_jobs", (q) => q.eq("status", "failed")),
    count("features", (q) => q.eq("status", "waiting")),
    count("features", (q) => q.neq("source", "company").gte("created_at", new Date(Date.now() - 864e5).toISOString())),
    count("posts", (q) => q.in("status", ["checked", "scripted", "draft", "changes_requested"])),
    count("render_jobs", (q) => q.eq("status", "queued")),
    count("render_jobs", (q) => q.eq("status", "running")),
    count("publishing_jobs", (q) => q.eq("status", "queued")),
    count("publishing_jobs", (q) => q.eq("status", "running")),
  ]);
  return {
    kpis: {
      opportunities, opportunitiesWeek, scripts, scriptsWeek, videos, videosWeek,
      awaiting, published, publishedWeek, failed: renderFailed + publishFailed,
    },
    pipeline: {
      discover: waitingFeatures, research: researchToday, script: scriptStage,
      voice: renderQueued + renderRunning, render: renderQueued + renderRunning,
      renderRunning, review: awaiting, publish: publishQueued + publishRunning,
      publishRunning, published,
    },
  };
}

export async function getEvents(limit = 20) {
  const supabase = await createClient();
  return must<AgentEvent[]>(
    await supabase.from("agent_events").select("*").order("created_at", { ascending: false }).limit(limit),
    "activity",
  );
}

export async function getFeatures() {
  const supabase = await createClient();
  return must<Feature[]>(
    await supabase.from("features").select("*").order("created_at", { ascending: false }).limit(100),
    "opportunities",
  );
}

export async function getPosts(statuses?: string[]) {
  const supabase = await createClient();
  let query = supabase.from("posts").select("*").order("updated_at", { ascending: false }).limit(100);
  if (statuses) query = query.in("status", statuses);
  return must<Post[]>(await query, "content");
}

export async function getPost(id: string) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("posts").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  const post = data as Post;
  const [versions, approvals, renders, publishes, feature, events] = await Promise.all([
    supabase.from("content_versions").select("*").eq("post_id", id).order("version", { ascending: false }),
    supabase.from("approvals").select("*").eq("post_id", id).order("created_at", { ascending: false }),
    supabase.from("render_jobs").select("*").eq("post_id", id).order("created_at", { ascending: false }),
    supabase.from("publishing_jobs").select("*").eq("post_id", id).order("created_at", { ascending: false }),
    post.feature_id
      ? supabase.from("features").select("*").eq("id", post.feature_id).maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    supabase.from("agent_events").select("*").eq("post_id", id).order("created_at", { ascending: false }).limit(30),
  ]);
  return {
    post,
    versions: must<ContentVersion[]>(versions, "versions"),
    approvals: must<Approval[]>(approvals, "approvals"),
    renders: must<RenderJob[]>(renders, "render jobs"),
    publishes: must<PublishingJob[]>(publishes, "publishing jobs"),
    feature: (feature.data ?? null) as Feature | null,
    events: must<AgentEvent[]>(events, "activity"),
  };
}

export async function getVideoVersions(limit = 60) {
  const supabase = await createClient();
  return must<ContentVersion[]>(
    await supabase.from("content_versions").select("*").not("video_path", "is", null)
      .order("created_at", { ascending: false }).limit(limit),
    "videos",
  );
}

export async function getJobs() {
  const supabase = await createClient();
  const [renders, publishes] = await Promise.all([
    supabase.from("render_jobs").select("*").order("created_at", { ascending: false }).limit(50),
    supabase.from("publishing_jobs").select("*").order("created_at", { ascending: false }).limit(50),
  ]);
  return {
    renders: must<RenderJob[]>(renders, "render jobs"),
    publishes: must<PublishingJob[]>(publishes, "publishing jobs"),
  };
}

export async function getMembers() {
  const supabase = await createClient();
  return must<Member[]>(await supabase.from("workspace_members").select("*").order("created_at"), "members");
}

export async function getLatestModel() {
  const supabase = await createClient();
  const { data } = await supabase.from("content_versions").select("model,created_at")
    .not("model", "in", '("human edit","imported")').order("created_at", { ascending: false }).limit(1);
  return (data?.[0] as { model: string; created_at: string } | undefined) ?? null;
}

/** Signed, short-lived links for private videos. */
export async function signVideos(paths: string[]) {
  const unique = [...new Set(paths.filter(Boolean))];
  if (!unique.length) return {} as Record<string, string>;
  const supabase = await createClient();
  const { data } = await supabase.storage.from("videos").createSignedUrls(unique, 3600);
  const map: Record<string, string> = {};
  for (const item of data ?? []) if (item.path && item.signedUrl) map[item.path] = item.signedUrl;
  return map;
}

export async function postTitles(ids: string[]) {
  const unique = [...new Set(ids.filter(Boolean))];
  if (!unique.length) return {} as Record<string, string>;
  const supabase = await createClient();
  const { data } = await supabase.from("posts").select("id,title").in("id", unique);
  return Object.fromEntries((data ?? []).map((p) => [p.id, p.title ?? "Untitled"])) as Record<string, string>;
}
