// app/session.tsx
// CHANGED: Integrated Ollama face analysis into the session flow.
// CHANGED: Unity AR preview via @azesmway/react-native-unity (declarative approach).
//
// Full flow:
//   1. Camera starts (web only via getUserMedia)
//   2. Frame captured → Ollama analyses face → features stored
//   3. User describes a look → Claude generates personalised guide
//   4. User follows steps; can tap "Try AR Preview" to see the look overlaid
//   5. AR preview launches UnityView full-screen (native builds only)
//   6. Unity receives FilterParams, renders blush + lip overlay on face mesh
//   7. Unity sends "dismiss" → returns to guide

import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView,
  TouchableOpacity, ScrollView, Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useGuide } from '../hooks/useGuide';
import { LookSelector } from '../components/Guide/LookSelector';
import { StepGuide } from '../components/Guide/StepGuide';
import { analyseFace, captureFrameFromVideo, FacialFeatures } from '../services/ollama';
import { UnityView, buildUnityMessage, parseUnityEvent } from '../modules/UnityBridge';
import type { FilterParams, MonkSkinTone, Undertone, EyeShape, FaceShape } from '../constants/unityBridge';
import type { MakeupGuide } from '../services/claude';

type AnalysisStatus = 'idle' | 'analysing' | 'done' | 'failed';

// ── WebCamera ─────────────────────────────────────────────────────────────────
// Exposes onCameraReady callback so session screen can capture a frame
// the moment the camera stream is active.
function WebCamera({ onCameraReady }: { onCameraReady: (videoEl: HTMLVideoElement) => void }) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [cameraStatus, setCameraStatus] = useState('loading');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let stream: MediaStream;

    async function startCamera() {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setCameraStatus('error');
        setErrorMessage('Camera not supported. Open the https:// ngrok URL.');
        return;
      }

      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: false,
        });

        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.onloadedmetadata = () => {
            videoRef.current?.play().catch(() => {});
            setCameraStatus('active');
            // Notify parent that camera is live — triggers face analysis
            if (videoRef.current) onCameraReady(videoRef.current);
          };
        }
      } catch (err: any) {
        setCameraStatus('error');
        if (err?.name === 'NotAllowedError') {
          setErrorMessage('Camera blocked. Allow access in your browser then refresh.');
        } else if (err?.name === 'NotFoundError') {
          setErrorMessage('No camera found on this device.');
        } else {
          setErrorMessage('Camera error: ' + (err?.message ?? 'unknown'));
        }
      }
    }

    startCamera();
    return () => { stream?.getTracks().forEach((t) => t.stop()); };
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <video
        ref={videoRef}
        autoPlay playsInline muted
        style={{
          width: '100%', height: '100%',
          objectFit: 'cover', transform: 'scaleX(-1)',
          display: cameraStatus === 'active' ? 'block' : 'none',
        }}
      />
      {cameraStatus === 'loading' && (
        <View style={styles.permissionBox}>
          <Text style={styles.permissionIcon}>⏳</Text>
          <Text style={styles.permissionText}>Starting camera...</Text>
        </View>
      )}
      {cameraStatus === 'error' && (
        <View style={styles.permissionBox}>
          <Text style={styles.permissionIcon}>📷</Text>
          <Text style={styles.permissionText}>{errorMessage}</Text>
        </View>
      )}
    </View>
  );
}

// ── Analysis badge — shown over camera while/after Ollama runs ────────────────
function AnalysisBadge({
  status, features,
}: {
  status: AnalysisStatus;
  features: FacialFeatures | null;
}) {
  if (status === 'idle') return null;

  if (status === 'analysing') {
    return (
      <View style={styles.badge}>
        <Text style={styles.badgeText}>🔍 Analysing your features...</Text>
      </View>
    );
  }

  if (status === 'failed') {
    return (
      <View style={[styles.badge, styles.badgeWarn]}>
        <Text style={styles.badgeText}>⚠️ Feature detection unavailable — guide will be generic</Text>
      </View>
    );
  }

  if (status === 'done' && features) {
    return (
      <View style={[styles.badge, styles.badgeDone]}>
        <Text style={styles.badgeText}>
          ✓ {features.skinTone} · {features.undertone} · {features.eyeShape} eyes
        </Text>
      </View>
    );
  }

  return null;
}

// ── Map guide + features → Unity FilterParams ─────────────────────────────────
// Builds the JSON payload sent to Unity when the user taps "Try AR Preview".
// Uses facial features from Ollama where available; falls back to safe defaults.
// v1: only blush + lip_colour steps are sent (as per technical brief).
function buildFilterParams(guide: MakeupGuide, features: FacialFeatures | null): FilterParams {
  return {
    lookName: guide.lookName,
    // Ollama returns free-text like "medium-deep" — pass as-is until onboarding
    // collects a proper MST value (v2). Cast to satisfy the type for now.
    skinTone: (features?.skinTone ?? 'MST-5') as MonkSkinTone,
    undertone: (features?.undertone ?? 'neutral') as Undertone,
    eyeShape: (features?.eyeShape ?? 'almond') as EyeShape,
    faceShape: (features?.faceShape ?? 'oval') as FaceShape,
    // Lip shape not yet detected by Ollama — default to full until onboarding
    lipShape: 'full',
    // v1 starter steps — neutral colours Unity can render without colour matching.
    // Claude-parsed colour extraction is a v3 feature.
    steps: [
      { stepNumber: 1, product: 'blush', colour: '#E8A598', colourName: 'peach', placement: 'cheek_apples', opacity: 0.7 },
      { stepNumber: 2, product: 'lip_colour', colour: '#C97B8A', colourName: 'warm rose', placement: 'full_lip', opacity: 0.9 },
    ],
  };
}

// ── Session Screen ────────────────────────────────────────────────────────────
export default function SessionScreen() {
  const router = useRouter();
  const { guide, activeStep, currentStep, status, error,
    isFirstStep, isLastStep, progress, startGuide, nextStep, prevStep, reset } = useGuide();

  const [features, setFeatures] = useState<FacialFeatures | null>(null);
  const [analysisStatus, setAnalysisStatus] = useState<AnalysisStatus>('idle');

  // ── Unity preview state ────────────────────────────────────────────────────
  const [showPreview, setShowPreview] = useState(false);
  const [unityError, setUnityError] = useState<string | null>(null);
  const unityRef = useRef<any>(null);

  // Called by WebCamera once the stream is live
  const handleCameraReady = useCallback(async (videoEl: HTMLVideoElement) => {
    setAnalysisStatus('analysing');
    try {
      // Small delay to let the camera settle and exposure adjust
      await new Promise((r) => setTimeout(r, 800));
      const imageBase64 = captureFrameFromVideo(videoEl);
      const result = await analyseFace(imageBase64, 'browser');
      setFeatures(result.features);
      setAnalysisStatus('done');
    } catch (err) {
      console.warn('Face analysis failed:', err);
      setAnalysisStatus('failed');
      // Don't throw — guide generation still works without features
    }
  }, []);

  // Re-analyse on demand (user can tap the badge to refresh)
  const [videoElRef, setVideoElRef] = useState<HTMLVideoElement | null>(null);
  const handleReanalyse = useCallback(async () => {
    if (!videoElRef) return;
    setAnalysisStatus('analysing');
    setFeatures(null);
    try {
      const imageBase64 = captureFrameFromVideo(videoElRef);
      const result = await analyseFace(imageBase64, 'browser');
      setFeatures(result.features);
      setAnalysisStatus('done');
    } catch {
      setAnalysisStatus('failed');
    }
  }, [videoElRef]);

  const handleCameraReadyWithRef = useCallback((videoEl: HTMLVideoElement) => {
    setVideoElRef(videoEl);
    handleCameraReady(videoEl);
  }, [handleCameraReady]);

  const handleFinish = () => { reset(); router.replace('/'); };

  // Send filter params to Unity once the view mounts
  useEffect(() => {
    if (!showPreview || !guide) return;
    const params = buildFilterParams(guide, features);
    unityRef.current?.postMessage('BridgeReceiver', 'OnFilterParams', buildUnityMessage(params));
  }, [showPreview]);

  // Handle messages back from Unity
  const handleUnityMessage = useCallback((raw: string) => {
    const event = parseUnityEvent(raw);
    if (event.event === 'dismiss') {
      setShowPreview(false);
      setUnityError(null);
    } else if (event.event === 'error') {
      setUnityError(event.message);
    } else if (event.event === 'face_not_detected') {
      setUnityError('Face not detected — point your camera at your face');
    }
  }, []);

  return (
    <SafeAreaView style={styles.safe}>
      {/* Unity AR preview — full screen overlay, native only */}
      {showPreview && Platform.OS !== 'web' && (
        <View style={StyleSheet.absoluteFill}>
          <UnityView
            ref={unityRef}
            style={{ flex: 1 }}
            fullScreen={true}
            onUnityMessage={(e: any) => handleUnityMessage(e.nativeEvent.message)}
          />
          {unityError && (
            <View style={styles.unityErrorBanner}>
              <Text style={styles.unityErrorText}>{unityError}</Text>
              <TouchableOpacity onPress={() => setShowPreview(false)}>
                <Text style={styles.unityErrorDismiss}>Close</Text>
              </TouchableOpacity>
            </View>
          )}
        </View>
      )}

      <View style={styles.cameraPanel}>
        {Platform.OS === 'web' ? (
          <WebCamera onCameraReady={handleCameraReadyWithRef} />
        ) : (
          <View style={styles.permissionBox}>
            <Text style={styles.permissionText}>Camera available in native EAS build.</Text>
          </View>
        )}

        {/* Analysis badge — tap to re-analyse */}
        <TouchableOpacity
          style={styles.badgeWrapper}
          onPress={analysisStatus === 'done' ? handleReanalyse : undefined}
          activeOpacity={analysisStatus === 'done' ? 0.7 : 1}
        >
          <AnalysisBadge status={analysisStatus} features={features} />
        </TouchableOpacity>

        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>✕</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.guidePanel} contentContainerStyle={styles.guidePanelContent}>
        {status === 'idle' && (
          <LookSelector
            onSubmit={(desc) => startGuide(desc, features)}
            isLoading={false}
          />
        )}
        {status === 'loading' && (
          <View style={styles.loadingBox}>
            <Text style={styles.loadingEmoji}>✨</Text>
            <Text style={styles.loadingText}>
              {features
                ? 'Building your personalised guide...'
                : 'Building your guide...'}
            </Text>
            {features && (
              <Text style={styles.loadingSubtext}>
                Tailored for {features.skinTone}, {features.undertone} undertone
              </Text>
            )}
          </View>
        )}
        {status === 'error' && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>Oops! {error}</Text>
            <TouchableOpacity onPress={reset}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}
        {status === 'ready' && guide && activeStep && (
          <>
            <StepGuide
              guide={guide} activeStep={activeStep} currentStep={currentStep}
              isFirstStep={isFirstStep} isLastStep={isLastStep} progress={progress}
              onNext={nextStep} onPrev={prevStep} onFinish={handleFinish}
            />
            {/* AR preview button — native only */}
            {Platform.OS !== 'web' && (
              <View style={styles.previewSection}>
                <TouchableOpacity
                  style={styles.previewBtn}
                  onPress={() => { setUnityError(null); setShowPreview(true); }}
                >
                  <Text style={styles.previewBtnText}>Try AR Preview</Text>
                </TouchableOpacity>
              </View>
            )}
          </>
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#2A1A1F' },
  cameraPanel: { flex: 1, backgroundColor: '#1A0F14', position: 'relative' },
  permissionBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 12 },
  permissionIcon: { fontSize: 36 },
  permissionText: { color: '#ddd', textAlign: 'center', fontSize: 15, lineHeight: 22 },
  backBtn: {
    position: 'absolute', top: 16, right: 16,
    width: 36, height: 36, borderRadius: 18,
    backgroundColor: 'rgba(0,0,0,0.4)',
    alignItems: 'center', justifyContent: 'center',
  },
  backBtnText: { color: '#fff', fontSize: 14, fontWeight: '600' },
  badgeWrapper: { position: 'absolute', bottom: 12, left: 12, right: 12 },
  badge: {
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 12, paddingVertical: 6,
    borderRadius: 20, alignSelf: 'flex-start',
  },
  badgeDone: { backgroundColor: 'rgba(201,116,143,0.85)' },
  badgeWarn: { backgroundColor: 'rgba(180,100,0,0.75)' },
  badgeText: { color: '#fff', fontSize: 12, fontWeight: '500' },
  guidePanel: { flex: 1, backgroundColor: '#FFF8FA', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  guidePanelContent: { flexGrow: 1 },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 },
  loadingEmoji: { fontSize: 48 },
  loadingText: { fontSize: 16, color: '#888', textAlign: 'center' },
  loadingSubtext: { fontSize: 13, color: '#C9748F', textAlign: 'center' },
  errorBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 },
  errorText: { color: '#C9748F', fontSize: 15, textAlign: 'center' },
  retryText: { color: '#888', textDecorationLine: 'underline', fontSize: 14 },
  previewSection: { alignItems: 'center', paddingHorizontal: 24, paddingBottom: 24 },
  previewBtn: {
    backgroundColor: '#C9748F',
    paddingHorizontal: 32, paddingVertical: 14,
    borderRadius: 28,
  },
  previewBtnText: { color: '#fff', fontSize: 15, fontWeight: '600' },
  unityErrorBanner: {
    position: 'absolute', bottom: 40, left: 24, right: 24,
    backgroundColor: 'rgba(0,0,0,0.75)',
    borderRadius: 12, padding: 16,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
  },
  unityErrorText: { color: '#fff', fontSize: 13, flex: 1 },
  unityErrorDismiss: { color: '#C9748F', fontSize: 13, fontWeight: '600', marginLeft: 12 },
});
