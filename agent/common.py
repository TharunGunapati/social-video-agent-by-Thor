"""
Shared helpers for the agent scripts: database connection and activity events.

The agent runs in GitHub Actions and uses the Supabase SERVICE ROLE key,
stored only as a GitHub secret. It must never be put in the dashboard or in git.
"""

import os
import sys

from supabase import create_client

DEFAULT_WORKSPACE = "00000000-0000-0000-0000-000000000001"
VIDEO_BUCKET = "videos"


def connect():
    url = os.getenv("SUPABASE_URL")
    key = os.getenv("SUPABASE_SERVICE_ROLE_KEY")
    if not key:
        key = os.getenv("SUPABASE_KEY")
        if key:
            print(
                "Warning: SUPABASE_SERVICE_ROLE_KEY is not set, using SUPABASE_KEY. "
                "After running sql/002_v2.sql the anon key can no longer write."
            )
    if not url or not key:
        sys.exit("Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY")
    return create_client(url, key)


def event(db, kind, message, level="info", post_id=None, feature_id=None, meta=None):
    """Record one step in the activity feed. Never let logging break the run."""
    try:
        db.table("agent_events").insert(
            {
                "workspace_id": DEFAULT_WORKSPACE,
                "post_id": post_id,
                "feature_id": feature_id,
                "kind": kind,
                "level": level,
                "message": message[:500],
                "meta": meta or {},
            }
        ).execute()
    except Exception as error:  # the v1 database has no agent_events table
        print(f"  (activity not recorded: {error})")


def rpc(db, name, params=None):
    result = db.rpc(name, params or {}).execute()
    return result.data
