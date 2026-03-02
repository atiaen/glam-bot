// services/ollama.ts
// Frontend service for the Ollama face analysis pipeline.
// Calls POST /api/analyse-face on the Express server which forwards
// the image to Ollama (llama3.2-vision) running on the PC's GPU.
//
// WHY Ollama for face analysis instead of Claude:
//   - Runs 100% locally on your GPU — zero API cost per analysis
//   - llama3.2-vision can look at an image and describe facial features
//   - Low latency on local network vs cloud round-trip
//   - Works offline

export interface FacialFeatures {
  skinTone: string;        // e.g. "medium-deep"
  undertone: string;       // "warm" | "cool" | "neutral"
  eyeShape: string;        // e.g. "almond", "hooded", "monolid"
  faceShape: string;       // e.g. "oval", "round", "square"
  skinType: string;        // e.g. "combination"
  confidence: string;      // "high" | "medium" | "low"
  notes: string;           // Any extra observations from the model
}

export interface AnalysisResult {
  features: FacialFeatures;
  source: 'pi' | 'browser';  // Which camera provided the image
}

/**
 * Sends a base64-encoded image to the Express server for Ollama analysis.
 * Returns structured facial features extracted by llama3.2-vision.
 */
export async function analyseFace(
  imageBase64: string,
  source: 'pi' | 'browser' = 'browser'
): Promise<AnalysisResult> {
  const response = await fetch('/api/analyse-face', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ image: imageBase64, source }),
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({}));
    throw new Error(error.error ?? `Face analysis failed: ${response.status}`);
  }

  const data = await response.json();
  return data as AnalysisResult;
}

/**
 * Captures a frame from a video element and returns it as base64.
 * Used to grab a still from the browser camera for analysis.
 */
export function captureFrameFromVideo(videoEl: HTMLVideoElement): string {
  const canvas = document.createElement('canvas');
  canvas.width = videoEl.videoWidth;
  canvas.height = videoEl.videoHeight;
  const ctx = canvas.getContext('2d')!;
  ctx.drawImage(videoEl, 0, 0);
  // Return base64 without the data:image/jpeg;base64, prefix
  return canvas.toDataURL('image/jpeg', 0.8).split(',')[1];
}
