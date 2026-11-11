"""
Titles the robot should not cover again.

It always reads titles already saved in Supabase.
If YouTube is connected with permission to read the channel, it also
reads the titles already uploaded there. Instagram is not included.
"""

import os


def saved_titles(db):
    rows = db.table("features").select("title,status").execute().data or []
    titles = []
    for row in rows:
        if row.get("status") == "discarded":
            continue
        title = (row.get("title") or "").strip()
        if title:
            titles.append(title)
    return titles


def youtube_titles():
    client_id = os.getenv("YOUTUBE_CLIENT_ID")
    client_secret = os.getenv("YOUTUBE_CLIENT_SECRET")
    refresh = os.getenv("YOUTUBE_REFRESH_TOKEN")
    if not (client_id and client_secret and refresh):
        print("YouTube channel was not read. The login is not on this job yet.")
        return []
    try:
        from google.oauth2.credentials import Credentials
        from googleapiclient.discovery import build

        credentials = Credentials(
            token=None,
            refresh_token=refresh,
            token_uri="https://oauth2.googleapis.com/token",
            client_id=client_id,
            client_secret=client_secret,
            scopes=["https://www.googleapis.com/auth/youtube.readonly"],
        )
        youtube = build("youtube", "v3", credentials=credentials)
        channel = youtube.channels().list(part="contentDetails", mine=True).execute()
        items = channel.get("items") or []
        if not items:
            return []
        playlist = items[0]["contentDetails"]["relatedPlaylists"]["uploads"]
        uploaded = youtube.playlistItems().list(
            part="snippet", playlistId=playlist, maxResults=25
        ).execute()
        titles = []
        for item in uploaded.get("items") or []:
            title = (item.get("snippet") or {}).get("title") or ""
            if title:
                titles.append(title)
        print(f"Read {len(titles)} titles already on YouTube.")
        return titles
    except Exception as error:
        print(f"Could not read the YouTube channel yet: {error}")
        print("Run python agent/youtube_login.py once more, then update the refresh token.")
        return []


def past_titles(db):
    return saved_titles(db) + youtube_titles()


if __name__ == "__main__":
    from dotenv import load_dotenv

    load_dotenv()
    from common import connect

    database = connect()
    for title in past_titles(database):
        print(title)
