// app/session.tsx
// CHANGES FROM PREVIOUS VERSION:
// - WebCamera now handles 3 explicit states: loading / active / error
// - Video element always renders (hidden while loading) so the ref is ready
//   when the stream resolves — fixes a race condition on mobile browsers
// - onloadedmetadata used instead of just setting srcObject, more reliable
// - Specific error messages for NotAllowedError vs NotFoundError
// - Guard for browsers that don't support getUserMedia at all
// - permissionIcon style added

import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  SafeAreaView,
  TouchableOpacity,
  ScrollView,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useGuide } from '../hooks/useGuide';
import { LookSelector } from '../components/Guide/LookSelector';
import { StepGuide } from '../components/Guide/StepGuide';

// ── WebCamera ────────────────────────────────────────────────────────────────
// Uses browser getUserMedia — works in Chrome/Safari on mobile over ngrok HTTPS.
//
// Why we always render <video> even while loading:
//   Mobile browsers attach the stream asynchronously. If the video element
//   doesn't exist in the DOM yet when srcObject is set, the stream silently
//   fails and the camera stays black. Rendering it hidden (display:none) keeps
//   the ref valid so the stream attaches correctly.
// ─────────────────────────────────────────────────────────────────────────────
function WebCamera() {
  const videoRef = useRef(null);
  const [cameraStatus, setCameraStatus] = useState('loading');
  const [errorMessage, setErrorMessage] = useState('');

  useEffect(() => {
    let stream;

    async function startCamera() {
      if (!navigator?.mediaDevices?.getUserMedia) {
        setCameraStatus('error');
        setErrorMessage(
          'Camera not supported here. Make sure you are opening the https:// ngrok URL, not http://.'
        );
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
          };
        }
      } catch (err) {
        setCameraStatus('error');
        if (err?.name === 'NotAllowedError') {
          setErrorMessage(
            'Camera was blocked. Tap the camera icon in your browser address bar, allow access, then refresh the page.'
          );
        } else if (err?.name === 'NotFoundError') {
          setErrorMessage('No camera found on this device.');
        } else {
          setErrorMessage('Camera error: ' + (err?.message ?? 'unknown issue'));
        }
      }
    }

    startCamera();

    return () => {
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <View style={{ flex: 1 }}>
      <video
        ref={videoRef}
        autoPlay
        playsInline
        muted
        style={{
          width: '100%',
          height: '100%',
          objectFit: 'cover',
          transform: 'scaleX(-1)',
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

// ── Session Screen ────────────────────────────────────────────────────────────
export default function SessionScreen() {
  const router = useRouter();
  const {
    guide,
    activeStep,
    currentStep,
    status,
    error,
    isFirstStep,
    isLastStep,
    progress,
    startGuide,
    nextStep,
    prevStep,
    reset,
  } = useGuide();

  const handleFinish = () => {
    reset();
    router.replace('/');
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.cameraPanel}>
        {Platform.OS === 'web' ? (
          <WebCamera />
        ) : (
          <View style={styles.permissionBox}>
            <Text style={styles.permissionText}>Camera available in native EAS build.</Text>
          </View>
        )}
        <TouchableOpacity style={styles.backBtn} onPress={() => router.back()}>
          <Text style={styles.backBtnText}>✕</Text>
        </TouchableOpacity>
      </View>

      <ScrollView style={styles.guidePanel} contentContainerStyle={styles.guidePanelContent}>
        {status === 'idle' && (
          <LookSelector onSubmit={startGuide} isLoading={false} />
        )}
        {status === 'loading' && (
          <View style={styles.loadingBox}>
            <Text style={styles.loadingEmoji}>✨</Text>
            <Text style={styles.loadingText}>Building your personalized guide...</Text>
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
            guide={guide}
            activeStep={activeStep}
            currentStep={currentStep}
            isFirstStep={isFirstStep}
            isLastStep={isLastStep}
            progress={progress}
            onNext={nextStep}
            onPrev={prevStep}
            onFinish={handleFinish}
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
  guidePanel: { flex: 1, backgroundColor: '#FFF8FA', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  guidePanelContent: { flexGrow: 1 },
  loadingBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 16 },
  loadingEmoji: { fontSize: 48 },
  loadingText: { fontSize: 16, color: '#888', textAlign: 'center' },
  errorBox: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 40, gap: 12 },
  errorText: { color: '#C9748F', fontSize: 15, textAlign: 'center' },
  retryText: { color: '#888', textDecorationLine: 'underline', fontSize: 14 },
});
