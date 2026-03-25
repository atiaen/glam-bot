// modules/UnityBridge.ts
// Utilities for the React Native ↔ Unity message bridge.
//
// The actual bridge is provided by @azesmway/react-native-unity.
// This module re-exports UnityView and provides helpers for building
// and parsing the messages exchanged with Unity.
//
// Usage in session.tsx:
//   import { UnityView, buildUnityMessage, parseUnityEvent } from '../modules/UnityBridge';
//
//   <UnityView
//     ref={unityRef}
//     style={{ flex: 1 }}
//     fullScreen={true}
//     onUnityMessage={(e) => {
//       const event = parseUnityEvent(e.nativeEvent.message);
//       // handle event...
//     }}
//   />
//
//   unityRef.current?.postMessage('BridgeReceiver', 'OnFilterParams', buildUnityMessage(params));

export { default as UnityView } from '@azesmway/react-native-unity';

import type { FilterParams, UnityEvent } from '../constants/unityBridge';

/**
 * Serialises FilterParams to the JSON string sent to Unity via postMessage.
 * Unity's BridgeReceiver.OnFilterParams(string) receives this.
 */
export function buildUnityMessage(params: FilterParams): string {
  return JSON.stringify(params);
}

/**
 * Parses a raw message string received from Unity via onUnityMessage.
 *
 * Unity sends plain strings. Agreed format:
 *   "ready"                    → UnityReadyEvent
 *   "error:<message>"          → UnityErrorEvent
 *   "face_not_detected"        → UnityFaceNotDetectedEvent
 *
 * Unknown strings are treated as errors.
 */
export function parseUnityEvent(raw: string): UnityEvent {
  if (raw === 'ready') {
    return { event: 'ready' };
  }
  if (raw === 'face_not_detected') {
    return { event: 'face_not_detected' };
  }
  if (raw === 'dismiss') {
    return { event: 'dismiss' };
  }
  if (raw.startsWith('error:')) {
    return { event: 'error', message: raw.slice(6) };
  }
  // Fallback — treat unknown messages as errors so they surface visibly
  return { event: 'error', message: `Unknown Unity message: ${raw}` };
}
