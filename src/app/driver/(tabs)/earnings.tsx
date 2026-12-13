import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useState } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { TripCard } from '../../../components/TripCard';
import { money } from '../../../lib/pricing';
import { Trip, useStore } from '../../../lib/store';
import { colors, radius, type } from '../../../lib/theme';

type Sum = { trips: number; fares: number; tips: number };

export default function Earnings() {
  const insets = useSafeAreaInsets();
  const { earnings } = useStore();
  const [data, setData] = useState<{ today: Sum; week: Sum; trips: Trip[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const load = useCallback(() => earnings().then(setData).catch((e) => setError(e.message)), [earnings]);
  useFocusEffect(useCallback(() => { load(); }, [load]));

  return (
    <ScrollView
      style={{ flex: 1, backgroundColor: colors.bg }}
      contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 30 }}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await load(); setRefreshing(false); }} />}
    >
      <Text style={[type.display, { marginBottom: 14 }]}>Earnings</Text>
      {error && <Text style={{ color: colors.danger, marginBottom: 10 }}>{error}</Text>}
      <View style={styles.hero}>
        <Text style={{ color: '#BDB8B3', fontWeight: '700', fontSize: 12, letterSpacing: 0.6 }}>THIS WEEK</Text>
        <Text style={{ color: colors.white, fontSize: 36, fontWeight: '800', marginTop: 4 }}>{data ? money(data.week.fares + data.week.tips, true) : '—'}</Text>
        <Text style={{ color: '#BDB8B3', marginTop: 2 }}>{data ? `${data.week.trips} ride${data.week.trips === 1 ? '' : 's'} · ${money(data.week.tips, true)} in tips` : 'Loading…'}</Text>
      </View>
      <View style={styles.row}>
        <Stat label="Today" value={data ? money(data.today.fares + data.today.tips) : '—'} />
        <Stat label="Rides today" value={data ? String(data.today.trips) : '—'} />
        <Stat label="Tips today" value={data ? money(data.today.tips) : '—'} />
      </View>
      <Text style={[type.caption, { marginBottom: 14 }]}>Fare totals as billed to riders. Your payout share is set in your Fast-Ride chauffeur agreement; tips are 100% yours.</Text>
      <Text style={styles.h}>Completed rides</Text>
      {data?.trips.length === 0 && <Text style={type.caption}>No completed rides yet.</Text>}
      {data?.trips.map((t) => <TripCard key={t.id} trip={t} showRider onPress={() => router.push({ pathname: '/driver/trip/[id]', params: { id: t.id } })} />)}
    </ScrollView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return <View style={styles.stat}><Text style={type.heading}>{value}</Text><Text style={type.caption}>{label}</Text></View>;
}

const styles = StyleSheet.create({
  hero: { backgroundColor: colors.ink, borderRadius: radius.lg, padding: 20 },
  row: { flexDirection: 'row', gap: 10, marginVertical: 12 },
  stat: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: 12 },
  h: { fontSize: 13, fontWeight: '800', color: colors.textMuted, letterSpacing: 0.6, textTransform: 'uppercase', marginBottom: 10 },
});
