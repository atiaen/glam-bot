# transcription/main.py

import os
import logging
from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from contextlib import asynccontextmanager

from models import SearchRequest, SearchResponse, TranscribeRequest, TranscribeResponse
from services.search import search_youtube
from services.transcribe import transcribe_video
from services.parse import parse_transcript_to_guide

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Print env var status on startup so missing keys are immediately obvious
    anthropic_key = os.getenv("ANTHROPIC_API_KEY")
    youtube_key = os.getenv("YOUTUBE_API_KEY")

    logger.info("=== Glam Guide Transcription Service ===")
    logger.info(f"ANTHROPIC_API_KEY: {'✓ set' if anthropic_key else '✗ MISSING — guide parsing will fail'}")
    logger.info(f"YOUTUBE_API_KEY:   {'✓ set' if youtube_key else '✗ MISSING — search will fail'}")
    logger.info(f"WHISPER_MODEL:     {os.getenv('WHISPER_MODEL', 'small')}")
    logger.info("========================================")
    yield


app = FastAPI(
    title="Glam Guide Transcription Service",
    description="Searches YouTube tutorials and converts them to makeup guides",
    version="1.0.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.get("/health")
async def health():
    return {"status": "ok"}


@app.post("/search", response_model=SearchResponse)
async def search(request: SearchRequest):
    try:
        logger.info(f"Searching YouTube: {request.prompt}")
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
    try:
        logger.info(f"Transcribing: {request.youtube_url}")

        # Stage 1: captions, Stage 2: Whisper fallback
        transcript = await transcribe_video(request.youtube_url)
        logger.info(f"Transcript ready — {len(transcript)} chars")

        # Parse transcript into structured guide with Claude
        guide = await parse_transcript_to_guide(
            transcript=transcript,
            user_profile=request.user_profile,
            video_url=request.youtube_url,
        )

        return TranscribeResponse(guide=guide)
    except Exception as e:
        logger.error(f"Transcription failed: {e}")
        raise HTTPException(status_code=500, detail=str(e))
