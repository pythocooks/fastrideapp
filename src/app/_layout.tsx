import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { NoticeBanner } from '../components/NoticeBanner';
import { usePushNotifications } from '../lib/push';
import { DraftProvider, StoreProvider } from '../lib/store';
import { colors } from '../lib/theme';

function Shell() {
  usePushNotifications();
  return (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: colors.bg } }}>
        <Stack.Screen name="welcome" options={{ animation: 'fade' }} />
        <Stack.Screen name="search" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="schedule" options={{ presentation: 'modal' }} />
        <Stack.Screen name="payment" options={{ presentation: 'modal' }} />
        <Stack.Screen name="trip-live" options={{ gestureEnabled: false, animation: 'fade' }} />
        <Stack.Screen name="rate" options={{ gestureEnabled: false }} />
        <Stack.Screen name="driver" options={{ animation: 'fade' }} />
        <Stack.Screen name="ops" options={{ animation: 'fade' }} />
      </Stack>
      <NoticeBanner />
    </>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <StoreProvider>
        <DraftProvider>
          <Shell />
        </DraftProvider>
      </StoreProvider>
    </SafeAreaProvider>
  );
}
