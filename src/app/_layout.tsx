import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { DraftProvider, StoreProvider } from '../lib/store';
import { colors } from '../lib/theme';

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <DraftProvider>
          <StatusBar style="dark" />
          <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
            <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
            <Stack.Screen name="search" options={{ animation: 'slide_from_bottom' }} />
            <Stack.Screen name="schedule" options={{ presentation: 'modal' }} />
            <Stack.Screen name="payment" options={{ presentation: 'modal' }} />
            <Stack.Screen name="trip-live" options={{ gestureEnabled: false, animation: 'fade' }} />
            <Stack.Screen name="rate" options={{ gestureEnabled: false }} />
          </Stack>
        </DraftProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
