import { Badge, Card, PageHeader } from "@/components/ui";
import { getLatestModel, getViewer } from "@/lib/data";
import { githubDispatchConfig } from "@/lib/env";
import { createClient } from "@/lib/supabase/server";
import { timeAgo } from "@/lib/format";
import type { Tone } from "@/lib/status";

export const metadata = { title: "Integrations" };

type Row = { name: string; role: string; state: string; tone: Tone; evidence: string; setup: string };

export default async function IntegrationsPage() {
  await getViewer();
  const supabase = await createClient();
  const [model, lastPublish, lastRender, lastReddit] = await Promise.all([
    getLatestModel(),
    supabase.from("publishing_jobs").select("updated_at,privacy").eq("status", "succeeded").order("updated_at", { ascending: false }).limit(1),
    supabase.from("render_jobs").select("updated_at").eq("status", "succeeded").order("updated_at", { ascending: false }).limit(1),
    supabase.from("features").select("created_at").eq("source", "reddit").order("created_at", { ascending: false }).limit(1),
  ]);
  const pub = lastPublish.data?.[0];
  const ren = lastRender.data?.[0];
  const red = lastReddit.data?.[0];
  const dispatch = githubDispatchConfig();

  const rows: Row[] = [
    { name: "Supabase", role: "Database, auth, video storage", state: "Connected", tone: "ok",
      evidence: "You are reading this page through it.", setup: "sql/002_v2.sql must be applied." },
    { name: "Claude / Gemini", role: "Script writing", state: model ? "Working" : "No scripts yet",
      tone: model ? "ok" : "neutral", evidence: model ? `Last script by ${model.model}, ${timeAgo(model.created_at)}.` : "No AI-written script recorded yet.",
      setup: "GitHub secrets: ANTHROPIC_API_KEY (and optionally GEMINI_API_KEY)." },
    { name: "GitHub Actions", role: "Rendering with FFmpeg, publishing worker", state: ren ? "Working" : "No renders yet",
      tone: ren ? "ok" : "neutral", evidence: ren ? `Last successful render ${timeAgo(ren.updated_at)}.` : "No completed render recorded.",
      setup: "Secrets: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY." },
    { name: "Start runs from dashboard", role: "Immediate workflow dispatch", state: dispatch ? "Configured" : "Not configured",
      tone: dispatch ? "ok" : "neutral", evidence: dispatch ? `Repository ${dispatch.repo}.` : "Hourly schedule is used instead.",
      setup: "Vercel env: GITHUB_DISPATCH_TOKEN, GITHUB_REPOSITORY." },
    { name: "YouTube", role: "Shorts publishing", state: pub ? "Working" : "Not verified",
      tone: pub ? "ok" : "warn", evidence: pub ? `Last upload ${timeAgo(pub.updated_at)} (${pub.privacy}).` : "No successful upload recorded.",
      setup: "GitHub secrets: YOUTUBE_CLIENT_ID/SECRET/REFRESH_TOKEN. Uploads stay private until Google's API audit passes." },
    { name: "Reddit", role: "Trend research", state: "Limited", tone: "warn",
      evidence: red ? `Last topic ${timeAgo(red.created_at)} via public RSS (no engagement data).` : "Public RSS feed only.",
      setup: "Official API access now requires Reddit's approval." },
    { name: "ElevenLabs", role: "Premium voiceover", state: "Optional", tone: "neutral",
      evidence: "Used only when a render requests it.", setup: "GitHub: ELEVENLABS_API_KEY secret, ELEVENLABS_VOICE_ID variable." },
    { name: "YouTube Analytics", role: "Views, likes, comments", state: "Planned", tone: "neutral",
      evidence: "Not built yet.", setup: "Phase 8." },
    { name: "Instagram Reels", role: "Publishing", state: "Unavailable", tone: "neutral",
      evidence: "No API access.", setup: "Needs a professional account and Meta app review." },
    { name: "Facebook Reels", role: "Publishing", state: "Unavailable", tone: "neutral",
      evidence: "No API access.", setup: "Needs a Meta app with publishing permissions." },
    { name: "TikTok", role: "Publishing", state: "Unavailable", tone: "neutral",
      evidence: "No API access.", setup: "Needs TikTok Content Posting API approval." },
  ];

  return (
    <div className="space-y-6 fade-in">
      <PageHeader label="Connections" title="Integrations"
        description="“Working” means there is a recorded success, not just a saved key. Secrets live in GitHub and Vercel, never in the browser." />
      <Card>
        <ul className="divide-y divide-border">
          {rows.map((r, i) => (
            <li key={r.name} className="grid gap-2 px-5 py-4 sm:grid-cols-[28px_1.1fr_120px_1.6fr] sm:items-start sm:gap-4">
              <span className="hidden font-mono text-xs text-fg-3 sm:block">{String(i + 1).padStart(2, "0")}</span>
              <div><p className="text-sm font-medium">{r.name}</p><p className="text-xs text-fg-3">{r.role}</p></div>
              <div><Badge tone={r.tone} dot>{r.state}</Badge></div>
              <div className="text-xs"><p className="text-fg-2">{r.evidence}</p><p className="mt-0.5 text-fg-3">{r.setup}</p></div>
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
