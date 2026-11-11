# Changelog

## v2: approval-gated agent and new dashboard (11 Nov 2026)

**Needs:** `sql/002_v2.sql` run in Supabase, plus the new `SUPABASE_SERVICE_ROLE_KEY` GitHub secret (see SETUP.md).
**Rollback:** `sql/002_v2_rollback.sql`, then revert this commit. The old `dashboard/` is untouched.

Database (`sql/002_v2.sql`, additive)
- Immutable content versions with a content fingerprint; approvals tied to one version.
- Render and publishing job tables with retries, backoff, idempotency keys and stuck-job recovery.
- Server-side gate: publishing can't start unless the current version is approved, even with the service-role key.
- Activity feed and audit log. Row Level Security on every table; signed-in users read only, and all writes go through checked functions.
- Workspaces and roles (owner, admin, reviewer, viewer); the first sign-in becomes the owner.

Agent
- Claude writes scripts; Gemini is the fallback. Feature audience and tone are used in the prompt.
- Daily run stops at "awaiting approval"; it never uploads by itself.
- Rendered videos go to private Supabase Storage (were lost when the runner ended).
- New `worker.yml` processes renders and approved publishes; skips setup when idle.
- Publishing checks recent uploads before a retry so a video is never uploaded twice.
- Optional ElevenLabs voice. Encoding adds `yuv420p` and `faststart` for platform compatibility.
- Reddit topics store source link and metadata in proper columns.

Dashboard (`web/`, Next.js 16, Tailwind 4)
- Sign-in by email link. Ten sections, mobile drawer, breadcrumbs, keyboard skip link, reduced-motion support, light/dark.
- Every number comes from Supabase. Empty states instead of placeholder charts.
- Approve, reject or request changes (a note is required), edit scripts as new versions, request renders, retry or cancel jobs, add features, add members.

Tests: 27 database, 12 agent, 13 dashboard, and 15 browser checks of the main flow against the real SQL.


## Phase 0 — safety fixes (11 Nov 2026)

No database changes. Safe to roll back by reverting this commit.

- **Uploads are now private, not unlisted.** Google forces every upload from an
  unaudited YouTube API project to private anyway; the code now says so honestly.
  Uploaded posts get status `uploaded_private` instead of `posted`.
- **No duplicate uploads.** A post is claimed (`uploading`) before upload; a failed
  upload resets it to `video_ready` and fails the job so the error is visible.
  The workflow also refuses to run two copies at once.
- **Correct fonts on GitHub Actions.** The workflow ran `agent/make_video.py`, which
  only knew Windows fonts. That file now has the Linux font fallbacks, and the
  workflow installs DejaVu. The duplicate root `make_video.py` was removed: it was
  never run, and its output path pointed outside the project.
- **Feature status moves forward** to `video_ready` and `uploaded_private`.
- **Dashboard is safe against injected HTML.** Titles, scripts and statuses are shown
  as text; only `https:` video links are clickable.
- **Reddit ranking is honest.** The RSS feed has no vote or comment counts, so the
  invented score was replaced by the real position in the hot list.
- `.env.example` now lists the YouTube variables.

Still open (next phases): dashboard has no login, database has no Row Level
Security, no in-app approval step, videos are not stored in Supabase Storage.
