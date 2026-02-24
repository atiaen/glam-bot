// app/_layout.tsx
// Root layout for Expo Router.
// Sets global navigation container and status bar style.

import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: '#FFF8FA' },
        }}
      />
    </>
  );
}
