# transcription/main.py
# FastAPI service with two responsibilities:
#   POST /search   — searches YouTube for tutorials matching a user prompt
#   POST /transcribe — downloads audio, transcribes with Whisper, parses with Claude
#
# Why FastAPI over Flask:
#   - Async support out of the box (Whisper + yt-dlp are slow — async prevents blocking)
#   - Pydantic models for automatic request/response validation
#   - Auto-generated /docs page so you can test endpoints without a frontend

import os
import logging
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from models import (
    SearchRequest, SearchResponse,
    TranscribeRequest, TranscribeResponse,
)
from services.search import search_youtube
from services.transcribe import transcribe_video
from services.parse import parse_transcript_to_guide

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Validate required env vars on startup so errors are obvious immediately
    required = ["ANTHROPIC_API_KEY", "YOUTUBE_API_KEY"]
    missing = [k for k in required if not os.getenv(k)]
    if missing:
        logger.warning(f"Missing env vars: {missing}. Some features will fail.")
    yield


app = FastAPI(
    title="Glam Guide Transcription Service",
    description="Searches YouTube tutorials and converts them to makeup guides",
    version="1.0.0",
    lifespan=lifespan,
)

# Allow requests from the Express server and Expo app
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Tightened in production via env var
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/search", response_model=SearchResponse)
async def search(request: SearchRequest):
    """
    Accepts a natural language prompt from the user
    (e.g. "glass skin tutorial for warm undertones")
    and returns a list of matching YouTube videos.
    """
    try:
        logger.info(f"Searching YouTube for: {request.prompt}")
        results = await search_youtube(
            prompt=request.prompt,
            user_profile=request.user_profile,
            max_results=request.max_results,
        )
        return SearchResponse(results=results)
    except Exception as e:
        logger.error(f"Search failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))


@app.post("/transcribe", response_model=TranscribeResponse)
async def transcribe(request: TranscribeRequest):
    """
    Accepts a YouTube URL + user facial profile.
    Downloads audio → transcribes with Whisper → parses with Claude.
    Returns a structured makeup guide personalised to the user's features.
    """
    try:
        logger.info(f"Transcribing: {request.youtube_url}")

        # Step 1: Download audio and transcribe
        transcript = await transcribe_video(request.youtube_url)
        logger.info(f"Transcript length: {len(transcript)} chars")

        # Step 2: Parse transcript into structured guide with Claude
        guide = await parse_transcript_to_guide(
            transcript=transcript,
            user_profile=request.user_profile,
            video_url=request.youtube_url,
        )

        return TranscribeResponse(guide=guide)
    except Exception as e:
        logger.error(f"Transcription failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
