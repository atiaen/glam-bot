// app/index.tsx
// CHANGED: Added "Find a Tutorial" button linking to the new tutorial screen.

import React from 'react';
import { View, Text, StyleSheet, SafeAreaView } from 'react-native';
import { useRouter } from 'expo-router';
import { Button } from '../components/UI/Button';

export default function HomeScreen() {
  const router = useRouter();

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        <View style={styles.hero}>
          <Text style={styles.emoji}>💄</Text>
          <Text style={styles.title}>Glam Guide</Text>
          <Text style={styles.subtitle}>
            Your personal AI makeup coach.{'\n'}
            Tell us the look, we'll walk you through it.
          </Text>
        </View>

        <View style={styles.actions}>
          <Button
            label="Start a Look →"
            onPress={() => router.push('/session')}
            style={styles.btn}
          />
          <Button
            label="Find a YouTube Tutorial"
            onPress={() => router.push('/tutorial')}
            variant="secondary"
            style={styles.btn}
          />
        </View>

        <Text style={styles.hint}>
          Camera stays on so you can follow along step by step.
        </Text>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF8FA' },
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 24 },
  hero: { alignItems: 'center', gap: 12 },
  emoji: { fontSize: 64 },
  title: { fontSize: 36, fontWeight: '800', color: '#2A1A1F', letterSpacing: -0.5 },
  subtitle: { fontSize: 16, color: '#888', textAlign: 'center', lineHeight: 24 },
  actions: { gap: 12, alignSelf: 'stretch' },
  btn: { alignSelf: 'stretch' },
  hint: { fontSize: 12, color: '#bbb', textAlign: 'center' },
});
