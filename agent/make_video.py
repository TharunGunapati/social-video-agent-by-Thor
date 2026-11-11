"""
Step 3: render queued videos (runs in GitHub Actions, never on Vercel).

For each queued render job:
1. Claim it (only one runner can take a job).
2. Split the script into lines; make a voice clip and a text card per line.
3. Encode a 1080x1920 H.264/AAC MP4.
4. Upload it to the private Supabase Storage bucket 'videos'.
5. Record it as a new content version, which waits for human approval.

Failures are retried with backoff, then marked failed with the error.

Run from the project folder:
    python agent/make_video.py
"""

import json
import os
import shutil
import tempfile
import textwrap
import urllib.request
from pathlib import Path

import numpy as np
from dotenv import load_dotenv
from PIL import Image, ImageDraw, ImageFont

from common import VIDEO_BUCKET, connect, event, rpc

load_dotenv()

MAX_JOBS_PER_RUN = int(os.getenv("MAX_RENDER_JOBS") or "3")

# Vertical format used by YouTube Shorts, Instagram Reels, and Facebook Reels
WIDTH, HEIGHT = 1080, 1920
FPS = 30
BACKGROUND = (27, 31, 59)
TEXT_COLOR = (255, 255, 255)
ACCENT_COLOR = (255, 196, 64)
# The bundled font comes first so videos look the same everywhere.
FONT_PATHS = [
    str(Path(__file__).resolve().parent.parent / "assets" / "fonts" / "DejaVuSans-Bold.ttf"),
    "C:/Windows/Fonts/arialbd.ttf",
    "C:/Windows/Fonts/arial.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
]


def load_font(size):
    for path in FONT_PATHS:
        if os.path.exists(path):
            return ImageFont.truetype(path, size)
    print(f"  Warning: no font file found, using the basic built-in font (size {size}).")
    return ImageFont.load_default(size=size)


def make_frame(text):
    """Return a picture (numpy array) with the text centered on the background."""
    image = Image.new("RGB", (WIDTH, HEIGHT), BACKGROUND)
    draw = ImageDraw.Draw(image)

    brand_font = load_font(48)
    text_font = load_font(84)

    draw.text((WIDTH // 2, 160), "REESE  |  ReStructure", font=brand_font,
              fill=ACCENT_COLOR, anchor="mm")

    wrapped = textwrap.fill(text, width=18)
    draw.multiline_text((WIDTH // 2, HEIGHT // 2), wrapped, font=text_font,
                        fill=TEXT_COLOR, anchor="mm", align="center",
                        spacing=24)
    return np.array(image)


# --- Voices -----------------------------------------------------------------

def voice_gtts(text, path):
    from gtts import gTTS

    gTTS(text=text, lang="en").save(str(path))


def voice_elevenlabs(text, path):
    key = os.getenv("ELEVENLABS_API_KEY")
    voice_id = os.getenv("ELEVENLABS_VOICE_ID")
    if not key or not voice_id:
        raise RuntimeError("ElevenLabs is not configured (ELEVENLABS_API_KEY, ELEVENLABS_VOICE_ID).")
    request = urllib.request.Request(
        f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}",
        data=json.dumps({"text": text}).encode(),
        headers={"xi-api-key": key, "Content-Type": "application/json", "Accept": "audio/mpeg"},
        method="POST",
    )
    with urllib.request.urlopen(request, timeout=60) as response:
        Path(path).write_bytes(response.read())


VOICES = {"gtts": voice_gtts, "elevenlabs": voice_elevenlabs}


# --- Rendering --------------------------------------------------------------

def build_video(script, out_path, work_dir, voice="gtts"):
    from moviepy import AudioFileClip, ImageClip, concatenate_audioclips, concatenate_videoclips

    lines = [line.strip() for line in script.splitlines() if line.strip()]
    if not lines:
        raise ValueError("This post has no script text.")
    speak = VOICES.get(voice)
    if speak is None:
        raise ValueError(f"Unknown voice: {voice}")

    pictures, voices = [], []
    try:
        for index, line in enumerate(lines, start=1):
            print(f"  line {index}/{len(lines)}: {line[:50]}")
            audio_path = Path(work_dir) / f"line_{index}.mp3"
            speak(line, audio_path)
            audio = AudioFileClip(str(audio_path))
            voices.append(audio)
            pictures.append(ImageClip(make_frame(line)).with_duration(audio.duration))

        voice_track = concatenate_audioclips(voices)
        video = concatenate_videoclips(pictures, method="compose").with_audio(voice_track)
        video.write_videofile(
            str(out_path),
            fps=FPS,
            codec="libx264",
            audio_codec="aac",
            preset="veryfast",
            ffmpeg_params=["-pix_fmt", "yuv420p", "-movflags", "+faststart", "-crf", "20"],
            logger=None,
        )
        return float(video.duration)
    finally:
        for clip in voices + pictures:
            clip.close()


def process(db, job):
    version = (
        db.table("content_versions").select("*").eq("id", job["source_version_id"]).single().execute().data
    )
    post_id = job["post_id"]
    event(db, "render.started", "Rendering started", post_id=post_id, meta={"job_id": job["id"]})
    work_dir = Path(tempfile.mkdtemp(prefix="render-"))
    try:
        out_path = work_dir / "video.mp4"
        duration = build_video(version["script"], out_path, work_dir, job["voice"])
        object_path = f"{job['workspace_id']}/{post_id}/{job['id']}.mp4"
        with open(out_path, "rb") as handle:
            db.storage.from_(VIDEO_BUCKET).upload(
                object_path, handle.read(), {"content-type": "video/mp4", "upsert": "true"}
            )
        new_version = rpc(db, "finish_render_job", {
            "p_job": job["id"], "p_video_path": object_path, "p_duration": round(duration, 2),
        })
        if new_version:
            print(f"[OK] Video ready for review ({duration:.1f}s): {object_path}")
        else:
            print("The script changed while rendering; this render was discarded.")
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


def main():
    db = connect()
    done = 0
    while done < MAX_JOBS_PER_RUN:
        claimed = rpc(db, "claim_render_job")
        if not claimed:
            break
        job = claimed[0]
        done += 1
        print(f"Render job {job['id']} (attempt {job['attempts']})")
        try:
            process(db, job)
        except Exception as error:
            outcome = rpc(db, "fail_render_job", {"p_job": job["id"], "p_error": str(error)})
            print(f"Render failed ({outcome}): {error}")
    if done == 0:
        print("No render jobs are queued.")


if __name__ == "__main__":
    main()
