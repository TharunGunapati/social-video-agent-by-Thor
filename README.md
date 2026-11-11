# Social Video Agent

An AI marketing agent that turns ReStructure product features into YouTube Shorts, with a person approving every video before it goes out.

```
Feature → Claude script → safety checks → FFmpeg render (GitHub Actions) → human approval → YouTube
```

- **Agent** (`agent/`): Python, runs in GitHub Actions. Claude writes scripts (Gemini fallback), gTTS or ElevenLabs voices, FFmpeg renders 1080×1920 H.264/AAC.
- **Dashboard** (`web/`): Next.js on Vercel. Overview, Agent Studio, Opportunities, Script & Video Studio, Approval Queue, Calendar, Analytics, Integrations, Settings.
- **Supabase**: data, sign-in, private video storage. Approval rules are enforced in the database.

**Setup and deployment:** see [SETUP.md](SETUP.md). **What changed:** see [CHANGELOG.md](CHANGELOG.md).

### Safety by design
- Approval applies to one exact, immutable version; any edit cancels it.
- The database refuses to start a publish for anything else, even with the service-role key.
- Scripts are blocked if they add numbers, launch claims or "everyone is talking about it" claims that the source doesn't support.
- Retries never upload the same video twice.
