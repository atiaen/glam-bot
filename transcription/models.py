# transcription/models.py
# Pydantic models define the shape of every request and response.
# This gives us automatic validation, clear error messages if the
# frontend sends wrong data, and auto-generated API docs at /docs.

from pydantic import BaseModel
from typing import Optional


# ── User Profile ─────────────────────────────────────────────────────────────
class UserProfile(BaseModel):
    skin_tone: Optional[str] = None        # e.g. "MST-5", "medium"
    undertone: Optional[str] = None        # "warm", "cool", "neutral"
    eye_shape: Optional[str] = None        # "hooded", "almond", "monolid"
    face_shape: Optional[str] = None       # "oval", "round", "square"
    skin_type: Optional[str] = None        # "oily", "dry", "combination"
    skill_level: Optional[str] = "beginner"


# ── Search ────────────────────────────────────────────────────────────────────
class SearchRequest(BaseModel):
    prompt: str                            # "glass skin tutorial for warm undertones"
    user_profile: Optional[UserProfile] = None
    max_results: int = 5


class VideoResult(BaseModel):
    video_id: str
    title: str
    channel: str
    thumbnail_url: str
    youtube_url: str
    duration: Optional[str] = None
    view_count: Optional[str] = None


class SearchResponse(BaseModel):
    results: list[VideoResult]


# ── Transcribe ────────────────────────────────────────────────────────────────
class TranscribeRequest(BaseModel):
    youtube_url: str
    user_profile: Optional[UserProfile] = None


class GuideStep(BaseModel):
    step_number: int
    title: str
    instruction: str
    tip: Optional[str] = None
    product_type: Optional[str] = None    # "foundation", "blush", "eyeshadow"
    colour_description: Optional[str] = None  # "warm terracotta"


class MakeupGuide(BaseModel):
    look_name: str
    difficulty: str
    estimated_time: str
    source_url: str
    steps: list[GuideStep]


class TranscribeResponse(BaseModel):
    guide: MakeupGuide
