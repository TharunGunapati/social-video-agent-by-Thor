export type Tone = "neutral" | "info" | "ok" | "warn" | "danger" | "accent";

const POST_STATUS: Record<string, { label: string; tone: Tone }> = {
  draft: { label: "Draft", tone: "neutral" },
  checked: { label: "Checks passed", tone: "info" },
  scripted: { label: "Script ready", tone: "info" },
  blocked: { label: "Blocked by checks", tone: "danger" },
  render_queued: { label: "Render queued", tone: "warn" },
  render_failed: { label: "Render failed", tone: "danger" },
  video_ready: { label: "Video ready", tone: "info" },
  awaiting_approval: { label: "Awaiting approval", tone: "accent" },
  approved: { label: "Approved", tone: "ok" },
  rejected: { label: "Rejected", tone: "danger" },
  changes_requested: { label: "Changes requested", tone: "warn" },
  uploading: { label: "Uploading", tone: "warn" },
  uploaded_private: { label: "On YouTube · private", tone: "ok" },
  published: { label: "Published", tone: "ok" },
  publish_failed: { label: "Publish failed", tone: "danger" },
  posted: { label: "Posted (v1)", tone: "ok" },
};

const JOB_STATUS: Record<string, { label: string; tone: Tone }> = {
  queued: { label: "Queued", tone: "neutral" },
  running: { label: "Running", tone: "warn" },
  succeeded: { label: "Succeeded", tone: "ok" },
  failed: { label: "Failed", tone: "danger" },
  cancelled: { label: "Cancelled", tone: "neutral" },
};

const FEATURE_STATUS: Record<string, { label: string; tone: Tone }> = {
  waiting: { label: "Waiting", tone: "info" },
  scripted: { label: "Scripted", tone: "info" },
  blocked: { label: "Blocked", tone: "danger" },
  video_ready: { label: "Video ready", tone: "info" },
  uploaded_private: { label: "Uploaded", tone: "ok" },
  published: { label: "Published", tone: "ok" },
  discarded: { label: "Discarded", tone: "neutral" },
};

function humanize(value: string) {
  const text = value.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
}

export function postStatus(status: string) {
  return POST_STATUS[status] ?? { label: humanize(status), tone: "neutral" as Tone };
}
export function jobStatus(status: string) {
  return JOB_STATUS[status] ?? { label: humanize(status), tone: "neutral" as Tone };
}
export function featureStatus(status: string) {
  return FEATURE_STATUS[status] ?? { label: humanize(status), tone: "neutral" as Tone };
}

/** Which posts can a reviewer act on right now? */
export function canReview(status: string) {
  return status === "awaiting_approval";
}

/** Can a render be requested for a post in this state? */
export function canRequestRender(status: string, hasVersion: boolean) {
  return hasVersion && !["blocked", "render_queued", "uploading"].includes(status);
}

export const PIPELINE = [
  { key: "discover", label: "Discover", color: "var(--stage-discover)" },
  { key: "research", label: "Research", color: "var(--stage-discover)" },
  { key: "script", label: "Script", color: "var(--stage-script)" },
  { key: "voice", label: "Voiceover", color: "var(--stage-render)" },
  { key: "render", label: "Render", color: "var(--stage-render)" },
  { key: "review", label: "Review", color: "var(--stage-review)" },
  { key: "publish", label: "Publish", color: "var(--stage-publish)" },
  { key: "analyze", label: "Analyze", color: "var(--stage-publish)" },
] as const;
