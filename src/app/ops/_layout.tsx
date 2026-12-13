import { Redirect, Stack } from 'expo-router';
import React from 'react';
import { homeFor } from '../../lib/format';
import { useStore } from '../../lib/store';

export default function OpsLayout() {
  const { user, ready } = useStore();
  if (ready && (!user || !user.name)) return <Redirect href="/welcome" />;
  if (user && user.role !== 'admin') return <Redirect href={homeFor(user.role)} />;
  return <Stack screenOptions={{ headerShown: false }} />;
}
