// hooks/useCamera.ts
// Handles requesting camera permissions and exposes a ref to the camera.
// Keeping this in a hook means the Session screen stays clean.

import { useState, useEffect, useRef } from 'react';
import { Camera, CameraType } from 'expo-camera';

export function useCamera() {
  const [permission, requestPermission] = Camera.useCameraPermissions();
  const cameraRef = useRef<Camera>(null);
  const [facing, setFacing] = useState<CameraType>(CameraType.front);

  // Auto-request permission on first mount
  useEffect(() => {
    if (!permission?.granted) {
      requestPermission();
    }
  }, []);

  const toggleFacing = () => {
    setFacing((f) => (f === CameraType.front ? CameraType.back : CameraType.front));
  };

  return {
    cameraRef,
    facing,
    hasPermission: permission?.granted ?? false,
    isLoading: permission === null,
    requestPermission,
    toggleFacing,
  };
}
