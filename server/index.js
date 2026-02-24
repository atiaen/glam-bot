// server/index.js

const express = require('express');
const cors = require('cors');
const http = require('http');

const app = express();
const PORT = 8081;
const EXPO_PORT = 19006;
const TRANSCRIPTION_URL = process.env.TRANSCRIPTION_URL || 'http://transcription:8000';

app.use(express.json({ limit: '10mb' }));
app.use(cors());

// ── Startup key check ────────────────────────────────────────────────────────
// Prints key status on boot so missing/malformed keys are immediately visible
// in docker compose logs without exposing the full key value.
const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.error('❌ ANTHROPIC_API_KEY is not set — guide generation will fail');
} else {
  const preview = `${apiKey.slice(0, 10)}...${apiKey.slice(-4)}`;
  console.log(`✓ ANTHROPIC_API_KEY loaded: ${preview} (length: ${apiKey.length})`);
}

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// ── Anthropic proxy ──────────────────────────────────────────────────────────
app.post('/api/generate-guide', async (req, res) => {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY not set on server.' });
  }
  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify(req.body),
    });
    const data = await response.json();
    if (!response.ok) {
      // Log the full Anthropic error server-side for debugging
      console.error('Anthropic error:', JSON.stringify(data));
      return res.status(response.status).json({ error: data.error?.message ?? 'Anthropic error' });
    }
    res.json(data);
  } catch (err) {
    console.error('Anthropic fetch error:', err.message);
    res.status(500).json({ error: 'Failed to reach Anthropic: ' + err.message });
  }
});

// ── Transcription proxy ──────────────────────────────────────────────────────
function proxyToTranscription(targetPath) {
  return async (req, res) => {
    try {
      const response = await fetch(`${TRANSCRIPTION_URL}${targetPath}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req.body),
      });
      const data = await response.json();
      if (!response.ok) return res.status(response.status).json(data);
      res.json(data);
    } catch (err) {
      console.error(`Transcription proxy error (${targetPath}):`, err.message);
      res.status(502).json({ error: 'Transcription service unavailable: ' + err.message });
    }
  };
}

app.post('/api/search-tutorials', proxyToTranscription('/search'));
app.post('/api/transcribe', proxyToTranscription('/transcribe'));

// ── Expo reverse proxy ───────────────────────────────────────────────────────
app.use((req, res) => {
  const options = {
    hostname: 'expo',
    port: EXPO_PORT,
    path: req.url,
    method: req.method,
    headers: { ...req.headers, host: `expo:${EXPO_PORT}` },
  };
  const proxyReq = http.request(options, (proxyRes) => {
    res.writeHead(proxyRes.statusCode, proxyRes.headers);
    proxyRes.pipe(res, { end: true });
  });
  proxyReq.on('error', (err) => {
    if (!res.headersSent) res.status(502).send('Expo is starting up — refresh in a moment.');
  });
  req.pipe(proxyReq, { end: true });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Glam Guide server on port ${PORT}`);
  console.log(`  POST /api/generate-guide    → Anthropic`);
  console.log(`  POST /api/search-tutorials  → Transcription service`);
  console.log(`  POST /api/transcribe        → Transcription service`);
  console.log(`  *                           → Expo on ${EXPO_PORT}`);
});