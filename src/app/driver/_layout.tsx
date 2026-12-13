import { Redirect, Stack } from 'expo-router';
import React from 'react';
import { useStore } from '../../lib/store';
import { homeFor } from '../../lib/format';

export default function DriverLayout() {
  const { user, ready } = useStore();
  if (ready && (!user || !user.name)) return <Redirect href="/welcome" />;
  if (user && user.role !== 'driver') return <Redirect href={homeFor(user.role)} />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
