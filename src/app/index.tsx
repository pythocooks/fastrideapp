import { Redirect } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { useStore } from '../lib/store';
import { colors } from '../lib/theme';

export default function Index() {
  const { ready, user } = useStore();
  if (!ready) return <View style={{ flex: 1, backgroundColor: colors.ink }} />;
  return <Redirect href={user ? '/home' : '/welcome'} />;
}
