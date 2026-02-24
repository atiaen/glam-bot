// components/Guide/StepGuide.tsx
// Displays the current step and handles next/prev navigation.

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { MakeupGuide, GuideStep } from '../../services/claude';
import { Button } from '../UI/Button';
import { ProgressBar } from '../UI/ProgressBar';

interface StepGuideProps {
  guide: MakeupGuide;
  activeStep: GuideStep;
  currentStep: number;
  isFirstStep: boolean;
  isLastStep: boolean;
  progress: number;
  onNext: () => void;
  onPrev: () => void;
  onFinish: () => void;
}

export function StepGuide({
  guide,
  activeStep,
  currentStep,
  isFirstStep,
  isLastStep,
  progress,
  onNext,
  onPrev,
  onFinish,
}: StepGuideProps) {
  return (
    <View style={styles.container}>
      {/* Guide header */}
      <View style={styles.header}>
        <Text style={styles.lookName}>{guide.lookName}</Text>
        <Text style={styles.meta}>
          {guide.difficulty} · {guide.estimatedTime}
        </Text>
      </View>

      <ProgressBar
        progress={progress}
        currentStep={currentStep}
        totalSteps={guide.steps.length}
      />

      {/* Step card */}
      <View style={styles.card}>
        <View style={styles.stepBadge}>
          <Text style={styles.stepBadgeText}>{activeStep.stepNumber}</Text>
        </View>
        <Text style={styles.stepTitle}>{activeStep.title}</Text>
        <Text style={styles.stepInstruction}>{activeStep.instruction}</Text>

        {activeStep.tip && (
          <View style={styles.tipBox}>
            <Text style={styles.tipIcon}>💡</Text>
            <Text style={styles.tipText}>{activeStep.tip}</Text>
          </View>
        )}
      </View>

      {/* Navigation */}
      <View style={styles.nav}>
        {!isFirstStep && (
          <Button label="← Back" onPress={onPrev} variant="secondary" style={styles.navBtn} />
        )}
        {isLastStep ? (
          <Button label="Done 🎉" onPress={onFinish} style={styles.navBtn} />
        ) : (
          <Button label="Next →" onPress={onNext} style={styles.navBtn} />
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
    gap: 20,
    flex: 1,
  },
  header: {
    gap: 4,
  },
  lookName: {
    fontSize: 22,
    fontWeight: '700',
    color: '#2A1A1F',
  },
  meta: {
    fontSize: 13,
    color: '#999',
  },
  card: {
    backgroundColor: '#FDFAFC',
    borderRadius: 20,
    padding: 24,
    borderWidth: 1,
    borderColor: '#F0D6DC',
    gap: 12,
    flex: 1,
  },
  stepBadge: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: '#C9748F',
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeText: {
    color: '#fff',
    fontWeight: '700',
    fontSize: 16,
  },
  stepTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#2A1A1F',
  },
  stepInstruction: {
    fontSize: 16,
    lineHeight: 26,
    color: '#444',
  },
  tipBox: {
    flexDirection: 'row',
    backgroundColor: '#FFF5EB',
    borderRadius: 12,
    padding: 14,
    gap: 10,
    marginTop: 8,
    alignItems: 'flex-start',
  },
  tipIcon: {
    fontSize: 16,
  },
  tipText: {
    fontSize: 14,
    color: '#8B6914',
    lineHeight: 20,
    flex: 1,
  },
  nav: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 12,
  },
  navBtn: {
    flex: 1,
  },
});
