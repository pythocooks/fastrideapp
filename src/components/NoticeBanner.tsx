import { Ionicons } from '@expo/vector-icons';
import { router, usePathname } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../lib/store';
import { colors, radius } from '../lib/theme';
import { shadow } from './ui';

/** In-app alert for live events (new ride for ops, assignment for chauffeurs, status for riders). */
export function NoticeBanner() {
  const insets = useSafeAreaInsets();
  const { notice, dismissNotice, user } = useStore();
  const path = usePathname();
  const here = !!notice?.data?.tripId && path.endsWith(`/${notice.data.tripId}`);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(dismissNotice, 6000);
    return () => clearTimeout(t);
  }, [notice?.id]);
  if (!notice || here) return null;
  const open = () => {
    dismissNotice();
    const d = notice.data ?? {};
    if (d.thread) return router.push({ pathname: '/chat', params: { thread: d.thread } });
    if (!d.tripId) return;
    if (user?.role === 'admin') router.push({ pathname: '/ops/trip/[id]', params: { id: d.tripId } });
    else if (user?.role === 'driver') router.push({ pathname: '/driver/trip/[id]', params: { id: d.tripId } });
    else router.push({ pathname: '/trip/[id]', params: { id: d.tripId } });
  };
  return (
    <View pointerEvents="box-none" style={[styles.wrap, { top: insets.top + 6 }]}>
      <Pressable onPress={open} style={[styles.card, shadow]} accessibilityRole="alert">
        <View style={styles.icon}><Ionicons name="notifications" size={18} color={colors.white} /></View>
        <View style={{ flex: 1 }}>
          <Text style={styles.title} numberOfLines={1}>{notice.title}</Text>
          <Text style={styles.body} numberOfLines={2}>{notice.body}</Text>
        </View>
        <Pressable onPress={dismissNotice} hitSlop={10}><Ionicons name="close" size={18} color="#BDB8B3" /></Pressable>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: 12, right: 12, zIndex: 1000 },
  card: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.ink, borderRadius: radius.lg, padding: 14 },
  icon: { width: 34, height: 34, borderRadius: 17, backgroundColor: '#3A3638', alignItems: 'center', justifyContent: 'center' },
  title: { color: colors.white, fontWeight: '800', fontSize: 15 },
  body: { color: '#D9D4CE', fontSize: 13.5, marginTop: 2 },
});
