# transcription/services/parse.py
# Sends the raw Whisper transcript + user facial profile to Claude.
# Claude returns a structured makeup guide personalised to the user.
#
# WHY Claude for parsing (not just regex or keyword extraction):
# Makeup tutorial transcripts are messy — creators ramble, go off-topic,
# repeat themselves, use informal language. Claude understands context,
# can identify the actual instructional steps vs filler chat, and can
# translate vague creator language ("dab a bit here") into clear beginner
# instructions adapted to the user's specific features.

import os
import json
import httpx
from models import MakeupGuide, UserProfile
from typing import Optional

ANTHROPIC_API_URL = "https://api.anthropic.com/v1/messages"
MODEL = "claude-sonnet-4-6"

# Cap transcript at ~12,000 chars (~3,000 tokens) before sending to Claude.
# Most 10-15 min tutorials fit well within this. Longer transcripts get
# trimmed from the end — the most important steps are usually front-loaded.
MAX_TRANSCRIPT_CHARS = 12_000


def _build_system_prompt(user_profile: Optional[UserProfile]) -> str:
    profile_context = ""
    if user_profile:
        parts = []
        if user_profile.skin_tone:
            parts.append(f"skin tone: {user_profile.skin_tone}")
        if user_profile.undertone:
            parts.append(f"undertone: {user_profile.undertone}")
        if user_profile.eye_shape:
            parts.append(f"eye shape: {user_profile.eye_shape}")
        if user_profile.face_shape:
            parts.append(f"face shape: {user_profile.face_shape}")
        if user_profile.skin_type:
            parts.append(f"skin type: {user_profile.skin_type}")
        if user_profile.skill_level:
            parts.append(f"skill level: {user_profile.skill_level}")
        if parts:
            profile_context = f"\n\nUser profile: {', '.join(parts)}. Adapt all instructions and product suggestions to suit these features."

    return f"""You are Glam Guide, an expert makeup coach who converts YouTube tutorial transcripts into clear, beginner-friendly step-by-step guides.

Your job:
1. Extract only the actual makeup application steps from the transcript — ignore intro, sponsor segments, unboxing, and off-topic chat
2. Rewrite each step in plain, encouraging language a complete beginner can follow
3. Adapt instructions to the user's facial features and skill level where relevant
4. Include helpful technique tips (how to blend, how much product, common mistakes)
5. Identify product types and colour descriptions mentioned{profile_context}

Rules:
- 6 to 10 steps maximum
- Each step = one focused action
- Keep each instruction to 2-3 sentences
- If the creator mentions a specific product, note the type but make the step product-agnostic so any brand works
- Order steps correctly: skincare prep → base → eyes → lips → setting

Respond ONLY with valid JSON matching this exact structure, no extra text:
{{
  "look_name": "Name of the look",
  "difficulty": "Beginner",
  "estimated_time": "20 minutes",
  "source_url": "placeholder",
  "steps": [
    {{
      "step_number": 1,
      "title": "Short step title",
      "instruction": "Clear instruction text",
      "tip": "Optional helpful tip",
      "product_type": "foundation",
      "colour_description": "light-medium coverage"
    }}
  ]
}}"""


async def parse_transcript_to_guide(
    transcript: str,
    user_profile: Optional[UserProfile],
    video_url: str,
) -> MakeupGuide:
    api_key = os.getenv("ANTHROPIC_API_KEY")
    if not api_key:
        raise ValueError("ANTHROPIC_API_KEY not set")

    # Trim transcript if too long
    trimmed = transcript[:MAX_TRANSCRIPT_CHARS]
    if len(transcript) > MAX_TRANSCRIPT_CHARS:
        trimmed += "\n[transcript trimmed for length]"

    system_prompt = _build_system_prompt(user_profile)

    async with httpx.AsyncClient(timeout=60.0) as client:
        response = await client.post(
            ANTHROPIC_API_URL,
            headers={
                "x-api-key": api_key,
                "anthropic-version": "2023-06-01",
                "Content-Type": "application/json",
            },
            json={
                "model": MODEL,
                "max_tokens": 2048,
                "system": system_prompt,
                "messages": [{
                    "role": "user",
                    "content": f"Here is the tutorial transcript:\n\n{trimmed}",
                }],
            },
        )
        response.raise_for_status()
        data = response.json()

    raw_text = data["content"][0]["text"].strip()

    # Strip any accidental markdown fences
    cleaned = raw_text.replace("```json", "").replace("```", "").strip()

    try:
        parsed = json.loads(cleaned)
    except json.JSONDecodeError as e:
        raise ValueError(f"Claude returned invalid JSON: {e}\nRaw: {raw_text[:300]}")

    # Inject the actual video URL into the guide
    parsed["source_url"] = video_url

    return MakeupGuide(**parsed)
