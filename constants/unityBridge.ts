// constants/unityBridge.ts
// Shared type definitions for the React Native ↔ Unity message bridge.
//
// This is the agreed contract between the two sides.
// Unity reads these params to know what to render.
// React Native sends them when the user taps "Preview This Look".
//
// Skin tone uses the Monk Skin Tone Scale (MST-1 to MST-10) — more
// inclusive than Fitzpatrick. See: skintone.guide

// ── Skin & facial profile ──────────────────────────────────────────────────────

export type MonkSkinTone =
  | 'MST-1' | 'MST-2' | 'MST-3' | 'MST-4' | 'MST-5'
  | 'MST-6' | 'MST-7' | 'MST-8' | 'MST-9' | 'MST-10';

export type Undertone = 'warm' | 'cool' | 'neutral';

export type EyeShape =
  | 'almond' | 'round' | 'hooded' | 'monolid' | 'downturned' | 'upturned';

export type FaceShape =
  | 'oval' | 'round' | 'square' | 'heart' | 'oblong' | 'diamond';

export type LipShape = 'thin' | 'full' | 'cupids_bow';

// ── Filter step (what Unity renders per makeup step) ──────────────────────────

export type ProductType =
  | 'lip_colour'
  | 'blush'
  | 'eyeshadow'
  | 'eyeliner'
  | 'foundation'
  | 'contour'
  | 'highlight'
  | 'brow_fill';

export type Placement =
  // Lip
  | 'full_lip' | 'upper_lip' | 'lower_lip'
  // Cheek
  | 'cheek_apples' | 'cheek_hollows' | 'cheekbones'
  // Eye
  | 'lid' | 'crease' | 'outer_corner' | 'inner_corner' | 'lower_lash_line' | 'upper_lash_line'
  // Face
  | 'full_face' | 'nose_bridge' | 'temples' | 'forehead'
  // Brow
  | 'brow_arch' | 'brow_tail' | 'brow_full';

export interface FilterStep {
  stepNumber: number;
  product: ProductType;
  /** Hex colour string, e.g. "#C97B8A" */
  colour: string;
  /** Human-readable colour name for display, e.g. "warm rose" */
  colourName: string;
  placement: Placement;
  /** Opacity 0–1. Defaults to 1 if omitted. */
  opacity?: number;
}

// ── Full filter params (RN → Unity) ───────────────────────────────────────────

export interface FilterParams {
  lookName: string;
  skinTone: MonkSkinTone;
  undertone: Undertone;
  eyeShape: EyeShape;
  faceShape: FaceShape;
  lipShape: LipShape;
  /** Ordered list of makeup steps for Unity to render progressively. */
  steps: FilterStep[];
}

// ── Unity → RN events ─────────────────────────────────────────────────────────

export interface UnityReadyEvent {
  event: 'ready';
}

export interface UnityErrorEvent {
  event: 'error';
  message: string;
}

export interface UnityFaceNotDetectedEvent {
  event: 'face_not_detected';
}

export interface UnityDismissEvent {
  event: 'dismiss';
}

export type UnityEvent =
  | UnityReadyEvent
  | UnityErrorEvent
  | UnityFaceNotDetectedEvent
  | UnityDismissEvent;

// ── Example payload (v1 — lip + blush only) ───────────────────────────────────
// Use this to test the bridge manually in Unity before the full app is wired up.

export const EXAMPLE_FILTER_PARAMS: FilterParams = {
  lookName: 'Soft Glam',
  skinTone: 'MST-5',
  undertone: 'warm',
  eyeShape: 'hooded',
  faceShape: 'oval',
  lipShape: 'thin',
  steps: [
    {
      stepNumber: 1,
      product: 'blush',
      colour: '#E8A598',
      colourName: 'peach',
      placement: 'cheek_apples',
      opacity: 0.7,
    },
    {
      stepNumber: 2,
      product: 'lip_colour',
      colour: '#C97B8A',
      colourName: 'warm rose',
      placement: 'full_lip',
      opacity: 0.9,
    },
  ],
};
