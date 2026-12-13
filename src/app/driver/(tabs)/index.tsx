import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RideMap from '../../../components/map/RideMap';
import { TripCard } from '../../../components/TripCard';
import { shadow } from '../../../components/ui';
import { useDriverLocation } from '../../../lib/driverLocation';
import { DEFAULT_PICKUP } from '../../../lib/places';
import { useStore } from '../../../lib/store';
import { colors, radius, type } from '../../../lib/theme';

const ON_TRIP = ['en_route', 'arrived', 'in_progress'];

export default function DriverHome() {
  const insets = useSafeAreaInsets();
  const { user, driver, tripList, setOnline, sendLocation, refresh, live } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const online = !!driver?.online;
  const { pos, denied } = useDriverLocation(online, sendLocation);

  const mine = tripList.filter((t) => ['assigned', ...ON_TRIP].includes(t.status));
  const current = mine.find((t) => ON_TRIP.includes(t.status));
  const upcoming = mine.filter((t) => t !== current).sort((a, b) => (a.scheduledAt ?? a.createdAt) - (b.scheduledAt ?? b.createdAt));
  const focus = current ?? upcoming[0];
  const me = pos ?? focus?.driver?.location ?? null;

  const toggle = async (v: boolean) => {
    setBusy(true); setError(null);
    try { await setOnline(v); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ height: '42%' }}>
        <RideMap
          center={me ?? DEFAULT_PICKUP.coord}
          driver={me}
          pickup={focus && focus.status !== 'in_progress' ? focus.pickup.coord : undefined}
          dropoff={focus?.status === 'in_progress' ? focus.dropoff?.coord : undefined}
          topInset={insets.top + 70}
        />
        <View style={[styles.status, { top: insets.top + 10 }, shadow]}>
          <View style={[styles.led, { backgroundColor: online ? colors.success : colors.textFaint }]} />
          <View style={{ flex: 1 }}>
            <Text style={type.bodyStrong}>{online ? "You're online" : "You're offline"}</Text>
            <Text style={type.caption} numberOfLines={1}>{driver ? `${driver.color} ${driver.vehicle} · ${driver.plate}` : user?.name}</Text>
          </View>
          {busy ? <ActivityIndicator /> : <Switch value={online} onValueChange={toggle} trackColor={{ true: colors.success, false: colors.border }} accessibilityLabel="Online" />}
        </View>
      </View>
      <ScrollView
        contentContainerStyle={{ padding: 16, paddingBottom: 30 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => { setRefreshing(true); await refresh().catch(() => {}); setRefreshing(false); }} />}
      >
        {error && <Text style={styles.err}>{error}</Text>}
        {!live && <Text style={[type.caption, { marginBottom: 8 }]}>Reconnecting to dispatch…</Text>}
        {online && denied && <Text style={styles.err}>Location is off. Turn it on in Settings so dispatch can see you.</Text>}

        {current ? (
          <>
            <Text style={styles.h}>Current ride</Text>
            <Pressable style={[styles.current, shadow]} onPress={() => router.push({ pathname: '/driver/trip/[id]', params: { id: current.id } })}>
              <Text style={{ color: '#BDB8B3', fontWeight: '700', fontSize: 12, letterSpacing: 0.6 }}>{current.status === 'en_route' ? 'HEADING TO PICKUP' : current.status === 'arrived' ? 'WAITING FOR RIDER' : 'ON TRIP'}</Text>
              <Text style={{ color: colors.white, fontSize: 20, fontWeight: '800', marginTop: 4 }} numberOfLines={1}>{current.status === 'in_progress' ? current.dropoff?.name ?? 'As directed' : current.pickup.name}</Text>
              <Text style={{ color: '#BDB8B3', marginTop: 2 }} numberOfLines={1}>{current.rider?.name}{current.etaMin != null && current.status === 'en_route' ? ` · ${current.etaMin} min away` : ''}</Text>
              <View style={styles.open}><Text style={{ fontWeight: '800', color: colors.ink }}>Open ride</Text><Ionicons name="arrow-forward" size={16} color={colors.ink} /></View>
            </Pressable>
          </>
        ) : null}

        <Text style={styles.h}>{current ? 'Up next' : 'Assigned rides'}</Text>
        {upcoming.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name={online ? 'radio' : 'moon'} size={28} color={colors.textFaint} />
            <Text style={[type.bodyStrong, { marginTop: 8 }]}>{online ? 'Waiting for dispatch' : 'Go online to receive rides'}</Text>
            <Text style={[type.caption, { textAlign: 'center', marginTop: 4 }]}>{online ? 'Fast-Ride ops assigns rides to online chauffeurs. You get a notification as soon as one is yours.' : "Dispatch only assigns rides to chauffeurs who are online."}</Text>
          </View>
        ) : (
          upcoming.map((t) => <TripCard key={t.id} trip={t} showRider onPress={() => router.push({ pathname: '/driver/trip/[id]', params: { id: t.id } })} />)
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  status: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: colors.white, borderRadius: radius.lg, padding: 14 },
  led: { width: 12, height: 12, borderRadius: 6 },
  h: { fontSize: 13, fontWeight: '800', color: colors.textMuted, letterSpacing: 0.6, textTransform: 'uppercase', marginTop: 6, marginBottom: 10 },
  current: { backgroundColor: colors.ink, borderRadius: radius.lg, padding: 18, marginBottom: 14 },
  open: { flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', backgroundColor: colors.white, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 8, marginTop: 14 },
  empty: { alignItems: 'center', padding: 24, backgroundColor: colors.surface, borderRadius: radius.lg },
  err: { color: colors.danger, fontWeight: '600', marginBottom: 10 },
});
