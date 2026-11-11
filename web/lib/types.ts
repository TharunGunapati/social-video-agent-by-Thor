export type Level = "info" | "success" | "warning" | "error";
export type JobStatus = "queued" | "running" | "succeeded" | "failed" | "cancelled";

export interface Feature {
  id: string;
  title: string;
  description: string | null;
  status: string;
  source: "company" | "reddit" | "rss" | "manual";
  source_url: string | null;
  source_meta: Record<string, unknown>;
  audience: string | null;
  tone: string | null;
  created_at: string;
}

export interface Post {
  id: string;
  feature_id: string | null;
  title: string | null;
  script: string | null;
  caption: string | null;
  video_url: string | null;
  platform: string | null;
  status: string;
  current_version_id: string | null;
  last_error: string | null;
  checks: string[];
  created_at: string;
  updated_at: string;
}

export interface ContentVersion {
  id: string;
  post_id: string;
  version: number;
  title: string | null;
  script: string;
  caption: string | null;
  video_path: string | null;
  duration_seconds: number | null;
  template: string | null;
  voice: string | null;
  model: string | null;
  content_hash: string;
  created_by: string | null;
  created_at: string;
}

export interface Approval {
  id: string;
  post_id: string;
  version_id: string;
  decision: "approved" | "rejected" | "changes_requested";
  note: string | null;
  reviewer_id: string | null;
  created_at: string;
}

export interface RenderJob {
  id: string;
  post_id: string;
  source_version_id: string;
  output_version_id: string | null;
  status: JobStatus;
  template: string;
  voice: string;
  attempts: number;
  max_attempts: number;
  last_error: string | null;
  run_after: string;
  created_at: string;
  updated_at: string;
}

export interface PublishingJob {
  id: string;
  post_id: string;
  version_id: string;
  platform: string;
  status: JobStatus;
  scheduled_for: string;
  attempts: number;
  max_attempts: number;
  external_id: string | null;
  external_url: string | null;
  privacy: string | null;
  last_error: string | null;
  created_at: string;
  updated_at: string;
}

export interface AgentEvent {
  id: number;
  post_id: string | null;
  feature_id: string | null;
  kind: string;
  level: Level;
  message: string;
  meta: Record<string, unknown>;
  created_at: string;
}

export interface Member {
  user_id: string;
  role: "owner" | "admin" | "reviewer" | "viewer";
  created_at: string;
}
