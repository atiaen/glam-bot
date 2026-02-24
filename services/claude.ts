// services/claude.ts
// CHANGED FROM PREVIOUS VERSION:
// Proxy URL is now relative (/api/generate-guide) instead of an absolute
// internal Docker URL (http://proxy:3001).
//
// WHY RELATIVE:
// The Express server and Expo app are now served from the same origin on
// port 8081. A relative URL means the request goes to whatever domain the
// user is on — localhost:8081 in dev, https://xxxx.ngrok-free.app over
// ngrok — with no hardcoded hostname and no mixed-content issues.

import { MAKEUP_COACH_SYSTEM_PROMPT } from '../constants/prompts';

// Relative path — works on localhost AND ngrok HTTPS automatically
const PROXY_ENDPOINT = '/api/generate-guide';

// ----- Types -----

export interface GuideStep {
  stepNumber: number;
  title: string;
  instruction: string;
  tip?: string;
}

export interface MakeupGuide {
  lookName: string;
  difficulty: string;
  estimatedTime: string;
  steps: GuideStep[];
}

// ----- Core fetch -----

async function callProxy(userMessage: string): Promise<string> {
  const response = await fetch(PROXY_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'claude-sonnet-4-6',
      max_tokens: 1024,
      system: MAKEUP_COACH_SYSTEM_PROMPT,
      messages: [{ role: 'user', content: userMessage }],
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(`Guide generation failed: ${error.error ?? response.status}`);
  }

  const data = await response.json();
  return data.content[0].text;
}

// ----- Public API -----

export async function generateMakeupGuide(lookDescription: string): Promise<MakeupGuide> {
  const rawText = await callProxy(lookDescription);

  try {
    const cleaned = rawText.replace(/```json|```/g, '').trim();
    return JSON.parse(cleaned) as MakeupGuide;
  } catch {
    throw new Error('Failed to parse guide. Please try again.');
  }
}
