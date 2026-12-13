import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import { Avatar, Divider, IconName, ListItem } from '../../components/ui';
import { useStore } from '../../lib/store';
import { brand, colors, radius, type } from '../../lib/theme';

export default function Account() {
  const insets = useSafeAreaInsets();
  const { user, tripList, saved, signOut } = useStore();
  const done = tripList.filter((t) => t.status === 'completed');
  const rating = user?.rating ?? 5;
  const initials = (user?.name ?? '?').split(' ').map((s) => s[0]).join('').slice(0, 2).toUpperCase();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 40 }}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <Text style={type.display}>{user?.name}</Text>
          <View style={styles.badge}><Text style={styles.badgeText}>★ {rating.toFixed(2)}</Text></View>
        </View>
        <Avatar initials={initials} size={64} />
      </View>
      <View style={styles.quick}>
        <Quick label="Help" icon="help-buoy" onPress={() => router.push('/help')} />
        <Quick label="Wallet" icon="wallet" onPress={() => router.push('/wallet')} />
        <Quick label="Activity" icon="receipt" onPress={() => router.push('/activity')} />
      </View>
      <View style={styles.stats}>
        <Stat n={String(done.length)} label="Rides" />
        <Stat n={user ? new Date(user.memberSince).getFullYear().toString() : '—'} label="Member since" />
        <Stat n={String(saved.length)} label="Saved places" />
      </View>
      <ListItem icon="person-outline" title="Personal info" subtitle={`${user?.phone} · ${user?.email}`} onPress={() => router.push('/profile')} chevron />
      <Divider inset={52} />
      <ListItem icon="bookmark-outline" title="Saved places" subtitle="Home, work and favorites" onPress={() => router.push('/saved-places')} chevron />
      <Divider inset={52} />
      <ListItem icon="shield-checkmark-outline" title="Safety" subtitle="Trusted contacts, ride check, emergency" onPress={() => router.push('/safety')} chevron />
      <Divider inset={52} />
      <ListItem icon="briefcase-outline" title="Business profile" subtitle="Corporate billing and receipts" onPress={() => router.push('/wallet')} chevron />
      <Divider inset={52} />
      <ListItem icon="gift-outline" title="Promotions" subtitle="Add a promo code" onPress={() => router.push('/wallet')} chevron />
      <Divider inset={52} />
      <ListItem icon="chatbubbles-outline" title="Support" subtitle={`Call ${brand.phone}`} onPress={() => router.push('/help')} chevron />
      <Divider inset={52} />
      <ListItem icon="document-text-outline" title="Legal" subtitle="Terms, privacy, cancellation policy" onPress={() => router.push('/help')} chevron />
      <Pressable onPress={async () => { await signOut(); router.replace('/welcome'); }} style={{ marginTop: 24 }}>
        <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 16 }}>Sign out</Text>
      </Pressable>
      <Text style={[type.caption, { marginTop: 24 }]}>{brand.name} v1.0 · {brand.legalName}</Text>
    </ScrollView>
  );
}

function Quick({ label, icon, onPress }: { label: string; icon: IconName; onPress: () => void }) {
  return (
    <Pressable style={styles.q} onPress={onPress}>
      <Ionicons name={icon} size={24} color={colors.text} />
      <Text style={{ fontWeight: '600', marginTop: 4, color: colors.text }}>{label}</Text>
    </Pressable>
  );
}
const Stat = ({ n, label }: { n: string; label: string }) => (
  <View style={{ flex: 1 }}>
    <Text style={{ fontSize: 20, fontWeight: '800', color: colors.white }}>{n}</Text>
    <Text style={{ fontSize: 12, color: '#BDB8B3', marginTop: 2 }}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center' },
  badge: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 10, paddingVertical: 4, marginTop: 8 },
  badgeText: { fontWeight: '700', fontSize: 13, color: colors.text },
  quick: { flexDirection: 'row', gap: 10, marginTop: 20 },
  q: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, paddingVertical: 14, alignItems: 'center' },
  stats: { flexDirection: 'row', backgroundColor: colors.ink, borderRadius: radius.lg, padding: 18, marginTop: 14, marginBottom: 8 },
});
