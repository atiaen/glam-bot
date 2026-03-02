// components/Guide/LookSelector.tsx
// The opening screen of a session — asks the user what look they want.

import React, { useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
} from 'react-native';
import { Button } from '../UI/Button';

// Quick-pick suggestions so beginners aren't staring at a blank input
const LOOK_SUGGESTIONS = [
  'Natural no-makeup look',
  'Soft glam for an outing',
  'Bold red lip, minimal eyes',
  'Smoky eye',
  'Fresh dewy skin',
  'Office-ready polished look',
];

interface LookSelectorProps {
  onSubmit: (lookDescription: string) => void;
  isLoading: boolean;
}

export function LookSelector({ onSubmit, isLoading }: LookSelectorProps) {
  const [input, setInput] = useState('');

  const handleSubmit = () => {
    if (input.trim()) {
      onSubmit(input.trim());
    }
  };

  const handleSuggestion = (suggestion: string) => {
    setInput(suggestion);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.heading}>What look are you going for? ✨</Text>
      <Text style={styles.subheading}>
        Describe it in your own words — "soft glam", "no-makeup makeup", anything!
      </Text>

      <TextInput
        style={styles.input}
        placeholder="e.g. Natural everyday look for work..."
        placeholderTextColor="#bbb"
        value={input}
        onChangeText={setInput}
        multiline
        maxLength={200}
        returnKeyType="done"
        onSubmitEditing={handleSubmit}
      />

      <Text style={styles.suggestionsLabel}>Or pick a starting point:</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.suggestionsRow}
      >
        {LOOK_SUGGESTIONS.map((s) => (
          <TouchableOpacity
            key={s}
            style={[styles.chip, input === s && styles.chipSelected]}
            onPress={() => handleSuggestion(s)}
            activeOpacity={0.7}
          >
            <Text style={[styles.chipText, input === s && styles.chipTextSelected]}>
              {s}
            </Text>
          </TouchableOpacity>
        ))}
      </ScrollView>

      <Button
        label="Build My Guide →"
        onPress={handleSubmit}
        disabled={!input.trim()}
        loading={isLoading}
        style={styles.cta}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    padding: 24,
    gap: 16,
  },
  heading: {
    fontSize: 24,
    fontWeight: '700',
    color: '#2A1A1F',
  },
  subheading: {
    fontSize: 14,
    color: '#888',
    lineHeight: 20,
  },
  input: {
    borderWidth: 1.5,
    borderColor: '#F0D6DC',
    borderRadius: 16,
    padding: 16,
    fontSize: 16,
    color: '#2A1A1F',
    minHeight: 80,
    textAlignVertical: 'top',
    backgroundColor: '#FDFAFC',
  },
  suggestionsLabel: {
    fontSize: 13,
    color: '#aaa',
    fontWeight: '500',
  },
  suggestionsRow: {
    gap: 8,
    paddingRight: 24,
  },
  chip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 20,
    backgroundColor: '#FAF0F3',
    borderWidth: 1,
    borderColor: '#F0D6DC',
  },
  chipSelected: {
    backgroundColor: '#C9748F',
    borderColor: '#C9748F',
  },
  chipText: {
    fontSize: 13,
    color: '#C9748F',
    fontWeight: '500',
  },
  chipTextSelected: {
    color: '#fff',
  },
  cta: {
    marginTop: 8,
    alignSelf: 'stretch',
  },
});
