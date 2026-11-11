"""
Agent tests with a fake Supabase client. No network or real credentials needed.
Run from the project folder:  python -m pytest tests -q
"""

import json
import subprocess
import sys
import types
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "agent"))


class Result:
    def __init__(self, data):
        self.data = data


class Query:
    def __init__(self, db, table):
        self.db, self.table, self.op, self.payload, self.filters, self.one = db, table, "select", None, {}, False

    def select(self, *_):
        return self

    def insert(self, payload):
        self.op, self.payload = "insert", payload
        return self

    def upsert(self, payload, **_):
        self.op, self.payload = "upsert", payload
        return self

    def update(self, payload):
        self.op, self.payload = "update", payload
        return self

    def eq(self, key, value):
        self.filters[key] = value
        return self

    def order(self, *_, **__):
        return self

    def limit(self, *_):
        return self

    def single(self):
        self.one = True
        return self

    def execute(self):
        rows = self.db.tables.setdefault(self.table, [])
        if self.op in ("insert", "upsert"):
            row = {"id": f"{self.table}-{len(rows) + 1}", "workspace_id": "ws", **self.payload}
            rows.append(row)
            return Result([row])
        match = [r for r in rows if all(r.get(k) == v for k, v in self.filters.items())]
        if self.op == "update":
            for r in match:
                r.update(self.payload)
        if self.one:
            return Result(match[0] if match else None)
        return Result(match)


class Storage:
    def __init__(self):
        self.files = {}

    def from_(self, bucket):
        storage = self

        class Bucket:
            def upload(self, path, data, options=None):
                storage.files[f"{bucket}/{path}"] = data

            def download(self, path):
                return storage.files[f"{bucket}/{path}"]

        return Bucket()


class FakeDB:
    def __init__(self, tables=None):
        self.tables = tables or {}
        self.storage = Storage()
        self.rpc_calls = []
        self.rpc_results = {}

    def table(self, name):
        return Query(self, name)

    def rpc(self, name, params=None):
        self.rpc_calls.append((name, params))
        result = self.rpc_results.get(name)
        value = result.pop(0) if isinstance(result, list) else result
        return types.SimpleNamespace(execute=lambda: Result(value))


# --- write_script -----------------------------------------------------------

def test_write_script_queues_render_when_checks_pass(monkeypatch):
    import write_script as ws

    db = FakeDB({"features": [{"id": "f1", "title": "One-Click PDF Report",
                               "description": "Exports all marketing stats to PDF.", "status": "waiting"}],
                 "posts": []})
    monkeypatch.setattr(ws, "connect", lambda: db)
    monkeypatch.setattr(ws, "ask", lambda prompt: (
        "SCRIPT:\nExport your stats.\nOne click.\nDone.\nCAPTION:\nPDFs, fast. #a #b #c", "claude-test"))
    ws.main()
    post = db.tables["posts"][0]
    assert post["status"] == "render_queued"
    assert db.tables["content_versions"][0]["model"] == "claude-test"
    assert db.tables["render_jobs"][0]["idempotency_key"].startswith("render:content_versions-1")
    assert db.tables["features"][0]["status"] == "scripted"
    assert any(e["kind"] == "script.generated" for e in db.tables["agent_events"])


def test_write_script_blocks_invented_numbers(monkeypatch):
    import write_script as ws

    db = FakeDB({"features": [{"id": "f1", "title": "PDF export", "description": "Exports stats to PDF.",
                               "status": "waiting"}], "posts": []})
    monkeypatch.setattr(ws, "connect", lambda: db)
    monkeypatch.setattr(ws, "ask", lambda prompt: (
        "SCRIPT:\n90% of teams love it.\nCAPTION:\nWow #a", "claude-test"))
    ws.main()
    assert db.tables["posts"][0]["status"] == "blocked"
    assert "render_jobs" not in db.tables
    assert any(e["kind"] == "script.blocked" for e in db.tables["agent_events"])


def test_reddit_prompt_forbids_product_claims():
    import write_script as ws

    prompt = ws.build_prompt({"title": "t", "description": "x", "source": "reddit"})
    assert "NOT a ReStructure feature" in prompt


def test_bad_ai_reply_is_rejected():
    import write_script as ws

    with pytest.raises(ValueError):
        ws.parse_reply("Here is a script without the markers")


# --- ai_writer --------------------------------------------------------------

def test_ai_writer_falls_back_to_gemini(monkeypatch):
    import ai_writer

    monkeypatch.setenv("ANTHROPIC_API_KEY", "x")
    monkeypatch.setenv("GEMINI_API_KEY", "y")
    monkeypatch.setattr(ai_writer, "ask_claude", lambda p: (_ for _ in ()).throw(RuntimeError("overloaded")))
    monkeypatch.setattr(ai_writer, "ask_gemini", lambda p: ("SCRIPT:\nhi\nCAPTION:\nyo", "gemini"))
    assert ai_writer.ask("p") == ("SCRIPT:\nhi\nCAPTION:\nyo", "gemini")


def test_ai_writer_without_keys_fails_clearly(monkeypatch):
    import ai_writer

    monkeypatch.delenv("ANTHROPIC_API_KEY", raising=False)
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    with pytest.raises(RuntimeError, match="No AI provider"):
        ai_writer.ask("p")


# --- make_video -------------------------------------------------------------

def silent_voice(text, path):
    seconds = max(1.0, len(text.split()) * 0.35)
    subprocess.run(["ffmpeg", "-loglevel", "error", "-y", "-f", "lavfi", "-i",
                    "anullsrc=r=24000:cl=mono", "-t", str(seconds), "-q:a", "9", str(path)], check=True)


def test_render_job_produces_platform_ready_mp4(monkeypatch):
    import make_video as mv

    monkeypatch.setitem(mv.VOICES, "gtts", silent_voice)
    db = FakeDB({"content_versions": [{"id": "v1", "script": "Line one here.\nLine two here."}]})
    job = {"id": "j1", "post_id": "p1", "workspace_id": "ws", "source_version_id": "v1",
           "voice": "gtts", "attempts": 1}
    db.rpc_results = {"claim_render_job": [[job], []], "finish_render_job": ["v2"]}
    monkeypatch.setattr(mv, "connect", lambda: db)
    mv.main()

    data = db.storage.files["videos/ws/p1/j1.mp4"]
    out = Path("/tmp/test_render.mp4")
    out.write_bytes(data)
    probe = json.loads(subprocess.run(
        ["ffprobe", "-v", "error", "-show_streams", "-of", "json", str(out)],
        capture_output=True, text=True, check=True).stdout)
    video = next(s for s in probe["streams"] if s["codec_type"] == "video")
    audio = next(s for s in probe["streams"] if s["codec_type"] == "audio")
    assert (video["width"], video["height"]) == (1080, 1920)
    assert video["codec_name"] == "h264" and video["pix_fmt"] == "yuv420p"
    assert audio["codec_name"] == "aac"
    finish = [c for c in db.rpc_calls if c[0] == "finish_render_job"][0][1]
    assert finish["p_video_path"] == "ws/p1/j1.mp4" and finish["p_duration"] > 1


def test_render_failure_is_reported_not_swallowed(monkeypatch):
    import make_video as mv

    def broken(text, path):
        raise RuntimeError("voice service down")

    monkeypatch.setitem(mv.VOICES, "gtts", broken)
    db = FakeDB({"content_versions": [{"id": "v1", "script": "Hello"}]})
    job = {"id": "j1", "post_id": "p1", "workspace_id": "ws", "source_version_id": "v1",
           "voice": "gtts", "attempts": 1}
    db.rpc_results = {"claim_render_job": [[job], []], "fail_render_job": ["queued"]}
    monkeypatch.setattr(mv, "connect", lambda: db)
    mv.main()
    fail = [c for c in db.rpc_calls if c[0] == "fail_render_job"][0][1]
    assert "voice service down" in fail["p_error"]


# --- upload_youtube ---------------------------------------------------------

def make_publish_db(attempts=1):
    db = FakeDB({"content_versions": [{"id": "v-123", "title": "T", "caption": "C",
                                        "video_path": "ws/p1/j1.mp4"}]})
    db.storage.files["videos/ws/p1/j1.mp4"] = b"mp4"
    job = {"id": "pj1", "post_id": "p1", "version_id": "v-123", "attempts": attempts}
    db.rpc_results = {"claim_publishing_job": [[job], []], "finish_publishing_job": [None],
                      "fail_publishing_job": ["queued"]}
    return db


@pytest.fixture
def yt_env(monkeypatch):
    for name in ("YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN"):
        monkeypatch.setenv(name, "x")
    monkeypatch.delenv("YOUTUBE_PROJECT_AUDITED", raising=False)


def test_publish_uploads_private_until_audited(monkeypatch, yt_env):
    import upload_youtube as up

    db = make_publish_db()
    seen = {}
    monkeypatch.setattr(up, "connect", lambda: db)
    monkeypatch.setattr(up, "youtube_client", lambda: object())
    monkeypatch.setattr(up, "upload", lambda yt, path, title, desc, tag, privacy:
                        seen.update(privacy=privacy, tag=tag) or ("abc", privacy))
    up.main()
    assert seen["privacy"] == "private"
    assert seen["tag"] == "sva-v123"
    finish = [c for c in db.rpc_calls if c[0] == "finish_publishing_job"][0][1]
    assert finish["p_external_id"] == "abc" and finish["p_privacy"] == "private"


def test_publish_retry_does_not_upload_twice(monkeypatch, yt_env):
    import upload_youtube as up

    db = make_publish_db(attempts=2)
    monkeypatch.setattr(up, "connect", lambda: db)
    monkeypatch.setattr(up, "youtube_client", lambda: object())
    monkeypatch.setattr(up, "find_existing_upload", lambda yt, tag: "already")
    monkeypatch.setattr(up, "upload", lambda *a: pytest.fail("must not upload again"))
    up.main()
    finish = [c for c in db.rpc_calls if c[0] == "finish_publishing_job"][0][1]
    assert finish["p_external_id"] == "already"


def test_publish_error_classification(monkeypatch, yt_env):
    import upload_youtube as up
    from googleapiclient.errors import HttpError

    def http(status):
        return HttpError(types.SimpleNamespace(status=status, reason="x"), b"{}")

    assert up.is_retryable(http(503)) and up.is_retryable(http(429))
    assert not up.is_retryable(http(403)) and not up.is_retryable(ValueError("bad"))


def test_publish_without_youtube_secrets_does_nothing(monkeypatch, capsys):
    import upload_youtube as up

    for name in up.TOKEN_NAMES:
        monkeypatch.delenv(name, raising=False)
    monkeypatch.setattr(up, "connect", lambda: pytest.fail("should not connect"))
    up.main()
    assert "not connected" in capsys.readouterr().out
