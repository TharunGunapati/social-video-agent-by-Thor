"""
One-time YouTube login. Run this on your computer, not on GitHub.

1. Save Google's downloaded file as client_secret.json in the project folder.
2. Run: python agent/youtube_login.py
3. A browser opens. Sign in and click Allow.
4. Copy the three lines it prints into GitHub secrets.
   Do not paste them into chat.

The file client_secret.json is already ignored by git.
"""

import json
import sys
from pathlib import Path

from google_auth_oauthlib.flow import InstalledAppFlow

PROJECT = Path(__file__).resolve().parent.parent
SECRET_FILE = PROJECT / "client_secret.json"
SCOPES = [
    "https://www.googleapis.com/auth/youtube.upload",
    "https://www.googleapis.com/auth/youtube.readonly",
]


def client_values():
    data = json.loads(SECRET_FILE.read_text(encoding="utf-8"))
    block = data.get("installed") or data.get("web") or {}
    return block.get("client_id", ""), block.get("client_secret", "")


def main():
    if not SECRET_FILE.exists():
        sys.exit(
            "Missing client_secret.json in the project folder.\n"
            "Download it from Google Cloud, then run this again."
        )

    flow = InstalledAppFlow.from_client_secrets_file(str(SECRET_FILE), SCOPES)
    credentials = flow.run_local_server(port=0, prompt="consent")
    client_id, client_secret = client_values()

    print("\nCopy each value into GitHub: Settings, Secrets and variables, Actions.")
    print("Do not paste these into chat.\n")
    print("Name: YOUTUBE_CLIENT_ID")
    print(client_id)
    print("\nName: YOUTUBE_CLIENT_SECRET")
    print(client_secret)
    print("\nName: YOUTUBE_REFRESH_TOKEN")
    print(credentials.refresh_token)


if __name__ == "__main__":
    main()
