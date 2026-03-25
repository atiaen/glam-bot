# Unity AR Integration — Handover Notes

**Branch:** `unity_integration`
**Author:** Adeayo
**Date:** March 2026

---

## 1. Current Status

The React Native side of the Unity integration is scaffolded and ready. The following has been completed:

| Area | Status |
|------|--------|
| App config (bundle ID, package name) | Done |
| EAS Build config | Done |
| RN ↔ Unity message schema (TypeScript) | Done |
| AR preview button in the guide screen | Done |
| Unity bridge wired to `@azesmway/react-native-unity` | Done |
| `npx expo prebuild` (generates ios/ + android/) | **Pending — must be run** |
| Unity project export placed in repo | **Pending — needs an export done to here dev** |
| First EAS native build | **Pending** |

The web/Docker flow (guide generation, Ollama face analysis) is completely untouched and still works as before.

---

## 2. How the Integration Works

```
User taps "Try AR Preview"
        ↓
showPreview = true
        ↓
<UnityView> mounts full-screen
        ↓
useEffect fires → postMessage('BridgeReceiver', 'OnFilterParams', JSON)
        ↓
Unity receives FilterParams, renders blush + lip overlay on face mesh
        ↓
Unity sends "dismiss" → showPreview = false → returns to guide
Unity sends "error:..." or "face_not_detected" → error banner shown
```

The bridge is **declarative** — `<UnityView>` is a React component rendered conditionally.
Messages go both ways as plain strings (JSON for RN→Unity, simple strings for Unity→RN).

---

## 3. Files Changed

| File | Change | Purpose |
|------|--------|---------|
| `app.json` | Added `bundleIdentifier`, `package` | Required for EAS build |
| `eas.json` | Created | Build profiles: development, preview, production |
| `constants/unityBridge.ts` | Created | Full TypeScript schema for the RN↔Unity message contract |
| `modules/UnityBridge.ts` | Created | Re-exports `UnityView`; helpers for building/parsing messages |
| `app/session.tsx` | Modified | AR preview state, `<UnityView>` render, message handling |
| `hooks/useGuide.ts` | Modified | `startGuide` now accepts optional `FacialFeatures` to personalise the Claude prompt |
| `package.json` | Added dep | `@azesmway/react-native-unity ~1.0.11` |

**Removed:** `native-modules/` — the custom Kotlin/Swift approach was replaced by the library above, which handles native integration automatically via its Expo plugin.

---

## 4. Unity Export Setup

The library expects the Unity build output at **specific paths in this repo**:

```
glam-bot/
└── unity/
    └── builds/
        ├── android/    ← Unity Android export goes here
        └── ios/        ← Unity iOS export goes here
```

The Unity developer needs to:
1. Export the Unity project for Android: File → Build Settings → Android → Export
2. Export for iOS: File → Build Settings → iOS → Export
3. Place the outputs at the paths above and commit them

The `@azesmway/react-native-unity` Expo plugin then wires everything into the native projects automatically when `npx expo prebuild` is run — no manual Gradle or Xcode config needed.

**iOS only:** The Unity project must include `NativeCallProxy.h` and `NativeCallProxy.mm` in `Assets/Plugins/iOS/`. After exporting and adding to Xcode, select `NativeCallProxy.h` → File Inspector → change target membership from "Project" to "Public".

---

## 5. Steps to Get a Native Build Running

Run these in order:

```bash
# 1. Install dependencies (including the Unity bridge library)
npm install

# 2. Generate native ios/ and android/ directories
npx expo prebuild

# 3. Place Unity export at unity/builds/android and unity/builds/ios
#    (see Section 4 above — needs Unity dev output first)

# 4. Install EAS CLI and log in
npm install -g eas-cli
eas login

# 5. Trigger a development build (Android is faster to iterate on)
eas build --platform android --profile development

# 6. Install the resulting APK on a physical Android device and test
```

> AR preview cannot be tested in Expo Go, the web browser, or an emulator. It requires a physical device with a real EAS build.

---

## 6. The Filter Params Contract

This is what React Native sends to Unity. The `BridgeReceiver` GameObject receives it as a JSON string on `OnFilterParams`.

```json
{
  "lookName": "Soft Glam",
  "skinTone": "MST-5",
  "undertone": "warm",
  "eyeShape": "hooded",
  "faceShape": "oval",
  "lipShape": "full",
  "steps": [
    {
      "stepNumber": 1,
      "product": "blush",
      "colour": "#E8A598",
      "colourName": "peach",
      "placement": "cheek_apples",
      "opacity": 0.7
    },
    {
      "stepNumber": 2,
      "product": "lip_colour",
      "colour": "#C97B8A",
      "colourName": "warm rose",
      "placement": "full_lip",
      "opacity": 0.9
    }
  ]
}
```

Full TypeScript types are in [`constants/unityBridge.ts`](constants/unityBridge.ts).

**Skin tone** uses the [Monk Skin Tone Scale](https://skintone.guide) (MST-1 to MST-10). In v1, Ollama's free-text output is passed with a cast — proper MST selection via onboarding is a v2 item.

**v1 scope:** blush + lip_colour only. All other `ProductType` values are defined in the schema for future phases.

---

## 7. Unity-Side Requirements

The Unity project needs a **GameObject named `BridgeReceiver`** in the active scene with a C# script that implements the following.

### Receiving messages from React Native

```csharp
// Called by RN: postMessage('BridgeReceiver', 'OnFilterParams', json)
public void OnFilterParams(string json) {
    var p = JsonUtility.FromJson<FilterParams>(json);
    // Apply blush and lip_colour overlays based on p.steps
}
```

> The method name must match exactly what RN passes as the second argument to `postMessage`.
> The GameObject must be present in the active scene — messages fail silently if it isn't.

### Sending messages back to React Native

**Android:**
```csharp
using (var jc = new AndroidJavaClass("com.azesmwayreactnativeunity.ReactNativeUnityViewManager"))
    jc.CallStatic("sendMessageToMobileApp", "dismiss");
```

**iOS** (requires `NativeCallProxy.h` and `.mm` in `Assets/Plugins/iOS/`):
```csharp
#if UNITY_IOS && !UNITY_EDITOR
[DllImport("__Internal")]
private static extern void sendMessageToMobileApp(string message);
#endif

// Usage:
#if UNITY_IOS && !UNITY_EDITOR
sendMessageToMobileApp("dismiss");
#endif
```

### Agreed message strings Unity sends back

| String | Meaning |
|--------|---------|
| `"ready"` | AR loaded, face tracked, overlays rendering |
| `"dismiss"` | User exited the AR view — RN hides `<UnityView>` |
| `"face_not_detected"` | AR Foundation couldn't find a face |
| `"error:<message>"` | Something went wrong — `<message>` is shown to the user |
