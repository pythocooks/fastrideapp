import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RideMap from '../../../components/map/RideMap';
import { TripCard } from '../../../components/TripCard';
import { useNow } from '../../../lib/format';
import { DEFAULT_PICKUP } from '../../../lib/places';
import { Trip, useStore } from '../../../lib/store';
import { colors, radius, type } from '../../../lib/theme';

type Tab = 'pending' | 'active' | 'scheduled' | 'done';
const SOON = 2 * 3600000;
const ON_TRIP = ['en_route', 'arrived', 'in_progress'];

/** Ops dispatch board: every ride on the platform, grouped the way dispatch works it. */
export default function Dispatch() {
  const insets = useSafeAreaInsets();
  const { tripList, drivers, refresh, live } = useStore();
  const [tab, setTab] = useState<Tab>('pending');
  const [refreshing, setRefreshing] = useState(false);
  const now = useNow(60000);

  const groups = useMemo(() => {
    const byTime = (a: Trip, b: Trip) => (a.scheduledAt ?? a.requestedAt ?? a.createdAt) - (b.scheduledAt ?? b.requestedAt ?? b.createdAt);
    const scheduled = (t: Trip) => t.status === 'assigned' && t.scheduledAt && t.scheduledAt - now > SOON;
    return {
      pending: tripList.filter((t) => t.status === 'pending').sort(byTime),
      active: tripList.filter((t) => ON_TRIP.includes(t.status) || (t.status === 'assigned' && !scheduled(t))).sort(byTime),
      scheduled: tripList.filter((t) => scheduled(t)).sort(byTime),
      done: tripList.filter((t) => ['completed', 'canceled'].includes(t.status)).sort((a, b) => (b.completedAt ?? b.canceledAt ?? 0) - (a.completedAt ?? a.canceledAt ?? 0)),
    };
  }, [tripList, now]);
  const ds = Object.values(drivers);
  const online = ds.filter((d) => d.online);
  const available = online.filter((d) => d.state === 'available');
  const awaitingPay = tripList.filter((t) => t.status === 'awaiting_payment').length;
  const list = groups[tab];
  const cars = online.filter((d) => d.location).map((d) => ({ ...d.location!, id: d.id }));

  const TABS: { id: Tab; label: string }[] = [
    { id: 'pending', label: 'Needs chauffeur' },
    { id: 'active', label: 'Active' },
    { id: 'scheduled', label: 'Scheduled' },
    { id: 'done', label: 'Done' },
  ];

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView
        stickyHeaderIndices={[2]}
        contentContainerStyle={{ paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }} />}
      >
        <View style={{ paddingTop: insets.top + 12, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center' }}>
          <View style={{ flex: 1 }}>
            <Text style={type.display}>Dispatch</Text>
            <Text style={type.caption}>{live ? '● Live' : '○ Reconnecting…'} · {online.length} online · {available.length} available</Text>
          </View>
        </View>
        <View>
          <View style={styles.map}><RideMap center={DEFAULT_PICKUP.coord} cars={cars} pickup={groups.pending[0]?.pickup.coord} /></View>
          <View style={styles.kpis}>
            <Kpi n={groups.pending.length} label="Need chauffeur" alert={groups.pending.length > 0} onPress={() => setTab('pending')} />
            <Kpi n={groups.active.length} label="Active" onPress={() => setTab('active')} />
            <Kpi n={groups.scheduled.length} label="Scheduled" onPress={() => setTab('scheduled')} />
            <Kpi n={online.length} label="Online" onPress={() => router.push('/ops/drivers')} />
          </View>
          {awaitingPay > 0 && <Text style={[type.caption, { paddingHorizontal: 16, marginTop: -4, marginBottom: 6 }]}>{awaitingPay} request{awaitingPay > 1 ? 's' : ''} waiting on rider payment (not yet dispatchable)</Text>}
        </View>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ backgroundColor: colors.bg }} contentContainerStyle={styles.tabs}>
          {TABS.map((x) => (
            <Pressable key={x.id} onPress={() => setTab(x.id)} style={[styles.tab, tab === x.id && styles.tabOn]}>
              <Text style={[styles.tabText, tab === x.id && { color: colors.white }]}>{x.label} · {groups[x.id].length}</Text>
            </Pressable>
          ))}
        </ScrollView>
        <View style={{ paddingHorizontal: 16 }}>
          {list.length === 0 ? (
            <View style={styles.empty}>
              <Ionicons name={tab === 'pending' ? 'checkmark-done-circle' : 'file-tray-outline'} size={30} color={colors.textFaint} />
              <Text style={[type.bodyStrong, { marginTop: 8 }]}>{tab === 'pending' ? 'All rides have a chauffeur' : 'Nothing here'}</Text>
            </View>
          ) : (
            list.map((t) => <TripCard key={t.id} trip={t} showRider showDriver onPress={() => router.push({ pathname: '/ops/trip/[id]', params: { id: t.id } })} />)
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function Kpi({ n, label, alert, onPress }: { n: number; label: string; alert?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={[styles.kpi, alert && { backgroundColor: '#FDECEC' }]}>
      <Text style={[type.title, alert && { color: colors.danger }]}>{n}</Text>
      <Text style={[type.caption, { fontSize: 12 }]} numberOfLines={1}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  map: { height: 180, marginHorizontal: 16, marginTop: 12, borderRadius: radius.lg, overflow: 'hidden' },
  kpis: { flexDirection: 'row', gap: 8, padding: 16 },
  kpi: { flex: 1, backgroundColor: colors.surface, borderRadius: radius.md, padding: 10 },
  tabs: { gap: 8, paddingHorizontal: 16, paddingVertical: 10 },
  tab: { paddingHorizontal: 14, height: 36, borderRadius: radius.pill, backgroundColor: colors.surface, justifyContent: 'center' },
  tabOn: { backgroundColor: colors.ink },
  tabText: { fontWeight: '700', color: colors.text },
  empty: { alignItems: 'center', padding: 28, backgroundColor: colors.surface, borderRadius: radius.lg },
});
