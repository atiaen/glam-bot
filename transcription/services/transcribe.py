# transcription/services/transcribe.py
# CHANGED: Two-stage transcription with caption-first approach.
#
# Stage 1 — youtube-transcript-api (primary):
#   Fetches YouTube's own caption file. Identical to clicking subtitles
#   in the browser. Never blocked by YouTube, returns instantly.
#
# Stage 2 — yt-dlp + faster-whisper (fallback):
#   Used only when a video has no captions at all (rare for popular tutorials).
#   Still subject to YouTube IP blocking on cloud/Docker IPs but worth trying.
#   If this also fails, we return a clear error explaining why.

import os
import re
import asyncio
import tempfile
import yt_dlp
from faster_whisper import WhisperModel
from youtube_transcript_api import YouTubeTranscriptApi, NoTranscriptFound, TranscriptsDisabled

# ── Whisper model — loaded once, stays in memory ──────────────────────────────
_WHISPER_MODEL = None

def _get_model():
    global _WHISPER_MODEL
    if _WHISPER_MODEL is None:
        model_size = os.getenv("WHISPER_MODEL", "small")
        print(f"Loading faster-whisper model: {model_size}")
        _WHISPER_MODEL = WhisperModel(
            model_size,
            device="cpu",
            compute_type="int8",
        )
    return _WHISPER_MODEL


# ── Helpers ───────────────────────────────────────────────────────────────────

def _extract_video_id(url: str) -> str:
    """Extracts the video ID from any YouTube URL format."""
    patterns = [
        r"(?:v=)([a-zA-Z0-9_-]{11})",       # ?v=xxxxx
        r"(?:youtu\.be/)([a-zA-Z0-9_-]{11})", # youtu.be/xxxxx
        r"(?:embed/)([a-zA-Z0-9_-]{11})",     # /embed/xxxxx
        r"(?:shorts/)([a-zA-Z0-9_-]{11})",    # /shorts/xxxxx
    ]
    for pattern in patterns:
        match = re.search(pattern, url)
        if match:
            return match.group(1)
    raise ValueError(f"Could not extract video ID from URL: {url}")


def _fetch_captions(video_id: str) -> str | None:
    """
    Attempts to fetch YouTube's own captions via youtube-transcript-api.
    Returns transcript text if successful, None if no captions available.
    Prefers manually created captions over auto-generated ones.
    """
    try:
        transcript_list = YouTubeTranscriptApi.list_transcripts(video_id)

        # Try manually created English captions first (more accurate)
        try:
            transcript = transcript_list.find_manually_created_transcript(["en", "en-US", "en-GB"])
        except Exception:
            # Fall back to auto-generated captions
            transcript = transcript_list.find_generated_transcript(["en", "en-US", "en-GB"])

        entries = transcript.fetch()
        # Join all caption text segments into one string
        text = " ".join(entry["text"].strip() for entry in entries if entry.get("text"))
        return text if text else None

    except (NoTranscriptFound, TranscriptsDisabled):
        return None
    except Exception as e:
        print(f"Caption fetch failed: {e}")
        return None


def _download_and_transcribe(url: str) -> str:
    """
    Fallback: downloads audio with yt-dlp and transcribes with faster-whisper.
    May fail with 403 if YouTube blocks the server IP.
    """
    with tempfile.TemporaryDirectory() as tmpdir:
        audio_base = os.path.join(tmpdir, "audio")

        ydl_opts = {
            "format": "bestaudio/best",
            "outtmpl": audio_base,
            "postprocessors": [{
                "key": "FFmpegExtractAudio",
                "preferredcodec": "mp3",
                "preferredquality": "128",
            }],
            "quiet": True,
            "no_warnings": True,
            "match_filter": yt_dlp.utils.match_filter_func("duration < 1800"),
        }

        with yt_dlp.YoutubeDL(ydl_opts) as ydl:
            ydl.download([url])

        mp3_path = audio_base + ".mp3"
        if not os.path.exists(mp3_path):
            raise FileNotFoundError("Audio download failed — YouTube may have blocked this request.")

        model = _get_model()
        segments, _ = model.transcribe(mp3_path, language="en", beam_size=5)
        transcript = " ".join(segment.text.strip() for segment in segments)

        if not transcript:
            raise ValueError("Whisper returned an empty transcript.")

        return transcript


# ── Public API ────────────────────────────────────────────────────────────────

async def transcribe_video(youtube_url: str) -> str:
    """
    Transcribes a YouTube video using a two-stage approach:
      1. YouTube captions (instant, never blocked)
      2. yt-dlp + Whisper (fallback for videos without captions)
    """
    loop = asyncio.get_event_loop()
    return await loop.run_in_executor(None, _transcribe_sync, youtube_url)


def _transcribe_sync(youtube_url: str) -> str:
    video_id = _extract_video_id(youtube_url)

    # ── Stage 1: Try YouTube captions ────────────────────────────────────────
    print(f"Stage 1: Fetching captions for video {video_id}")
    transcript = _fetch_captions(video_id)

    if transcript:
        print(f"Captions found — {len(transcript)} chars")
        return transcript

    # ── Stage 2: Fallback to audio download + Whisper ────────────────────────
    print(f"No captions found — attempting audio download fallback")
    try:
        transcript = _download_and_transcribe(youtube_url)
        print(f"Whisper transcription complete — {len(transcript)} chars")
        return transcript
    except Exception as e:
        # Give the user an actionable error message
        if "403" in str(e) or "Forbidden" in str(e):
            raise ValueError(
                "This video has no captions and YouTube blocked the audio download. "
                "Try a different video — most popular makeup tutorials have auto-captions enabled."
            )
        raise
