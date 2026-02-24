# Glam Guide — AI Makeup Assistant

## Overview

A React Native (Expo) mobile app that uses your camera and Claude AI to provide personalized, step-by-step makeup guidance.

---

## Tech Stack

| Layer | Tool | Version |
|---|---|---|
| Framework | React Native + Expo | SDK 51+ |
| Routing | Expo Router | v3 |
| Camera | expo-camera | latest |
| AI | Anthropic Claude API | claude-sonnet-4-6 |
| Styling | StyleSheet (RN native) | — |
| Language | TypeScript + JSX | — |

---

## Prerequisites

- Node.js 18+
- Expo CLI: `npm install -g expo-cli`
- EAS CLI (for builds): `npm install -g eas-cli`
- Expo Go app on your phone (iOS or Android)
- Anthropic API key → https://console.anthropic.com

---

## Getting Started

### Option A — Docker (recommended, no local Node/npm needed)

> **What this does:** Runs the full app + ngrok tunnel in containers. One command, publicly accessible URL, nothing installed on your machine.

#### 1. Set up environment variables
```bash
cp .env.example .env
```
Open `.env` and fill in both values:
```
EXPO_PUBLIC_ANTHROPIC_API_KEY=your_anthropic_key_here
NGROK_AUTHTOKEN=your_ngrok_authtoken_here
```
> ⚠️ See **Environment Variable Security** section before committing anything.

#### 2. Start everything
```bash
docker compose up --build
```
First run takes ~2 minutes (downloads base image, installs deps). Subsequent starts are fast.

#### 3. Get your public URL
Once both containers are running, open the ngrok inspector:
```
http://localhost:4040
```
You'll see a public `https://xxxx.ngrok-free.app` URL. Open that on any device — your phone, a friend's browser, anywhere.

#### 4. Stop everything
```bash
docker compose down
```

#### Rebuilding after package.json changes
```bash
docker compose up --build
```
Only needed when you add/remove npm packages. For code changes, the volume mount handles live reload automatically.

---

### Option B — Local development (requires Node 18+)

#### 1. Install dependencies
```bash
npm install
```

#### 2. Set up environment variables
```bash
cp .env.example .env
# Fill in EXPO_PUBLIC_ANTHROPIC_API_KEY
```

#### 3. Start the development server
```bash
npx expo start
```
Scan the QR code with **Expo Go** (iOS) or the Camera app (Android).

---

## Project Structure

```
glam-guide/
├── app/                        # Expo Router — screens are files
│   ├── (tabs)/
│   │   └── index.tsx           # Home screen
│   ├── session/
│   │   └── index.tsx           # Active makeup session
│   └── _layout.tsx             # Root layout
├── components/
│   ├── Camera/
│   │   ├── CameraView.tsx      # Live camera feed
│   │   └── CameraOverlay.tsx   # Step text overlaid on camera
│   ├── Guide/
│   │   ├── LookSelector.tsx    # "What look are you going for?" UI
│   │   └── StepGuide.tsx       # Step card with next/prev
│   └── UI/
│       ├── Button.tsx
│       └── ProgressBar.tsx
├── services/
│   ├── claude.ts               # All Anthropic API calls
│   └── session.ts              # Session state helpers
├── hooks/
│   ├── useCamera.ts            # Camera permissions + ref
│   └── useGuide.ts             # Step state, navigation logic
├── constants/
│   └── prompts.ts              # System prompts for Claude
├── .env                        # 🔴 NEVER commit — local only
├── .env.example                # ✅ Safe to commit — no real values
└── .gitignore
```

---

## Environment Variable Security

### Why this matters
Your Anthropic API key grants billing access. If it leaks to GitHub, bots scan for it within minutes and can rack up charges.

### Rules
1. **Never commit `.env`** — it's in `.gitignore` already
2. **Only commit `.env.example`** — with placeholder values, no real keys
3. **`EXPO_PUBLIC_` prefix** — required by Expo for vars accessible in the app bundle
4. **`NGROK_AUTHTOKEN`** — does NOT need the `EXPO_PUBLIC_` prefix. It's only read by the ngrok Docker container, never bundled into the app
5. **For production builds** — set env vars in the EAS dashboard, not in files

### If you accidentally commit a key
1. Immediately revoke it at https://console.anthropic.com → API Keys
2. Generate a new key
3. Run `git filter-repo` or use GitHub's secret scanning alert to purge history

### .gitignore entries to verify are present
```
.env
.env.local
.env*.local
```

---

## Key Scripts

### Docker (no local Node needed)
```bash
docker compose up --build      # First run / after package.json changes
docker compose up              # Normal start (uses cached image)
docker compose down            # Stop and remove containers
docker compose logs -f app     # Stream app logs
docker compose logs -f ngrok   # Stream ngrok logs
docker compose ps              # Check container status
```

### Local (requires Node 18+)
```bash
npx expo start          # Start dev server
npx expo start --ios    # iOS simulator (requires Xcode)
npx expo start --android # Android emulator
eas build               # Production build via Expo cloud
```

---

## Claude API Usage

All Claude calls live in `services/claude.ts`. The app uses:
- **Model**: `claude-sonnet-4-6` — best balance of speed and quality for real-time coaching
- **Max tokens**: 1024 per response (enough for a full step-by-step guide)
- **System prompt**: Defined in `constants/prompts.ts` — controls Claude's persona as a makeup coach

---

## V1 Feature Scope

- [x] Camera permissions + live feed
- [x] Look selection prompt (text input)
- [x] Claude generates step-by-step guide
- [x] Step navigation (Next / Previous)
- [x] Progress indicator

## V2 Planned Features

- [ ] Voice input for look selection
- [ ] AR face overlay (MediaPipe or Vision Camera)
- [ ] YouTube URL → transcript → guide extraction
- [ ] Saved looks history
- [ ] Product recommendations

---

## Architecture Decisions

**Why Expo over bare React Native?**
Zero native config to start. Camera, permissions, and routing all work out of the box. Can eject to bare workflow later if needed for advanced AR.

**Why Expo Router?**
File-based routing (like Next.js). Easier to reason about, supports deep linking automatically.

**Why Claude Sonnet over Haiku?**
Makeup guidance needs nuance — understanding look descriptions, skin tone considerations, technique explanations. Sonnet gives significantly better quality for this use case vs the speed/cost saving from Haiku which matters more for trivial tasks.
