// services/transcription.ts
// Frontend service layer for the transcription pipeline.
// Calls the Express server proxy (/api/*) which forwards to the Python service.
// Relative URLs used throughout — works on localhost AND ngrok HTTPS.

import { MakeupGuide } from './claude';

// ── Types ─────────────────────────────────────────────────────────────────────

export interface UserProfile {
  skin_tone?: string;
  undertone?: string;
  eye_shape?: string;
  face_shape?: string;
  skin_type?: string;
  skill_level?: 'beginner' | 'intermediate' | 'advanced';
}

export interface VideoResult {
  video_id: string;
  title: string;
  channel: string;
  thumbnail_url: string;
  youtube_url: string;
  duration?: string;
  view_count?: string;
}

// ── API calls ─────────────────────────────────────────────────────────────────

/**
 * Searches YouTube for makeup tutorials matching the user's prompt.
 * Enriches the query with their facial profile for better results.
 */
export async function searchTutorials(
  prompt: string,
  userProfile?: UserProfile,
  maxResults = 5
): Promise<VideoResult[]> {
  const response = await fetch('/api/search-tutorials', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      prompt,
      user_profile: userProfile ?? null,
      max_results: maxResults,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail ?? `Search failed: ${response.status}`);
  }

  const data = await response.json();
  return data.results as VideoResult[];
}

/**
 * Takes a YouTube URL, downloads audio, transcribes with Whisper,
 * and parses with Claude into a personalised makeup guide.
 * This can take 1-3 minutes depending on video length.
 */
export async function transcribeToGuide(
  youtubeUrl: string,
  userProfile?: UserProfile
): Promise<MakeupGuide> {
  const response = await fetch('/api/transcribe', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      youtube_url: youtubeUrl,
      user_profile: userProfile ?? null,
    }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.detail ?? `Transcription failed: ${response.status}`);
  }

  const data = await response.json();

  // Map Python snake_case fields to the TypeScript MakeupGuide shape
  const guide = data.guide;
  return {
    lookName: guide.look_name,
    difficulty: guide.difficulty,
    estimatedTime: guide.estimated_time,
    steps: guide.steps.map((s: any) => ({
      stepNumber: s.step_number,
      title: s.title,
      instruction: s.instruction,
      tip: s.tip,
    })),
  } as MakeupGuide;
}
