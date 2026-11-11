"""
Step 4: publish APPROVED videos to YouTube (runs in GitHub Actions).

Only publishing jobs created by a human approval in the dashboard are picked up.
The database refuses to start a job unless the exact current version was approved,
so an edited script or video can never be published on an old approval.

Privacy:
  Google forces uploads from an API project that has not passed the YouTube API
  Services audit to PRIVATE. Set YOUTUBE_PROJECT_AUDITED=true only after the audit
  is approved; then YOUTUBE_PRIVACY (public | unlisted | private) is used.

Duplicate protection:
  Every upload carries a tag with the version id. Before a retry, recent uploads are
  checked for that tag so a video that did upload is not uploaded again.

Secrets (GitHub only): YOUTUBE_CLIENT_ID, YOUTUBE_CLIENT_SECRET, YOUTUBE_REFRESH_TOKEN
"""

import os
import shutil
import tempfile
from pathlib import Path

from dotenv import load_dotenv

from common import VIDEO_BUCKET, connect, rpc

load_dotenv()

TOKEN_NAMES = ("YOUTUBE_CLIENT_ID", "YOUTUBE_CLIENT_SECRET", "YOUTUBE_REFRESH_TOKEN")


def privacy_setting():
    if os.getenv("YOUTUBE_PROJECT_AUDITED", "").lower() == "true":
        wanted = (os.getenv("YOUTUBE_PRIVACY") or "public").lower()
        return wanted if wanted in ("public", "unlisted", "private") else "private"
    return "private"


def version_tag(version_id):
    return f"sva-{version_id.replace('-', '')[:16]}"


def youtube_client():
    from google.oauth2.credentials import Credentials
    from googleapiclient.discovery import build

    credentials = Credentials(
        token=None,
        refresh_token=os.environ["YOUTUBE_REFRESH_TOKEN"],
        token_uri="https://oauth2.googleapis.com/token",
        client_id=os.environ["YOUTUBE_CLIENT_ID"],
        client_secret=os.environ["YOUTUBE_CLIENT_SECRET"],
    )
    return build("youtube", "v3", credentials=credentials, cache_discovery=False)


def find_existing_upload(youtube, tag):
    """Return the video id of a recent upload carrying this tag, if any."""
    channel = youtube.channels().list(part="contentDetails", mine=True).execute()
    items = channel.get("items") or []
    if not items:
        return None
    playlist = items[0]["contentDetails"]["relatedPlaylists"]["uploads"]
    recent = youtube.playlistItems().list(part="contentDetails", playlistId=playlist, maxResults=25).execute()
    ids = [item["contentDetails"]["videoId"] for item in recent.get("items") or []]
    if not ids:
        return None
    videos = youtube.videos().list(part="snippet", id=",".join(ids)).execute()
    for video in videos.get("items") or []:
        if tag in (video.get("snippet") or {}).get("tags", []):
            return video["id"]
    return None


def upload(youtube, path, title, description, tag, privacy):
    from googleapiclient.http import MediaFileUpload

    request = youtube.videos().insert(
        part="snippet,status",
        body={
            "snippet": {
                "title": title[:100],
                "description": description[:4900],
                "categoryId": "22",
                "tags": [tag],
            },
            "status": {"privacyStatus": privacy, "selfDeclaredMadeForKids": False},
        },
        media_body=MediaFileUpload(str(path), mimetype="video/mp4", resumable=True, chunksize=8 * 1024 * 1024),
    )
    response = None
    while response is None:
        _, response = request.next_chunk()
    return response["id"], (response.get("status") or {}).get("privacyStatus", privacy)


def is_retryable(error):
    from googleapiclient.errors import HttpError

    if isinstance(error, HttpError):
        status = int(error.resp.status)
        return status >= 500 or status == 429
    return isinstance(error, (TimeoutError, ConnectionError, OSError))


def publish(db, youtube, job):
    version = db.table("content_versions").select("*").eq("id", job["version_id"]).single().execute().data
    tag = version_tag(version["id"])

    if job["attempts"] > 1:
        existing = find_existing_upload(youtube, tag)
        if existing:
            print("This version was already uploaded on an earlier try; recording it.")
            url = f"https://www.youtube.com/watch?v={existing}"
            rpc(db, "finish_publishing_job", {"p_job": job["id"], "p_external_id": existing,
                                              "p_url": url, "p_privacy": "unknown"})
            return

    work_dir = Path(tempfile.mkdtemp(prefix="publish-"))
    try:
        path = work_dir / "video.mp4"
        path.write_bytes(db.storage.from_(VIDEO_BUCKET).download(version["video_path"]))
        title = version.get("title") or "ReStructure AI"
        description = (version.get("caption") or title).strip()
        privacy = privacy_setting()
        video_id, actual_privacy = upload(youtube, path, title, description, tag, privacy)
        url = f"https://www.youtube.com/watch?v={video_id}"
        rpc(db, "finish_publishing_job", {"p_job": job["id"], "p_external_id": video_id,
                                          "p_url": url, "p_privacy": actual_privacy})
        print(f"[OK] Uploaded ({actual_privacy}): {url}")
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


def main():
    missing = [name for name in TOKEN_NAMES if not os.getenv(name)]
    if missing:
        print("YouTube is not connected, so nothing was published. Missing: " + ", ".join(missing))
        return

    db = connect()
    youtube = None
    handled = 0
    while handled < 5:
        claimed = rpc(db, "claim_publishing_job")
        if not claimed:
            break
        job = claimed[0]
        handled += 1
        print(f"Publishing job {job['id']} (attempt {job['attempts']})")
        try:
            youtube = youtube or youtube_client()
            publish(db, youtube, job)
        except Exception as error:
            outcome = rpc(db, "fail_publishing_job", {
                "p_job": job["id"], "p_error": str(error), "p_retryable": is_retryable(error),
            })
            print(f"Publishing failed ({outcome}): {error}")
    if handled == 0:
        print("No approved videos are waiting to be published.")


if __name__ == "__main__":
    main()
