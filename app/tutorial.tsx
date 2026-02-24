// app/tutorial.tsx
// Tutorial discovery screen — two flows:
//   1. User describes what they want → search results → pick one → transcribe
//   2. User pastes a YouTube URL directly → transcribe immediately
//
// Transcription can take 1-3 minutes (Whisper runs locally in Docker).
// UI reflects this with a detailed loading state so the user knows to wait.

import React, { useState } from 'react';
import {
  View, Text, StyleSheet, SafeAreaView, ScrollView,
  TextInput, TouchableOpacity, Image, ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { searchTutorials, transcribeToGuide, VideoResult } from '../services/transcription';
import { Button } from '../components/UI/Button';

type ScreenState = 'idle' | 'searching' | 'results' | 'transcribing' | 'error';

export default function TutorialScreen() {
  const router = useRouter();
  const [screenState, setScreenState] = useState<ScreenState>('idle');
  const [prompt, setPrompt] = useState('');
  const [directUrl, setDirectUrl] = useState('');
  const [results, setResults] = useState<VideoResult[]>([]);
  const [error, setError] = useState('');
  const [mode, setMode] = useState<'search' | 'url'>('search');

  const handleSearch = async () => {
    if (!prompt.trim()) return;
    setScreenState('searching');
    setError('');
    try {
      const videos = await searchTutorials(prompt.trim());
      setResults(videos);
      setScreenState('results');
    } catch (err: any) {
      setError(err.message ?? 'Search failed');
      setScreenState('error');
    }
  };

  const handleTranscribe = async (url: string) => {
    setScreenState('transcribing');
    setError('');
    try {
      const guide = await transcribeToGuide(url);
      // Navigate to session screen passing the guide via params
      router.push({ pathname: '/session', params: { guide: JSON.stringify(guide) } });
    } catch (err: any) {
      setError(err.message ?? 'Transcription failed');
      setScreenState('error');
    }
  };

  const handleDirectUrl = () => {
    if (!directUrl.trim()) return;
    const isYouTube = directUrl.includes('youtube.com') || directUrl.includes('youtu.be');
    if (!isYouTube) {
      setError('Please enter a valid YouTube URL');
      setScreenState('error');
      return;
    }
    handleTranscribe(directUrl.trim());
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container}>

        {/* Header */}
        <TouchableOpacity onPress={() => router.back()} style={styles.backRow}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.heading}>Find a Tutorial ✨</Text>
        <Text style={styles.subheading}>
          Describe the look you want — we'll find YouTube tutorials and turn them into your personal guide.
        </Text>

        {/* Mode toggle */}
        <View style={styles.modeToggle}>
          <TouchableOpacity
            style={[styles.modeBtn, mode === 'search' && styles.modeBtnActive]}
            onPress={() => setMode('search')}
          >
            <Text style={[styles.modeBtnText, mode === 'search' && styles.modeBtnTextActive]}>
              Search
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.modeBtn, mode === 'url' && styles.modeBtnActive]}
            onPress={() => setMode('url')}
          >
            <Text style={[styles.modeBtnText, mode === 'url' && styles.modeBtnTextActive]}>
              Paste URL
            </Text>
          </TouchableOpacity>
        </View>

        {/* Search mode */}
        {mode === 'search' && (
          <View style={styles.inputGroup}>
            <TextInput
              style={styles.input}
              placeholder="e.g. glass skin tutorial for warm undertones..."
              placeholderTextColor="#bbb"
              value={prompt}
              onChangeText={setPrompt}
              multiline
              maxLength={200}
            />
            <Button
              label="Search YouTube"
              onPress={handleSearch}
              loading={screenState === 'searching'}
              disabled={!prompt.trim()}
              style={styles.btn}
            />
          </View>
        )}

        {/* URL mode */}
        {mode === 'url' && (
          <View style={styles.inputGroup}>
            <TextInput
              style={styles.input}
              placeholder="https://www.youtube.com/watch?v=..."
              placeholderTextColor="#bbb"
              value={directUrl}
              onChangeText={setDirectUrl}
              autoCapitalize="none"
              autoCorrect={false}
            />
            <Button
              label="Convert to Guide"
              onPress={handleDirectUrl}
              disabled={!directUrl.trim()}
              style={styles.btn}
            />
          </View>
        )}

        {/* Transcribing loading state */}
        {screenState === 'transcribing' && (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="large" color="#C9748F" />
            <Text style={styles.loadingTitle}>Converting tutorial...</Text>
            <Text style={styles.loadingDetail}>
              Downloading audio → Transcribing with Whisper → Personalising with AI
            </Text>
            <Text style={styles.loadingHint}>This takes 1–3 minutes. Please keep the app open.</Text>
          </View>
        )}

        {/* Error */}
        {screenState === 'error' && (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>⚠️ {error}</Text>
            <TouchableOpacity onPress={() => setScreenState('idle')}>
              <Text style={styles.retryText}>Try again</Text>
            </TouchableOpacity>
          </View>
        )}

        {/* Search results */}
        {screenState === 'results' && results.length > 0 && (
          <View style={styles.results}>
            <Text style={styles.resultsLabel}>Pick a tutorial to convert:</Text>
            {results.map((video) => (
              <TouchableOpacity
                key={video.video_id}
                style={styles.videoCard}
                onPress={() => handleTranscribe(video.youtube_url)}
                activeOpacity={0.75}
              >
                <Image source={{ uri: video.thumbnail_url }} style={styles.thumbnail} />
                <View style={styles.videoInfo}>
                  <Text style={styles.videoTitle} numberOfLines={2}>{video.title}</Text>
                  <Text style={styles.videoMeta}>{video.channel}</Text>
                  <Text style={styles.videoMeta}>
                    {[video.duration, video.view_count].filter(Boolean).join(' · ')}
                  </Text>
                  <View style={styles.convertBtn}>
                    <Text style={styles.convertBtnText}>Convert to Guide →</Text>
                  </View>
                </View>
              </TouchableOpacity>
            ))}
          </View>
        )}

        {screenState === 'results' && results.length === 0 && (
          <Text style={styles.emptyText}>No results found. Try a different search.</Text>
        )}

      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#FFF8FA' },
  container: { padding: 24, gap: 16, paddingBottom: 48 },
  backRow: { marginBottom: 4 },
  backText: { color: '#C9748F', fontSize: 15 },
  heading: { fontSize: 26, fontWeight: '700', color: '#2A1A1F' },
  subheading: { fontSize: 14, color: '#888', lineHeight: 20 },
  modeToggle: { flexDirection: 'row', backgroundColor: '#F0D6DC', borderRadius: 12, padding: 4 },
  modeBtn: { flex: 1, paddingVertical: 8, borderRadius: 10, alignItems: 'center' },
  modeBtnActive: { backgroundColor: '#C9748F' },
  modeBtnText: { fontSize: 14, fontWeight: '600', color: '#C9748F' },
  modeBtnTextActive: { color: '#fff' },
  inputGroup: { gap: 12 },
  input: {
    borderWidth: 1.5, borderColor: '#F0D6DC', borderRadius: 14,
    padding: 14, fontSize: 15, color: '#2A1A1F',
    backgroundColor: '#FDFAFC', minHeight: 56,
  },
  btn: { alignSelf: 'stretch' },
  loadingBox: { alignItems: 'center', gap: 12, padding: 32, backgroundColor: '#FDFAFC', borderRadius: 16 },
  loadingTitle: { fontSize: 17, fontWeight: '600', color: '#2A1A1F' },
  loadingDetail: { fontSize: 13, color: '#888', textAlign: 'center', lineHeight: 20 },
  loadingHint: { fontSize: 12, color: '#bbb', textAlign: 'center' },
  errorBox: { alignItems: 'center', gap: 10, padding: 20, backgroundColor: '#FFF0F3', borderRadius: 12 },
  errorText: { color: '#C9748F', fontSize: 14, textAlign: 'center' },
  retryText: { color: '#888', textDecorationLine: 'underline', fontSize: 13 },
  results: { gap: 12 },
  resultsLabel: { fontSize: 14, fontWeight: '600', color: '#888' },
  videoCard: {
    flexDirection: 'row', gap: 12,
    backgroundColor: '#fff', borderRadius: 14,
    borderWidth: 1, borderColor: '#F0D6DC',
    overflow: 'hidden',
  },
  thumbnail: { width: 110, height: 80 },
  videoInfo: { flex: 1, padding: 10, gap: 4, justifyContent: 'space-between' },
  videoTitle: { fontSize: 13, fontWeight: '600', color: '#2A1A1F', lineHeight: 18 },
  videoMeta: { fontSize: 11, color: '#aaa' },
  convertBtn: { marginTop: 4 },
  convertBtnText: { fontSize: 12, color: '#C9748F', fontWeight: '600' },
  emptyText: { color: '#aaa', textAlign: 'center', fontSize: 14, paddingVertical: 20 },
});
