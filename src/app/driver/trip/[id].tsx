import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Linking, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RideMap from '../../../components/map/RideMap';
import { StatusChip } from '../../../components/TripCard';
import { Avatar, Button, Divider, Header, IconCircle, ListItem } from '../../../components/ui';
import { fmtDate, fmtTime } from '../../../lib/format';
import { openDirections } from '../../../lib/nav';
import { money } from '../../../lib/pricing';
import { useStore } from '../../../lib/store';
import { colors, radius, type } from '../../../lib/theme';

/** The chauffeur's view of one ride: en route → arrived → PIN → on trip → complete. */
export default function DriverTrip() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { trips, getTrip, tripAction, vehicleById } = useStore();
  const t = trips[id];
  const [pin, setPin] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => { getTrip(id).catch((e) => setError(e.message)); }, [id]);

  if (!t) return <View style={{ flex: 1, backgroundColor: colors.bg }}><Header title="Ride" />{error && <Text style={styles.err}>{error}</Text>}</View>;
  const v = vehicleById(t.vehicleId);
  const when = t.scheduledAt ?? t.requestedAt ?? t.createdAt;
  const target = t.status === 'in_progress' ? t.dropoff : t.pickup;

  const act = async (action: 'en-route' | 'arrived' | 'start' | 'complete' | 'decline', body?: object) => {
    setBusy(true); setError(null);
    try {
      await tripAction(t.id, action, body);
      if (action === 'decline' || action === 'complete') router.back();
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const decline = () => {
    const go = () => act('decline');
    if (Platform.OS === 'web') return go();
    Alert.alert('Decline this ride?', 'It goes back to dispatch to be reassigned.', [{ text: 'Keep ride', style: 'cancel' }, { text: 'Decline', style: 'destructive', onPress: go }]);
  };

  const primary = (() => {
    switch (t.status) {
      case 'assigned': return <Button title="Start driving to pickup" icon="navigate" onPress={() => act('en-route')} loading={busy} />;
      case 'en_route': return <Button title="I've arrived" icon="flag" onPress={() => act('arrived')} loading={busy} />;
      case 'arrived': return (
        <View>
          <Text style={[type.bodyStrong, { marginBottom: 8 }]}>Ask the rider for their 4-digit ride PIN</Text>
          <TextInput value={pin} onChangeText={(s) => setPin(s.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="• • • •" placeholderTextColor={colors.textFaint} style={styles.pin} maxLength={4} accessibilityLabel="Ride PIN" />
          <Button title="Start ride" icon="play" onPress={() => act('start', { pin })} disabled={pin.length !== 4} loading={busy} />
        </View>
      );
      case 'in_progress': return <Button title="Complete ride" icon="checkmark-circle" onPress={() => act('complete')} loading={busy} />;
      default: return null;
    }
  })();

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={t.status === 'assigned' ? 'Assigned ride' : t.status === 'completed' ? 'Ride complete' : 'Current ride'} right={<StatusChip status={t.status} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: 20 }} keyboardShouldPersistTaps="handled">
        <View style={styles.map}>
          <RideMap pickup={t.pickup.coord} dropoff={t.dropoff?.coord} driver={t.driver?.location} route={t.route} routeProgress={t.status === 'in_progress' ? t.progress : undefined} />
        </View>
        <View style={{ paddingHorizontal: 20 }}>
          <Text style={[type.title, { marginTop: 14 }]}>{t.scheduledAt ? `${fmtDate(when)} · ${fmtTime(when)}` : 'Pickup ASAP'}</Text>
          <Text style={type.caption}>{t.kind === 'hourly' ? `${t.hours}-hour charter` : `${t.miles?.toFixed(1) ?? '—'} mi · ~${t.minutes ?? '—'} min`} · {v.name} · {t.passengers} passenger{t.passengers > 1 ? 's' : ''}</Text>

          <View style={styles.route}>
            <View style={styles.row}><View style={styles.dot} /><View style={{ flex: 1 }}><Text style={type.bodyStrong}>{t.pickup.name}</Text><Text style={type.caption}>{t.pickup.address}</Text></View></View>
            <View style={styles.row}><View style={styles.sq} /><View style={{ flex: 1 }}><Text style={type.bodyStrong}>{t.dropoff?.name ?? 'As directed by rider'}</Text>{t.dropoff && <Text style={type.caption}>{t.dropoff.address}</Text>}</View></View>
          </View>
          {target && !['completed', 'canceled'].includes(t.status) && (
            <Button title={`Navigate to ${t.status === 'in_progress' ? 'drop-off' : 'pickup'}`} variant="secondary" icon="navigate-outline" onPress={() => openDirections(target.coord, target.name)} />
          )}

          {t.rider && (
            <>
              <View style={{ marginTop: 16 }}><Divider /></View>
              <View style={[styles.row, { paddingVertical: 14 }]}>
                <Avatar initials={t.rider.initials} size={46} />
                <View style={{ flex: 1 }}>
                  <Text style={type.bodyStrong}>{t.rider.name}</Text>
                  <Text style={type.caption}>★ {t.rider.rating.toFixed(2)} rider</Text>
                </View>
                {!['completed', 'canceled'].includes(t.status) && (
                  <>
                    <IconCircle name="chatbubble" onPress={() => router.push({ pathname: '/chat', params: { thread: `trip:${t.id}` } })} />
                    <IconCircle name="call" onPress={() => Linking.openURL(`tel:${t.rider!.phone}`)} />
                  </>
                )}
              </View>
              <Divider />
            </>
          )}
          {t.flightNumber && <ListItem icon="airplane" title={`Flight ${t.flightNumber}`} subtitle="Track arrival before heading to the curb" />}
          {t.notes && <ListItem icon="document-text-outline" title="Rider notes" subtitle={t.notes} />}
          <ListItem icon="cash-outline" title={`Fare ${money(t.total, true)}${t.tip ? ` · tip ${money(t.tip, true)}` : ''}`} subtitle={t.paymentMethod === 'business' ? 'Business account' : 'Prepaid by card / Apple Pay'} />
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: insets.bottom + 12, gap: 8, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
        {error && <Text style={styles.err}>{error}</Text>}
        {primary}
        {['assigned', 'en_route'].includes(t.status) && <Button title="Decline ride" variant="ghost" onPress={decline} disabled={busy} />}
        {t.status !== 'assigned' && !['completed', 'canceled'].includes(t.status) && (
          <Button title="Message dispatch" variant="ghost" icon="headset-outline" onPress={() => router.push({ pathname: '/chat', params: { thread: `ops:${t.driver?.id}` } })} />
        )}
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  map: { height: 230, marginHorizontal: 16, borderRadius: radius.lg, overflow: 'hidden' },
  route: { marginVertical: 14, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink, marginHorizontal: 4 },
  sq: { width: 10, height: 10, backgroundColor: colors.ink, marginHorizontal: 4 },
  pin: { height: 60, borderRadius: radius.md, backgroundColor: colors.surface, textAlign: 'center', fontSize: 28, fontWeight: '800', letterSpacing: 12, color: colors.text, marginBottom: 10 },
  err: { color: colors.danger, fontWeight: '600', textAlign: 'center', margin: 8 },
});
