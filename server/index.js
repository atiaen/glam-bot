// server/index.js
// CHANGED: Added POST /api/analyse-face
//   → accepts a base64 image (from Pi or browser)
//   → forwards to Ollama (llama3.2-vision) on the PC's GPU
//   → returns structured facial features JSON
//
// WHY Ollama over Claude for face analysis:
//   Runs locally on your NVIDIA GPU — zero API cost per analysis.
//   llama3.2-vision understands facial features well enough for
//   makeup personalisation without needing cloud inference.

const express = require('express');
const cors = require('cors');
const http = require('http');

const app = express();
const PORT = 8081;
const EXPO_PORT = 19006;
const TRANSCRIPTION_URL = process.env.TRANSCRIPTION_URL || 'http://transcription:8000';

// Ollama runs as a Docker service — reachable via internal network name.
// OLLAMA_URL is set in docker-compose.yml environment section.
const OLLAMA_URL = process.env.OLLAMA_URL || 'http://ollama:11434';
const OLLAMA_MODEL = process.env.OLLAMA_MODEL || 'llama3.2-vision';

// Simple shared secret between Pi and server.
// Pi must send this in the X-Pi-Token header.
// Set PI_SECRET in your .env — any random string works.
const PI_SECRET = process.env.PI_SECRET;

app.use(express.json({ limit: '20mb' })); // larger limit for base64 images
app.use(cors());

// ── Startup checks ────────────────────────────────────────────────────────────
const apiKey = process.env.ANTHROPIC_API_KEY;
if (!apiKey) {
  console.error('❌ ANTHROPIC_API_KEY is not set');
} else {
  const preview = `${apiKey.slice(0, 10)}...${apiKey.slice(-4)}`;
  console.log(`✓ ANTHROPIC_API_KEY loaded: ${preview} (length: ${apiKey.length})`);
}
console.log(`✓ Ollama URL: ${OLLAMA_URL} — model: ${OLLAMA_MODEL}`);
console.log(`✓ PI_SECRET: ${PI_SECRET ? 'set' : '⚠️  not set — Pi auth disabled'}`);

// Health check
app.get('/health', (req, res) => res.json({ status: 'ok' }));

// ── Face analysis — Ollama vision ─────────────────────────────────────────────
// Accepts: { image: base64string, source: "pi" | "browser" }
// Returns: { features: FacialFeatures, source }
app.post('/api/analyse-face', async (req, res) => {
  // If PI_SECRET is set, validate token on requests claiming to be from Pi
  if (PI_SECRET && req.body.source === 'pi') {
    const token = req.headers['x-pi-token'];
    if (token !== PI_SECRET) {
      return res.status(401).json({ error: 'Invalid Pi token' });
    }
  }

  const { image, source = 'browser' } = req.body;
  if (!image) {
    return res.status(400).json({ error: 'No image provided' });
  }

  const prompt = `You are analysing a person's face to help personalise their makeup guide.

Look carefully at this face and extract the following features. Be specific but concise.

Respond ONLY with valid JSON in this exact structure, no other text:
{
  "skinTone": "one of: fair, light, medium, medium-deep, deep, rich",
  "undertone": "one of: warm, cool, neutral",
  "eyeShape": "one of: almond, round, hooded, monolid, upturned, downturned",
  "faceShape": "one of: oval, round, square, heart, diamond, oblong",
  "skinType": "one of: oily, dry, combination, normal — estimate from visible texture",
  "confidence": "one of: high, medium, low — based on image quality and clarity",
  "notes": "any relevant observations about features that affect makeup application"
}`;

  try {
    const response = await fetch(`${OLLAMA_URL}/api/generate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        prompt,
        images: [image],  // Ollama vision API accepts base64 images in this array
        stream: false,    // Get full response at once, not streamed
        format: 'json',   // Tell Ollama we expect JSON back
      }),
    });

    if (!response.ok) {
      const text = await response.text();
      console.error('Ollama error:', text);
      return res.status(502).json({ error: `Ollama error: ${text}` });
    }

    const data = await response.json();
    const raw = data.response?.trim();

    if (!raw) {
      return res.status(502).json({ error: 'Ollama returned empty response' });
    }

    // Parse the JSON response from Ollama
    const clean = raw.replace(/```json|```/g, '').trim();
    let features;
    try {
      features = JSON.parse(clean);
    } catch (e) {
      console.error('Failed to parse Ollama JSON:', raw);
      return res.status(502).json({ error: 'Ollama returned invalid JSON', raw });
    }

    res.json({ features, source });

  } catch (err) {
    console.error('Ollama fetch error:', err.message);
    // Give a helpful error if Ollama isn't running
    if (err.message.includes('ECONNREFUSED') || err.message.includes('fetch failed')) {
      return res.status(503).json({
        error: 'Cannot reach Ollama. Make sure Ollama is running on your PC and OLLAMA_HOST=0.0.0.0 is set.',
      });
    }
    res.status(500).json({ error: err.message });
  }
});

// ── Anthropic proxy ───────────────────────────────────────────────────────────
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
      console.error('Anthropic error:', JSON.stringify(data));
      return res.status(response.status).json({ error: data.error?.message ?? 'Anthropic error' });
    }
    res.json(data);
  } catch (err) {
    console.error('Anthropic fetch error:', err.message);
    res.status(500).json({ error: 'Failed to reach Anthropic: ' + err.message });
  }
});

// ── Transcription proxy ───────────────────────────────────────────────────────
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

// ── Expo reverse proxy ────────────────────────────────────────────────────────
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
  proxyReq.on('error', () => {
    if (!res.headersSent) res.status(502).send('Expo is starting up — refresh in a moment.');
  });
  req.pipe(proxyReq, { end: true });
});

app.listen(PORT, '0.0.0.0', () => {
  console.log(`Glam Guide server on port ${PORT}`);
  console.log(`  POST /api/analyse-face      → Ollama vision (${OLLAMA_MODEL})`);
  console.log(`  POST /api/generate-guide    → Anthropic`);
  console.log(`  POST /api/search-tutorials  → Transcription service`);
  console.log(`  POST /api/transcribe        → Transcription service`);
  console.log(`  *                           → Expo on ${EXPO_PORT}`);
});
