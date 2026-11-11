# Setup & deployment (v2)

Three parts:

| Part | Runs on | Holds secrets |
|---|---|---|
| **Agent** (`agent/`, Python) | GitHub Actions | Service-role key, Claude, YouTube, ElevenLabs |
| **Dashboard** (`web/`, Next.js) | Vercel | Only the public anon key (+ optional GitHub dispatch token) |
| **Database & videos** | Supabase | — |

Nothing publishes without a person approving the exact version in the dashboard. The database enforces this, not just the UI.

---

## 1. Back up, then migrate Supabase (10 min)

1. **Backup**: Supabase → Database → Backups, or export `features` and `posts` as CSV.
2. SQL Editor → paste **`sql/002_v2.sql`** → Run. It adds tables and security without deleting anything; it is safe to run twice.
3. Authentication → URL Configuration: set **Site URL** to your Vercel URL and add `https://<your-app>.vercel.app/auth/callback` to **Redirect URLs**.
4. Project Settings → API: copy the **Project URL**, **anon** key and **service_role** key.

After this, the old `SUPABASE_KEY` (anon) can no longer write. The agent must use the service-role key (step 2).

**Rollback:** run `sql/002_v2_rollback.sql`. Your original rows stay.

## 2. GitHub Actions secrets (5 min)

Repo → Settings → Secrets and variables → Actions.

| Secret | Required | Notes |
|---|---|---|
| `SUPABASE_URL` | yes | already there |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | **new**: GitHub only, never Vercel |
| `ANTHROPIC_API_KEY` | yes* | Claude writes scripts |
| `GEMINI_API_KEY` | optional | fallback if Claude fails (*one of the two is required) |
| `YOUTUBE_CLIENT_ID` / `_SECRET` / `_REFRESH_TOKEN` | for publishing | from `python agent/youtube_login.py` |
| `ELEVENLABS_API_KEY` | optional | premium voice |

| Variable (Variables tab) | Default | Notes |
|---|---|---|
| `CLAUDE_MODEL` | `claude-sonnet-5-5` | |
| `GEMINI_MODEL` | `gemini-3.5-flash` | |
| `ELEVENLABS_VOICE_ID` | — | |
| `YOUTUBE_PROJECT_AUDITED` | `false` | set `true` only after Google approves the audit |
| `YOUTUBE_PRIVACY` | `public` | used only when audited |

You can delete the old `SUPABASE_KEY` secret.

Workflows:
- **Daily video** (`daily.yml`): 00:00 UTC. Topic → script → checks → render. Never publishes.
- **Process queued jobs** (`worker.yml`): hourly at :17, or immediately when the dashboard dispatches it. Renders requested videos and publishes approved ones. If nothing is queued it exits in a few seconds.
- **Checks** (`ci.yml`): all tests on every push.

## 3. Deploy the dashboard on Vercel (5 min)

1. Vercel → Add New Project → import the repo → **Root Directory: `web`**. Framework preset: Next.js.
2. Environment variables:

| Name | Value |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | anon key (safe in the browser: access rules limit it) |
| `GITHUB_DISPATCH_TOKEN` | optional: fine-grained token, this repo only, **Actions: Read and write** |
| `GITHUB_REPOSITORY` | optional: `owner/social-video-agent` |
| `GITHUB_REF` | optional: `main` |

3. Deploy, then open the site and sign in with your email. **The first person to sign in becomes the owner.** Add others in Settings → Members (they must sign in once first).

The old `dashboard/` folder still works with its existing Vercel project. Delete it once you're happy with `web/`.

## 4. First end-to-end run

1. Dashboard → Content Opportunities → add a real feature.
2. GitHub → Actions → **Daily video** → Run workflow (or "Run agent now" if dispatch is configured).
3. Watch the activity feed: script generated → render queued → video ready for review.
4. Approval Queue → watch the video → **Approve**.
5. The worker uploads it. Until the YouTube audit passes it lands as **private** in YouTube Studio.

## 5. YouTube audit (do this early)

Google forces every upload from an unaudited API project (created after 28 Jul 2020) to private, and those videos can't be made public later. Submit the **YouTube API Services audit** form for the Google Cloud project behind your OAuth client. When approved, set `YOUTUBE_PROJECT_AUDITED=true`.

## Running tests locally

```bash
pip install -r requirements.txt pytest && python -m pytest tests -q   # agent (needs ffmpeg)
cd sql/tests && npm ci && npm test                                     # database rules
cd web && npm ci && npm run lint && npm run typecheck && npm test && npm run build
```

## Known limitations

- **Analytics**: views, likes and comments need the YouTube Analytics API (not built). The page shows only what's recorded.
- **Calendar**: approved videos publish when the worker next runs; picking a future publish time isn't built yet.
- **One video template** (text cards). A vertical version of the black-and-white motion style is next.
- **Reddit** uses the public RSS feed (no engagement numbers). Official API access now needs Reddit's approval.
- **Instagram, Facebook, TikTok**: not implemented; each needs its own app review.
- **One workspace**: all members share it; multi-workspace is not built.
- The **Gemini model names** come from the original code and weren't verified here.
