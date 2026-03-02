// app/session.tsx
// CHANGED: Integrated Ollama face analysis into the session flow.
//
// New flow:
//   1. Camera starts (existing)
//   2. Once camera is active, capture one frame automatically
//   3. POST frame to /api/analyse-face → Ollama returns facial features
//   4. Features stored in state — shown as a subtle badge on camera
//   5. When user submits a look, features are passed to Claude
//   6. Claude generates a personalised guide using the detected features
//
// Graceful degradation:
//   If Ollama fails (not running, model not ready), features are null
//   and guide generation continues without personalisation.
//   User sees a warning but can still use the app.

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

// ── Session Screen ────────────────────────────────────────────────────────────
export default function SessionScreen() {
  const router = useRouter();
  const { guide, activeStep, currentStep, status, error,
    isFirstStep, isLastStep, progress, startGuide, nextStep, prevStep, reset } = useGuide();

  const [features, setFeatures] = useState<FacialFeatures | null>(null);
  const [analysisStatus, setAnalysisStatus] = useState<AnalysisStatus>('idle');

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

  return (
    <SafeAreaView style={styles.safe}>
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
          <StepGuide
            guide={guide} activeStep={activeStep} currentStep={currentStep}
            isFirstStep={isFirstStep} isLastStep={isLastStep} progress={progress}
            onNext={nextStep} onPrev={prevStep} onFinish={handleFinish}
          />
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
});