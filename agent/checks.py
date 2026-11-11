"""
Checks that run before a script can become a video.

Duplicate: the topic or script is too close to one already saved.
Safety: the script adds a number, a launch claim, or a crowd claim
that the source does not support. One Reddit post is not "a big debate".
"""

import re
from difflib import SequenceMatcher

MASS_CLAIMS = (
    "big debate",
    "huge debate",
    "everyone is",
    "everyone agrees",
    "studies show",
    "research shows",
    "most companies",
    "most people",
    "people everywhere",
    "going viral",
)

LAUNCH_CLAIMS = (
    "just launched",
    "we launched",
    "we built",
    "our new",
    "announcing",
    "major update",
    "brand-new",
    "brand new",
)


def is_reddit(feature):
    return feature.get("source") == "reddit" or (
        feature.get("description") or ""
    ).startswith("SOURCE: reddit")


def reddit_id(feature):
    meta = feature.get("source_meta") or {}
    if meta.get("reddit_id"):
        return meta["reddit_id"]
    for line in (feature.get("description") or "").splitlines():
        if line.startswith("reddit_id: "):
            return line.split(": ", 1)[1].strip()
    return ""


def numbers_in(text):
    return set(re.findall(r"\d[\d,]*", text or ""))


def normalize(text):
    return re.sub(r"[^a-z0-9 ]", "", (text or "").lower())


def similar(left, right):
    left, right = normalize(left), normalize(right)
    if len(left) < 12 or len(right) < 12:
        return 0
    return SequenceMatcher(None, left, right).ratio()


def safety_problems(feature, script, caption):
    problems = []
    source = f"{feature.get('title', '')}\n{feature.get('description', '')}"
    spoken = f"{script or ''}\n{caption or ''}".lower()
    source_lower = source.lower()

    if is_reddit(feature):
        for phrase in MASS_CLAIMS:
            if phrase in spoken and phrase not in source_lower:
                problems.append(
                    f'Safety: the script says "{phrase}", but the source is one Reddit post.'
                )

    for phrase in LAUNCH_CLAIMS:
        if phrase in spoken and phrase not in source_lower:
            problems.append(
                f'Safety: the script says "{phrase}", and the source does not.'
            )

    invented = sorted(numbers_in(spoken) - numbers_in(source))
    if invented:
        problems.append(
            "Safety: the script uses numbers that are not in the source: "
            + ", ".join(invented)
        )
    return problems


def duplicate_problems(feature, script, past):
    problems = []
    this_reddit = reddit_id(feature)
    this_title = feature.get("title") or ""
    for item in past:
        if item.get("feature_id") == feature.get("id"):
            continue
        if this_reddit and this_reddit == item.get("reddit_id"):
            problems.append(
                f"Duplicate: this Reddit post was already saved as \"{item.get('title')}\"."
            )
            continue
        title_score = similar(this_title, item.get("title"))
        script_score = similar((script or "")[:500], (item.get("script") or "")[:500])
        if title_score >= 0.72 or script_score >= 0.72:
            problems.append(
                f"Duplicate: too close to an existing topic, \"{item.get('title')}\"."
            )
    return problems


def review(feature, script, caption, past):
    return safety_problems(feature, script, caption) + duplicate_problems(
        feature, script, past
    )
