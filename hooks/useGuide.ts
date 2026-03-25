// hooks/useGuide.ts
// Manages the state for an active makeup session:
// - which step the user is on
// - loading/error states
// - triggering the Claude API call

import { useState, useCallback } from 'react';
import { generateMakeupGuide, MakeupGuide } from '../services/claude';
import type { FacialFeatures } from '../services/ollama';

type GuideStatus = 'idle' | 'loading' | 'ready' | 'error';

export function useGuide() {
  const [guide, setGuide] = useState<MakeupGuide | null>(null);
  const [currentStep, setCurrentStep] = useState(0);
  const [status, setStatus] = useState<GuideStatus>('idle');
  const [error, setError] = useState<string | null>(null);

  const startGuide = useCallback(async (lookDescription: string, features?: FacialFeatures | null) => {
    setStatus('loading');
    setError(null);
    setCurrentStep(0);

    try {
      // Append facial features so Claude can personalise the guide
      let fullDescription = lookDescription;
      if (features) {
        fullDescription +=
          `\n\nMy features: ${features.skinTone} skin tone, ${features.undertone} undertone, ` +
          `${features.eyeShape} eye shape, ${features.faceShape} face shape, ${features.skinType} skin.`;
      }
      const result = await generateMakeupGuide(fullDescription);
      setGuide(result);
      setStatus('ready');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
      setStatus('error');
    }
  }, []);

  const nextStep = useCallback(() => {
    if (guide && currentStep < guide.steps.length - 1) {
      setCurrentStep((s) => s + 1);
    }
  }, [guide, currentStep]);

  const prevStep = useCallback(() => {
    if (currentStep > 0) {
      setCurrentStep((s) => s - 1);
    }
  }, [currentStep]);

  const reset = useCallback(() => {
    setGuide(null);
    setCurrentStep(0);
    setStatus('idle');
    setError(null);
  }, []);

  const activeStep = guide?.steps[currentStep] ?? null;
  const isLastStep = guide ? currentStep === guide.steps.length - 1 : false;
  const isFirstStep = currentStep === 0;
  const progress = guide ? (currentStep + 1) / guide.steps.length : 0;

  return {
    guide,
    activeStep,
    currentStep,
    status,
    error,
    isLastStep,
    isFirstStep,
    progress,
    startGuide,
    nextStep,
    prevStep,
    reset,
  };
}
