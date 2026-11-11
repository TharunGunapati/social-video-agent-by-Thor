"""
Run the duplicate check and the safety check on every draft.

A draft that fails becomes status 'blocked' and will not be turned into a video.
A draft that passes becomes status 'checked'.

Run from the project folder:
    python agent/check_draft.py
"""

from dotenv import load_dotenv

from checks import review
from common import connect

load_dotenv()


def past_topics(db):
    features = {
        row["id"]: row
        for row in db.table("features").select("id,title,description,status").execute().data
        or []
    }
    posts = (
        db.table("posts")
        .select("id,feature_id,script,status")
        .execute()
        .data
        or []
    )
    rows = []
    for post in posts:
        if post.get("status") in ("discarded", "blocked", "draft"):
            continue
        feature = features.get(post.get("feature_id"), {})
        reddit = ""
        for line in (feature.get("description") or "").splitlines():
            if line.startswith("reddit_id: "):
                reddit = line.split(": ", 1)[1].strip()
        rows.append(
            {
                "feature_id": post.get("feature_id"),
                "title": feature.get("title") or "",
                "script": post.get("script") or "",
                "reddit_id": reddit,
            }
        )
    return rows


def main():
    db = connect()

    drafts = (
        db.table("posts").select("*").eq("status", "draft").execute().data or []
    )
    if not drafts:
        print("No drafts to check.")
        return

    history = past_topics(db)
    blocked = 0
    for post in drafts:
        feature = (
            db.table("features")
            .select("*")
            .eq("id", post["feature_id"])
            .limit(1)
            .execute()
            .data
        )
        feature = feature[0] if feature else {"id": post.get("feature_id"), "title": ""}
        problems = review(feature, post.get("script"), post.get("caption"), history)
        print(f"\n{feature.get('title')}")
        if problems:
            blocked += 1
            for problem in problems:
                print(f"  - {problem}")
            db.table("posts").update({"status": "blocked"}).eq("id", post["id"]).execute()
            db.table("features").update({"status": "blocked"}).eq("id", feature["id"]).execute()
            print("  Status set to blocked. No video will be made.")
        else:
            db.table("posts").update({"status": "checked"}).eq("id", post["id"]).execute()
            print("  Passed. Status set to checked.")

    print(f"\n[OK] Checked {len(drafts)} draft(s). Blocked {blocked}.")


if __name__ == "__main__":
    main()
