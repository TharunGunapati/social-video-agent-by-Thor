"""
One Sales video in the company's black-and-white motion style.

Logo fades in, pipeline cards slide in, then the 420 number.
Facts used, and only these, come from re-structure.ai:
- Agents run the pipeline from an inbound lead to a booked call.
- The first 420 leads came in with zero sales reps.

Run from the project folder:
    python agent/make_sales_motion.py
"""

import os
from pathlib import Path

import numpy as np
from dotenv import load_dotenv
from gtts import gTTS
from moviepy import (
    AudioFileClip,
    CompositeVideoClip,
    ImageClip,
    concatenate_videoclips,
    vfx,
)
from PIL import Image, ImageDraw, ImageFont
from supabase import create_client

load_dotenv()

PROJECT = Path(__file__).resolve().parent.parent
LOGO_PATH = PROJECT / "assets" / "logo_white.png"
OUTPUT = PROJECT / "output" / "sales.mp4"
WORK = PROJECT / "output" / "sales_build"

W, H = 1920, 1080
WHITE = (255, 255, 255, 255)
MUTED = (170, 170, 170, 255)
FONT_BOLD = "C:/Windows/Fonts/segoeuib.ttf"
FONT_REG = "C:/Windows/Fonts/segoeui.ttf"

LINES = [
    "A new lead comes in.",
    "An agent takes it from that first message.",
    "The pipeline runs all the way to a booked call.",
    "The first 420 leads came in with zero sales reps.",
    "ReStructure AI. Book a call.",
]

CARDS = [
    ("01", "New lead"),
    ("02", "Agent reply"),
    ("03", "Booked call"),
]


def font(path, size):
    return ImageFont.truetype(path, size)


def canvas():
    return Image.new("RGBA", (W, H), (0, 0, 0, 255))


def logo_image(height):
    logo = Image.open(LOGO_PATH).convert("RGBA")
    scale = height / logo.height
    return logo.resize((int(logo.width * scale), height), Image.Resampling.LANCZOS)


def paste(base, overlay, xy):
    base.alpha_composite(overlay, xy)
    return base


def caption_image(text):
    image = Image.new("RGBA", (W, 160), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.text((W // 2, 70), text, font=font(FONT_BOLD, 48), fill=WHITE, anchor="mm")
    return image


def card_image(number, title):
    width, height = 420, 210
    image = Image.new("RGBA", (width, height), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.rounded_rectangle((2, 2, width - 3, height - 3), radius=28, outline=WHITE, width=2)
    draw.text((40, 58), number, font=font(FONT_REG, 22), fill=MUTED)
    draw.text((40, 108), title, font=font(FONT_BOLD, 42), fill=WHITE)
    return image


def arrow_image():
    image = Image.new("RGBA", (70, 24), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.line((0, 12, 52, 12), fill=WHITE, width=2)
    draw.polygon([(50, 4), (68, 12), (50, 20)], fill=WHITE)
    return image


def ring_image(diameter, width=3):
    image = Image.new("RGBA", (diameter, diameter), (0, 0, 0, 0))
    draw = ImageDraw.Draw(image)
    draw.ellipse((8, 8, diameter - 9, diameter - 9), outline=(255, 255, 255, 180), width=width)
    draw.ellipse((28, 28, diameter - 29, diameter - 29), outline=(255, 255, 255, 70), width=1)
    return image


def to_clip(image, duration):
    return ImageClip(np.array(image)).with_duration(duration)


def ease(t, seconds):
    p = min(max(t / seconds, 0), 1)
    return 1 - (1 - p) ** 3


def slide(clip, final_xy, start_xy, seconds=0.7):
    fx, fy = final_xy
    sx, sy = start_xy

    def position(t):
        e = ease(t, seconds)
        return (int(sx + (fx - sx) * e), int(sy + (fy - sy) * e))

    return clip.with_position(position).with_effects([vfx.FadeIn(0.35)])


def scene_background(duration):
    return to_clip(canvas(), duration)


def corner_logo():
    return logo_image(34)


def add_chrome(base_clips, duration, spoken):
    """Black background, small logo, and the spoken line at the bottom."""
    frame = canvas()
    paste(frame, corner_logo(), (72, 58))
    paste(frame, caption_image(spoken), (0, 860))
    chrome = to_clip(frame, duration)
    return [chrome, *base_clips]


def logo_scene(duration):
    mark = logo_image(150)
    x = (W - mark.width) // 2
    y = (H - mark.height) // 2 - 20
    clip = to_clip(mark, duration)
    clip = slide(clip, (x, y), (x, y + 40), 0.9)
    return CompositeVideoClip([scene_background(duration), clip], size=(W, H))


def pipeline_scene(duration, spoken, visible_cards):
    cards = [card_image(*CARDS[i]) for i in range(visible_cards)]
    gap = 56
    total = sum(c.width for c in cards) + gap * (len(cards) - 1)
    x = (W - total) // 2
    y = 390
    layers = []
    cursor = x
    for index, card in enumerate(cards):
        clip = to_clip(card, duration)
        clip = slide(clip, (cursor, y), (cursor, y + 70), 0.55 + index * 0.08)
        layers.append(clip)
        cursor += card.width
        if index < len(cards) - 1:
            arrow = to_clip(arrow_image(), duration).with_position(
                (cursor - 8, y + 93)
            ).with_effects([vfx.FadeIn(0.5)])
            layers.append(arrow)
            cursor += gap
    layers = add_chrome(layers, duration, spoken)
    return CompositeVideoClip([scene_background(duration), *layers], size=(W, H))


def number_scene(duration, spoken):
    number = Image.new("RGBA", (W, 240), (0, 0, 0, 0))
    draw = ImageDraw.Draw(number)
    draw.text((W // 2, 120), "420", font=font(FONT_BOLD, 180), fill=WHITE, anchor="mm")
    ring = to_clip(ring_image(460), duration).with_position((730, 250)).with_effects(
        [vfx.FadeIn(0.6)]
    )
    num = to_clip(number, duration)
    # Ring center is y=480. The digits sit in the middle of a 240px image.
    num = slide(num, (0, 360), (0, 400), 0.7)
    layers = add_chrome([ring, num], duration, spoken)
    return CompositeVideoClip([scene_background(duration), *layers], size=(W, H))


def end_scene(duration, spoken):
    mark = logo_image(120)
    block = Image.new("RGBA", (W, 360), (0, 0, 0, 0))
    paste(block, mark, ((W - mark.width) // 2, 0))
    draw = ImageDraw.Draw(block)
    draw.text((W // 2, 210), "Book a call", font=font(FONT_BOLD, 54), fill=WHITE, anchor="mm")
    draw.text((W // 2, 280), "re-structure.ai", font=font(FONT_REG, 32), fill=MUTED, anchor="mm")
    clip = to_clip(block, duration)
    clip = slide(clip, (0, 340), (0, 380), 0.8)
    return CompositeVideoClip([scene_background(duration), clip], size=(W, H))


def speak(text, index):
    path = WORK / f"line_{index}.mp3"
    gTTS(text=text, lang="en").save(str(path))
    return AudioFileClip(str(path))


def with_voice(scene, audio):
    scene = scene.with_duration(audio.duration + 0.45)
    return scene.with_audio(audio.with_start(0.2))


def save_post(script, caption):
    db = create_client(os.environ["SUPABASE_URL"], os.environ["SUPABASE_KEY"])
    existing = (
        db.table("posts")
        .select("id")
        .eq("video_url", str(OUTPUT))
        .limit(1)
        .execute()
        .data
    )
    if existing:
        db.table("posts").update(
            {"script": script, "caption": caption, "status": "video_ready"}
        ).eq("id", existing[0]["id"]).execute()
        return
    feature = (
        db.table("features")
        .insert(
            {
                "title": "Sales pipeline",
                "description": (
                    "From an inbound lead to a booked call, agents run the pipeline. "
                    "The first 420 leads came in with zero sales reps."
                ),
                "status": "video_ready",
            }
        )
        .execute()
        .data[0]
    )
    db.table("posts").insert(
        {
            "feature_id": feature["id"],
            "script": script,
            "caption": caption,
            "video_url": str(OUTPUT),
            "platform": "none",
            "status": "video_ready",
        }
    ).execute()


def main():
    if not LOGO_PATH.exists():
        raise SystemExit(f"Missing logo: {LOGO_PATH}")
    WORK.mkdir(parents=True, exist_ok=True)

    print("Making the voice...")
    voices = [speak(line, i) for i, line in enumerate(LINES, start=1)]

    print("Building the scenes...")
    intro = logo_scene(2.4)
    scenes = [
        with_voice(pipeline_scene(4, LINES[0], 1), voices[0]),
        with_voice(pipeline_scene(4, LINES[1], 2), voices[1]),
        with_voice(pipeline_scene(4, LINES[2], 3), voices[2]),
        with_voice(number_scene(4, LINES[3]), voices[3]),
        with_voice(end_scene(4, LINES[4]), voices[4]),
    ]
    video = concatenate_videoclips([intro, *scenes], method="compose")

    print("Rendering the video...")
    video.write_videofile(
        str(OUTPUT),
        fps=24,
        codec="libx264",
        audio_codec="aac",
        preset="medium",
        ffmpeg_params=["-crf", "18", "-pix_fmt", "yuv420p"],
    )
    for voice in voices:
        voice.close()
    video.close()

    script = "\n".join(LINES)
    caption = (
        "From the first lead to a booked call, agents run the pipeline. "
        "The first 420 leads came in with zero sales reps. "
        "#ReStructureAI #ReeseAI"
    )
    save_post(script, caption)
    print(f"[OK] {OUTPUT}")


if __name__ == "__main__":
    main()
