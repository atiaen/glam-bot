# ── Dockerfile (Expo app) ────────────────────────────────────────────────────
# CHANGED:
# - Port changed from 8081 to 19006 — server container takes 8081
# - Added EXPO_NO_TELEMETRY + EXPO_OFFLINE to suppress the api.expo.dev
#   network call that was failing on startup (non-fatal but noisy)
# ─────────────────────────────────────────────────────────────────────────────

FROM node:20-alpine

RUN apk add --no-cache bash inotify-tools

WORKDIR /app

COPY package.json ./
RUN npm install
COPY . .

# Suppress Expo's startup call to api.expo.dev — not needed for web mode
ENV EXPO_NO_TELEMETRY=1
ENV EXPO_OFFLINE=1

EXPOSE 19006

CMD ["npx", "expo", "start", "--web", "--non-interactive", "--port", "19006"]
