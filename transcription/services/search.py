# transcription/services/search.py
# Searches YouTube Data API v3 for makeup tutorials matching a user prompt.
#
# WHY YOUTUBE DATA API over scraping:
# Scraping YouTube HTML is against their ToS and breaks constantly.
# The Data API is free (10,000 units/day), stable, and returns structured data.
# A search costs 100 units — you get ~100 searches/day on the free tier.

import os
import httpx
from models import VideoResult, UserProfile
from typing import Optional

YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3"


def _build_search_query(prompt: str, user_profile: Optional[UserProfile]) -> str:
    """
    Enriches the user's natural language prompt with makeup-specific
    search terms and their profile data for better YouTube results.
    """
    query_parts = [prompt, "makeup tutorial"]

    if user_profile:
        if user_profile.skin_tone:
            query_parts.append(user_profile.skin_tone)
        if user_profile.undertone:
            query_parts.append(f"{user_profile.undertone} undertone")
        if user_profile.skill_level and user_profile.skill_level == "beginner":
            query_parts.append("beginner friendly")

    return " ".join(query_parts)


def _format_view_count(count: str) -> str:
    n = int(count)
    if n >= 1_000_000:
        return f"{n / 1_000_000:.1f}M views"
    if n >= 1_000:
        return f"{n / 1_000:.0f}K views"
    return f"{n} views"


def _format_duration(iso_duration: str) -> str:
    """Converts ISO 8601 duration (PT12M34S) to human readable (12:34)."""
    import re
    match = re.match(r'PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?', iso_duration)
    if not match:
        return ""
    h, m, s = match.groups(default="0")
    if int(h) > 0:
        return f"{h}:{int(m):02d}:{int(s):02d}"
    return f"{int(m)}:{int(s):02d}"


async def search_youtube(
    prompt: str,
    user_profile: Optional[UserProfile],
    max_results: int = 5,
) -> list[VideoResult]:
    api_key = os.getenv("YOUTUBE_API_KEY")
    if not api_key:
        raise ValueError("YOUTUBE_API_KEY not set in environment")

    query = _build_search_query(prompt, user_profile)

    async with httpx.AsyncClient() as client:
        # Step 1: Search for videos
        search_resp = await client.get(
            f"{YOUTUBE_API_BASE}/search",
            params={
                "part": "snippet",
                "q": query,
                "type": "video",
                "maxResults": max_results,
                "relevanceLanguage": "en",
                "videoCategoryId": "26",  # Category 26 = Howto & Style
                "key": api_key,
            },
            timeout=15.0,
        )
        search_resp.raise_for_status()
        search_data = search_resp.json()

        if not search_data.get("items"):
            return []

        video_ids = [item["id"]["videoId"] for item in search_data["items"]]

        # Step 2: Fetch video details (duration, view count)
        # Separate call needed — search endpoint doesn't return contentDetails
        details_resp = await client.get(
            f"{YOUTUBE_API_BASE}/videos",
            params={
                "part": "contentDetails,statistics",
                "id": ",".join(video_ids),
                "key": api_key,
            },
            timeout=15.0,
        )
        details_resp.raise_for_status()
        details_data = details_resp.json()

        details_map = {
            item["id"]: item for item in details_data.get("items", [])
        }

        results = []
        for item in search_data["items"]:
            vid_id = item["id"]["videoId"]
            snippet = item["snippet"]
            details = details_map.get(vid_id, {})

            duration_iso = details.get("contentDetails", {}).get("duration", "")
            view_count_raw = details.get("statistics", {}).get("viewCount", "0")

            results.append(VideoResult(
                video_id=vid_id,
                title=snippet["title"],
                channel=snippet["channelTitle"],
                thumbnail_url=snippet["thumbnails"]["medium"]["url"],
                youtube_url=f"https://www.youtube.com/watch?v={vid_id}",
                duration=_format_duration(duration_iso),
                view_count=_format_view_count(view_count_raw),
            ))

        return results
