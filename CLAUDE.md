# Glam Guide — AI Makeup Assistant

## Overview
AI-powered makeup coaching app. User describes or finds a look → app generates a personalised step-by-step guide → user follows along with live camera.

Feature detection runs locally on your PC's GPU via Ollama (free).
Guide generation uses Claude API (paid, ~$0.01/guide).
YouTube tutorial transcription uses Whisper + Claude (~$0.02/video).

---

## Tech Stack

| Layer | Tool | Notes |
|---|---|---|
| Frontend | React Native + Expo Router | Web-first via Docker |
| Camera | getUserMedia (web) | Browser camera for live mirror |
| AI — Cloud | Claude claude-sonnet-4-6 | Guide generation + transcript parsing |
| AI — Local | Ollama llama3.2-vision | Face feature detection, runs on PC GPU |
| Transcription | faster-whisper + youtube-transcript-api | YouTube tutorial → guide |
| Backend | Express (Node) | API proxy on port 8081 |
| Python service | FastAPI | YouTube search + Whisper transcription |
| Infrastructure | Docker Compose + ngrok | 4 services, one HTTPS tunnel |
| Hardware (v2) | Raspberry Pi 3B + Camera Module 2 | Background face capture |

---

## Services Architecture

```
phone/browser
    ↓ https://xxxx.ngrok-free.app
ngrok (tunnel)
    ↓
server:8081 (Express)
    ├── POST /api/analyse-face      → Ollama on PC (host.docker.internal:11434)
    ├── POST /api/generate-guide    → Anthropic API
    ├── POST /api/search-tutorials  → transcription:8000/search
    ├── POST /api/transcribe        → transcription:8000/transcribe
    └── *                           → expo:19006 (UI)

transcription:8000 (FastAPI/Python)
    ├── POST /search                → YouTube Data API
    └── POST /transcribe            → youtube-transcript-api → faster-whisper → Claude
```

---

## Prerequisites

- Docker Desktop (https://www.docker.com/products/docker-desktop)
- ngrok account + authtoken (https://dashboard.ngrok.com)
- Anthropic API key (https://console.anthropic.com)
- YouTube Data API key (https://console.cloud.google.com)
- Ollama installed on PC (https://ollama.com/download/windows)

---

## Environment Variables

Copy `.env.example` to `.env` and fill in all values:

```
ANTHROPIC_API_KEY=sk-ant-...
YOUTUBE_API_KEY=AIza...
NGROK_AUTHTOKEN=2abc...
OLLAMA_URL=http://host.docker.internal:11434
OLLAMA_MODEL=llama3.2-vision
PI_SECRET=your_random_32char_string
```

**Security rules:**
- NEVER commit `.env` — it's in `.gitignore`
- Only commit `.env.example` with placeholder values
- If a key leaks: revoke it immediately at the provider console
- `PI_SECRET` — generate with `openssl rand -hex 32`
- `OLLAMA_URL` uses `host.docker.internal` so Docker containers can reach Ollama on your PC

---

## Ollama Setup (one-time)

Ollama runs as a Docker service — no Windows installation needed.
The model is pulled automatically on first `docker compose up`.

```bash
# Verify NVIDIA Container Toolkit is working
docker run --rm --gpus all nvidia/cuda:11.6.2-base-ubuntu20.04 nvidia-smi

# If that shows your GPU, you're ready. Just run:
docker compose up --build

# Check Ollama pulled the model successfully
docker compose logs ollama | grep "llama3.2-vision"

# Manually trigger a pull if needed
docker compose exec ollama ollama pull llama3.2-vision
```

**First startup note:** The ollama service pulls llama3.2-vision (~7GB) on first run.
The server service won't start until Ollama is healthy (model ready).
This is intentional — `depends_on: ollama: condition: service_healthy`.

---

## Getting Started

```bash
# 1. Clone and enter project
cd glam-guide

# 2. Set up environment
cp .env.example .env
# Edit .env with your keys

# 3. Start all services
DOCKER_BUILDKIT=0 docker compose up --build

# 4. Get your ngrok URL
open http://localhost:4040

# 5. Stop everything
docker compose down
```

**First build takes ~10 minutes** — PyTorch + faster-whisper is large.
Subsequent starts are fast (cached layers + whisper-cache volume).

---

## Project Structure

```
glam-guide/
├── app/                          # Expo Router screens
│   ├── _layout.tsx
│   ├── index.tsx                 # Home — Start a Look + Find Tutorial buttons
│   ├── session.tsx               # Active makeup session with camera
│   └── tutorial.tsx              # YouTube tutorial search + transcription
├── components/
│   ├── Guide/
│   │   ├── LookSelector.tsx      # Look description input
│   │   └── StepGuide.tsx         # Step-by-step guide renderer
│   └── UI/
│       ├── Button.tsx
│       └── ProgressBar.tsx
├── services/
│   ├── claude.ts                 # Claude API calls
│   ├── transcription.ts          # YouTube search + transcribe API calls
│   └── ollama.ts                 # Face analysis via Ollama
├── hooks/
│   ├── useCamera.ts
│   └── useGuide.ts
├── constants/
│   └── prompts.ts
├── server/                       # Express proxy server
│   ├── index.js                  # All API routes
│   ├── package.json
│   └── Dockerfile
├── transcription/                # Python FastAPI service
│   ├── main.py
│   ├── models.py
│   ├── requirements.txt
│   ├── Dockerfile
│   └── services/
│       ├── search.py             # YouTube Data API
│       ├── transcribe.py         # youtube-transcript-api + faster-whisper
│       └── parse.py              # Claude transcript parser
├── docker-compose.yml
├── .env                          # 🔴 NEVER commit
├── .env.example                  # ✅ Safe to commit
└── CLAUDE.md
```

---

## API Routes

| Method | Route | Handler | Cost |
|---|---|---|---|
| POST | /api/analyse-face | Ollama llama3.2-vision | Free (local GPU) |
| POST | /api/generate-guide | Anthropic Claude | ~$0.011/call |
| POST | /api/search-tutorials | YouTube Data API | Free (quota) |
| POST | /api/transcribe | Whisper + Claude | ~$0.021/call |

---

## Raspberry Pi Integration (Session 2 — hardware pending)

**Hardware:** Pi 3B + Camera Module 2
**OS:** Raspberry Pi OS Lite (32-bit)
**Role:** Background face capture → POST to /api/analyse-face

Pi sends:
```json
POST /api/analyse-face
Headers: { "X-Pi-Token": "your_PI_SECRET" }
Body: { "image": "<base64 jpeg>", "source": "pi" }
```

Server validates `X-Pi-Token` against `PI_SECRET` env var.
Browser camera stays active for live mirror.
Pi camera runs in background every 3 seconds for feature updates.

---

## Testing /api/analyse-face Without Pi

While waiting for Pi hardware, test with a photo from your machine:

```bash
# Encode a photo as base64 and POST it
base64 -w 0 your-photo.jpg > /tmp/img.b64
curl -X POST http://localhost:8081/api/analyse-face \
  -H "Content-Type: application/json" \
  -d "{\"image\": \"$(cat /tmp/img.b64)\", \"source\": \"browser\"}"
```

---

## Useful Commands

```bash
# Check all container status
docker compose ps

# Stream logs for a specific service
docker compose logs -f server
docker compose logs -f transcription

# Check Ollama is reachable from inside server container
docker compose exec server wget -qO- http://host.docker.internal:11434/api/tags

# Check env vars are loaded in server container
docker compose exec server env | grep -E "ANTHROPIC|OLLAMA|PI_SECRET"

# Restart single service without full rebuild
docker compose restart server

# Full clean rebuild
docker compose down
DOCKER_BUILDKIT=0 docker compose up --build
```

---

## Cost Summary

| Service | Cost | Limit |
|---|---|---|
| Anthropic ($300 credit) | ~$0.011/guide, ~$0.021/transcription | ~14,000 transcriptions |
| YouTube Data API | Free | ~95 searches/day |
| Ollama (face analysis) | Free | Unlimited (local GPU) |
| ngrok (free tier) | Free | 1 tunnel, resets daily |
