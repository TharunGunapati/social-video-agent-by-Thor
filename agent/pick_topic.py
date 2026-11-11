"""
Choose today's topic.

1. If a company feature is waiting, use that. Reddit is not touched.
2. If a Reddit topic is already waiting, keep it.
3. Otherwise read hot posts from a few research and business groups,
   skip anything already saved, and store the top one as a waiting feature.

The description starts with "SOURCE: reddit" so the script writer
does not treat the post as a company feature.

Run from the project folder:
    python agent/pick_topic.py
"""

import html
import re
import sys
import time
import urllib.error
import urllib.request
import xml.etree.ElementTree as ET

from dotenv import load_dotenv

from checks import is_reddit, similar
from common import connect, event
from read_past import past_titles

load_dotenv()

# Groups where people discuss AI, research, and running a small business.
SUBREDDITS = ["AI_Agents", "artificial", "marketing", "smallbusiness"]
USER_AGENT = "social-video-agent/1.0 (topic research for a class demo)"


def waiting_features(db):
    result = (
        db.table("features")
        .select("*")
        .eq("status", "waiting")
        .order("created_at")
        .execute()
    )
    return result.data or []


def known_reddit_ids(db):
    result = db.table("features").select("description").execute()
    ids = set()
    for row in result.data or []:
        for line in (row.get("description") or "").splitlines():
            if line.startswith("reddit_id: "):
                ids.add(line.split(": ", 1)[1].strip())
    return ids


ATOM = {"a": "http://www.w3.org/2005/Atom"}
SKIP_TITLES = ("weekly thread", "megathread", "daily thread", "hiring thread")


def plain_text(raw_html):
    text = re.sub(r"<[^>]+>", " ", html.unescape(raw_html or ""))
    text = re.sub(r"\s+", " ", text).strip()
    submitted = text.lower().find(" submitted by ")
    if submitted > 0:
        text = text[:submitted].strip()
    return text[:500]


def fetch_hot(subreddit):
    """Read the public hot feed. Reddit blocks the JSON page, and the RSS feed stays open."""
    url = f"https://www.reddit.com/r/{subreddit}/hot.rss?limit=15"
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    try:
        with urllib.request.urlopen(request, timeout=20) as response:
            root = ET.fromstring(response.read())
    except urllib.error.HTTPError as error:
        print(f"  r/{subreddit}: Reddit returned {error.code}, skipping")
        return []
    except urllib.error.URLError as error:
        print(f"  r/{subreddit}: could not connect ({error.reason}), skipping")
        return []

    posts = []
    for rank, entry in enumerate(root.findall("a:entry", ATOM), start=1):
        title = html.unescape((entry.findtext("a:title", default="", namespaces=ATOM) or "")).strip()
        if len(title) < 20 or any(phrase in title.lower() for phrase in SKIP_TITLES):
            continue
        raw_id = entry.findtext("a:id", default="", namespaces=ATOM) or ""
        link = entry.find("a:link", ATOM)
        posts.append(
            {
                "id": raw_id.split("_")[-1],
                "title": title,
                "subreddit": subreddit,
                # The RSS feed has no vote or comment counts. Keep only the
                # real position in the hot list, and never call it engagement.
                "rank": rank,
                "text": plain_text(entry.findtext("a:content", default="", namespaces=ATOM)),
                "link": link.attrib.get("href", "") if link is not None else "",
            }
        )
    return posts


def already_covered(title, titles):
    words = {word for word in re.findall(r"[a-z0-9]+", title.lower()) if len(word) > 3}
    for old in titles:
        if similar(title, old) >= 0.72:
            return old
        old_words = {word for word in re.findall(r"[a-z0-9]+", old.lower()) if len(word) > 3}
        shared = words & old_words
        if len(shared) >= 4:
            return old
    return ""


def pick_post(db):
    seen = known_reddit_ids(db)
    covered = past_titles(db)
    found = []
    for subreddit in SUBREDDITS:
        print(f"Reading r/{subreddit}...")
        time.sleep(2)
        for post in fetch_hot(subreddit):
            if not post["id"] or post["id"] in seen:
                continue
            match = already_covered(post["title"], covered)
            if match:
                print(f"  Skipping a repeat: {post['title'][:70]}")
                continue
            found.append(post)
    if not found:
        return None
    found.sort(key=lambda post: post["rank"])
    return found[0]


def save_topic(db, post):
    summary = post["text"] or "No extra text. The title is the topic."
    description = "\n".join(
        [
            "SOURCE: reddit",
            f"reddit_id: {post['id']}",
            f"subreddit: r/{post['subreddit']}",
            "place: in today's hot list (read from RSS, no vote or comment counts)",
            f"link: {post['link']}",
            "",
            summary,
        ]
    )
    row = (
        db.table("features")
        .insert(
            {
                "title": post["title"],
                "description": description,
                "status": "waiting",
                "source": "reddit",
                "source_url": post["link"] or None,
                "source_meta": {
                    "reddit_id": post["id"],
                    "subreddit": f"r/{post['subreddit']}",
                    "hot_list_position": post["rank"],
                    "read_via": "public RSS feed (no vote or comment counts)",
                },
            }
        )
        .execute()
        .data
    )
    if row:
        event(db, "research.completed", f"Reddit topic saved from r/{post['subreddit']}",
              "success", feature_id=row[0]["id"], meta={"link": post["link"]})


def main():
    db = connect()

    waiting = waiting_features(db)
    company = [row for row in waiting if not is_reddit(row)]
    if company:
        print(f"Company feature is waiting, so Reddit is not used: {company[0]['title']}")
        return
    if waiting:
        print(f"A Reddit topic is already waiting: {waiting[0]['title']}")
        return

    print("No new company feature. Looking for a hot Reddit topic...")
    post = pick_post(db)
    if post is None:
        event(db, "research.failed", "Reddit did not return a usable topic", "warning")
        sys.exit("Reddit did not return a usable topic. Try again in a few minutes.")

    save_topic(db, post)
    print(f"\n[OK] Saved a waiting topic from r/{post['subreddit']}")
    print(post["title"])
    print(post["link"])
    print("\nNext: python agent/write_script.py")


if __name__ == "__main__":
    main()
