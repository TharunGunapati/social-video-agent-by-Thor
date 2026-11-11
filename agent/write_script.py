"""
Step 2: write a script and caption for one waiting topic.

1. Reads one feature with status 'waiting' (company features before Reddit).
2. Asks Claude (or Gemini as fallback) for a script and caption.
3. Runs the safety and duplicate checks.
4. Saves a post plus version 1 of its content.
5. If the checks pass, queues a render job. Nothing is published from here.

Run from the project folder:
    python agent/write_script.py
"""

from ai_writer import ask
from check_draft import past_topics
from checks import is_reddit, review
from common import connect, event


def get_waiting_feature(db):
    rows = (
        db.table("features")
        .select("*")
        .eq("status", "waiting")
        .order("created_at")
        .execute()
        .data
        or []
    )
    company = [row for row in rows if not is_reddit(row)]
    if company:
        return company[0]
    return rows[0] if rows else None


def build_prompt(feature):
    if is_reddit(feature):
        rules = """Rules:
- This is a hot discussion people are having. It is NOT a ReStructure feature.
- Do not say ReStructure built it, launched it, or offers it.
- Explain the discussion in plain language for a small business owner.
- You may mention only this true fact, and only if it fits: ReStructure runs agent teams for research, sales, finance, and content, and a person gives the final yes.
- Do not invent numbers, product names, or quotes.
- It is one Reddit post. Do not call it a big debate, a study, or something everyone is doing."""
    else:
        rules = """Rules:
- Use ONLY the facts given above. Do not invent numbers, features, or claims.
- Do not say "new", "just launched", "major update", or "announcing" unless the description says so.
- Keep it simple and honest."""

    audience = feature.get("audience") or "a small business owner"
    tone = feature.get("tone") or "friendly, plain language"
    return f"""Write a short vertical video (YouTube Short) for ReStructure AI.

Topic: {feature['title']}
Details: {feature.get('description') or 'No description given.'}
Audience: {audience}
Tone: {tone}

{rules}

Reply in exactly this format, nothing else:
SCRIPT:
(a 30 to 45 second spoken script, 5 to 7 short punchy lines, one line per on-screen card)
CAPTION:
(one catchy sentence, then 3 relevant hashtags)
"""


def parse_reply(text):
    if "CAPTION:" not in text or "SCRIPT:" not in text:
        raise ValueError(f"The AI reply was not in the expected format:\n{text[:500]}")
    script_part, caption_part = text.split("CAPTION:", 1)
    script = script_part.split("SCRIPT:", 1)[-1].strip()
    caption = caption_part.strip()
    if not script:
        raise ValueError("The AI reply had an empty script.")
    return script, caption


def save(db, feature, script, caption, model, problems):
    status = "blocked" if problems else "checked"
    post = (
        db.table("posts")
        .insert(
            {
                "feature_id": feature["id"],
                "title": feature["title"],
                "script": script,
                "caption": caption,
                "status": status,
                "checks": problems,
            }
        )
        .execute()
        .data[0]
    )
    version = (
        db.table("content_versions")
        .insert(
            {
                "post_id": post["id"],
                "title": feature["title"],
                "script": script,
                "caption": caption,
                "model": model,
            }
        )
        .execute()
        .data[0]
    )
    db.table("features").update({"status": "blocked" if problems else "scripted"}).eq(
        "id", feature["id"]
    ).execute()
    return post, version


def queue_render(db, post, version):
    key = f"render:{version['id']}:text_cards:gtts"
    db.table("render_jobs").upsert(
        {
            "workspace_id": post["workspace_id"],
            "post_id": post["id"],
            "source_version_id": version["id"],
            "idempotency_key": key,
        },
        on_conflict="idempotency_key",
        ignore_duplicates=True,
    ).execute()
    db.table("posts").update({"status": "render_queued"}).eq("id", post["id"]).execute()


def main():
    db = connect()
    feature = get_waiting_feature(db)
    if feature is None:
        print("No topic is waiting. Run: python agent/pick_topic.py")
        return

    kind = "Reddit topic" if is_reddit(feature) else "company feature"
    print(f"Writing script for {kind}: '{feature['title']}'...")
    try:
        text, model = ask(build_prompt(feature))
        script, caption = parse_reply(text)
    except Exception as error:
        event(db, "script.failed", f"Script writing failed: {error}", "error", feature_id=feature["id"])
        raise

    problems = review(feature, script, caption, past_topics(db))
    print("\n--- SCRIPT ---\n" + script + "\n\n--- CAPTION ---\n" + caption)
    post, version = save(db, feature, script, caption, model, problems)

    if problems:
        event(db, "script.blocked", "Script blocked by safety checks: " + problems[0], "warning",
              post_id=post["id"], meta={"problems": problems})
        print("\nBlocked. No video will be made.")
        for problem in problems:
            print(f"  - {problem}")
        return

    event(db, "script.generated", f"Script generated with {model}", "success",
          post_id=post["id"], meta={"version_id": version["id"]})
    queue_render(db, post, version)
    print("\n[OK] Checks passed. A render job is queued.")


if __name__ == "__main__":
    main()
