import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RideMap from '../../../components/map/RideMap';
import { StatusChip } from '../../../components/TripCard';
import { Avatar, Button, Divider, Header, IconCircle, ListItem, SectionTitle } from '../../../components/ui';
import { ApiError } from '../../../lib/api';
import { fmtDate, fmtTime, initialsOf } from '../../../lib/format';
import { LatLng } from '../../../lib/places';
import { money } from '../../../lib/pricing';
import { OpsDriver, useStore } from '../../../lib/store';
import { colors, radius, type } from '../../../lib/theme';

const miles = (a: LatLng, b: LatLng) => {
  const R = 3958.8, toRad = (x: number) => (x * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude), dLng = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
const confirm = (title: string, body: string, ok: string) =>
  new Promise<boolean>((resolve) => {
    if (Platform.OS === 'web') return resolve(globalThis.confirm?.(`${title}\n\n${body}`) ?? true);
    Alert.alert(title, body, [{ text: 'Back', style: 'cancel', onPress: () => resolve(false) }, { text: ok, style: 'destructive', onPress: () => resolve(true) }]);
  });

/** Ops view of one ride: everything about it, plus assignment from the online list. */
export default function OpsTrip() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { trips, drivers, getTrip, assign, unassign, cancelTrip, tripEvents, vehicleById } = useStore();
  const t = trips[id];
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showAll, setShowAll] = useState(false);
  const [events, setEvents] = useState<Awaited<ReturnType<typeof tripEvents>>>([]);
  useEffect(() => { getTrip(id).catch((e) => setError(e.message)); }, [id]);
  useEffect(() => { tripEvents(id).then(setEvents).catch(() => {}); }, [id, t?.status, t?.driver?.id]);

  const candidates = useMemo(() => {
    if (!t) return [];
    const list = Object.values(drivers).filter((d) => showAll || d.online);
    const dist = (d: OpsDriver) => (d.location ? miles(d.location, t.pickup.coord) : 999);
    const rank = (d: OpsDriver) => (d.vehicleId === t.vehicleId ? 0 : 1) + (d.state === 'available' ? 0 : d.state === 'on_trip' ? 2 : 4);
    return list.sort((a, b) => rank(a) - rank(b) || dist(a) - dist(b)).map((d) => ({ d, mi: d.location ? miles(d.location, t.pickup.coord) : null }));
  }, [drivers, t?.pickup, t?.vehicleId, showAll]);

  if (!t) return <View style={{ flex: 1, backgroundColor: colors.bg }}><Header title="Ride" />{error && <Text style={styles.err}>{error}</Text>}</View>;
  const v = vehicleById(t.vehicleId);
  const when = t.scheduledAt ?? t.requestedAt ?? t.createdAt;
  const canAssign = ['pending', 'assigned'].includes(t.status);
  const cancellable = ['awaiting_payment', 'pending', 'assigned', 'en_route', 'arrived'].includes(t.status);
  const liveDriver = t.driver ? drivers[t.driver.id] : undefined;

  const doAssign = async (d: OpsDriver) => {
    setBusy(d.id); setError(null);
    try {
      await assign(t.id, d.id);
    } catch (e) {
      if (e instanceof ApiError && e.body?.needsConfirm) {
        if (await confirm(`Assign ${d.name}?`, (e.body.warnings as string[]).join('\n'), 'Assign anyway')) {
          try { await assign(t.id, d.id, true); } catch (e2: any) { setError(e2.message); }
        }
      } else setError((e as Error).message);
    } finally { setBusy(null); }
  };
  const run = async (key: string, f: () => Promise<unknown>) => { setBusy(key); setError(null); try { await f(); } catch (e: any) { setError(e.message); } finally { setBusy(null); } };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Ride" right={<StatusChip status={t.status} />} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 30 }}>
        <View style={styles.map}>
          <RideMap pickup={t.pickup.coord} dropoff={t.dropoff?.coord} driver={liveDriver?.location ?? t.driver?.location} route={t.route} routeProgress={t.status === 'in_progress' ? t.progress : undefined}
            cars={canAssign ? candidates.filter((c) => c.d.location && c.d.online).map((c) => ({ ...c.d.location!, id: c.d.id })) : undefined} />
        </View>
        <View style={{ paddingHorizontal: 20 }}>
          <Text style={[type.title, { marginTop: 14 }]}>{t.scheduledAt ? `${fmtDate(when)} · ${fmtTime(when)}` : `ASAP · requested ${fmtTime(when)}`}</Text>
          <Text style={type.caption}>{v.name} · {t.passengers} pax · {t.kind === 'hourly' ? `${t.hours} hr charter` : `${t.miles?.toFixed(1) ?? '—'} mi`} · {money(t.total, true)} {t.paymentMethod === 'business' ? '(business)' : t.paid ? '(paid)' : '(unpaid)'}</Text>
          {t.payments?.some((p) => p.needsReview) && <Text style={[styles.warn, { marginTop: 6 }]}>⚠︎ Apple Pay approval needs review in PayAnywhere</Text>}
          {t.payments?.some((p) => p.status === 'refund_due') && <Text style={[styles.warn, { marginTop: 6 }]}>⚠︎ Refund due: issue it in PayAnywhere Payments Hub</Text>}

          <View style={styles.route}>
            <View style={styles.row}><View style={styles.dot} /><View style={{ flex: 1 }}><Text style={type.bodyStrong}>{t.pickup.name}</Text><Text style={type.caption}>{t.pickup.address}</Text></View></View>
            <View style={styles.row}><View style={styles.sq} /><View style={{ flex: 1 }}><Text style={type.bodyStrong}>{t.dropoff?.name ?? 'As directed'}</Text>{t.dropoff && <Text style={type.caption}>{t.dropoff.address}</Text>}</View></View>
          </View>
          {t.flightNumber && <ListItem icon="airplane" title={`Flight ${t.flightNumber}`} />}
          {t.notes && <ListItem icon="document-text-outline" title="Notes" subtitle={t.notes} />}
          {t.pin && <ListItem icon="keypad-outline" title={`Ride PIN ${t.pin}`} subtitle="Chauffeur needs this from the rider to start" />}

          {t.rider && (
            <>
              <SectionTitle>Rider</SectionTitle>
              <View style={styles.person}>
                <Avatar initials={t.rider.initials} size={42} />
                <View style={{ flex: 1 }}><Text style={type.bodyStrong}>{t.rider.name}</Text><Text style={type.caption}>{t.rider.phone} · ★ {t.rider.rating.toFixed(2)}</Text></View>
                <IconCircle name="call" size={36} onPress={() => Linking.openURL(`tel:${t.rider!.phone}`)} />
              </View>
            </>
          )}

          <SectionTitle>Chauffeur</SectionTitle>
          {t.driver ? (
            <View style={styles.person}>
              <Avatar initials={t.driver.initials} size={42} />
              <View style={{ flex: 1 }}>
                <Text style={type.bodyStrong}>{t.driver.fullName ?? t.driver.name}</Text>
                <Text style={type.caption}>{t.driver.color} {t.driver.vehicle} · {t.driver.plate}{t.etaMin != null && t.status === 'en_route' ? ` · ${t.etaMin} min to pickup` : ''}</Text>
              </View>
              <IconCircle name="chatbubble" size={36} onPress={() => router.push({ pathname: '/chat', params: { thread: `ops:${t.driver!.id}` } })} />
              <IconCircle name="call" size={36} onPress={() => Linking.openURL(`tel:${t.driver!.phone}`)} />
            </View>
          ) : (
            <Text style={[styles.warn, { marginBottom: 4 }]}>{t.status === 'awaiting_payment' ? 'Waiting for the rider to pay. Assign once paid.' : 'No chauffeur yet. Assign one below.'}</Text>
          )}
          <Button title="Open rider ↔ chauffeur chat" variant="secondary" icon="chatbubbles-outline" onPress={() => router.push({ pathname: '/chat', params: { thread: `trip:${t.id}` } })} style={{ marginTop: 10 }} />

          {error && <Text style={styles.err}>{error}</Text>}

          {canAssign && (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
                <SectionTitle>{t.driver ? 'Reassign' : 'Assign a chauffeur'}</SectionTitle>
                <Pressable onPress={() => setShowAll(!showAll)} hitSlop={8}><Text style={{ fontWeight: '700', color: colors.textMuted, marginBottom: 10 }}>{showAll ? 'Online only' : 'Show offline'}</Text></Pressable>
              </View>
              {candidates.length === 0 && <Text style={type.caption}>No chauffeurs are online.</Text>}
              {candidates.map(({ d, mi }) => {
                const mine = t.driver?.id === d.id;
                return (
                  <View key={d.id} style={[styles.cand, mine && { borderColor: colors.ink, borderWidth: 1.5 }]}>
                    <Avatar initials={initialsOf(d.name)} size={38} dark={d.vehicleId === t.vehicleId} />
                    <View style={{ flex: 1 }}>
                      <Text style={type.bodyStrong}>{d.name}</Text>
                      <Text style={type.caption} numberOfLines={1}>
                        {d.vehicle}{d.vehicleId !== t.vehicleId ? ' (different vehicle)' : ''} · {d.state === 'available' ? 'available' : d.state === 'on_trip' ? 'on a ride' : 'offline'}{mi != null ? ` · ${mi.toFixed(1)} mi away` : ''}
                      </Text>
                    </View>
                    {mine ? <Text style={{ fontWeight: '800' }}>Assigned</Text> : <Button small title="Assign" onPress={() => doAssign(d)} loading={busy === d.id} disabled={!!busy} variant={d.state === 'available' && d.vehicleId === t.vehicleId ? 'primary' : 'secondary'} />}
                  </View>
                );
              })}
            </>
          )}

          <View style={{ gap: 10, marginTop: 18 }}>
            {t.status === 'assigned' && <Button title="Unassign chauffeur" variant="secondary" onPress={() => run('unassign', () => unassign(t.id))} loading={busy === 'unassign'} />}
            {cancellable && (
              <Button title="Cancel ride" variant="danger" loading={busy === 'cancel'}
                onPress={async () => { if (await confirm('Cancel this ride?', t.paid && t.paymentMethod === 'card' ? 'The rider is notified. Card payments are marked for refund.' : 'The rider is notified.', 'Cancel ride')) run('cancel', () => cancelTrip(t.id)); }} />
            )}
          </View>

          <SectionTitle>Activity</SectionTitle>
          {events.map((e, i) => (
            <View key={i} style={styles.event}>
              <Ionicons name="ellipse" size={8} color={colors.textFaint} style={{ marginTop: 6 }} />
              <View style={{ flex: 1 }}>
                <Text style={type.body}>{e.event.replace(/_/g, ' ')}{e.actor ? ` · ${e.actor}` : ''}</Text>
                <Text style={type.caption}>{fmtDate(e.at)} {fmtTime(e.at)}</Text>
              </View>
            </View>
          ))}
          <Divider />
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  map: { height: 220, marginHorizontal: 16, borderRadius: radius.lg, overflow: 'hidden' },
  route: { marginVertical: 14, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink, marginHorizontal: 4 },
  sq: { width: 10, height: 10, backgroundColor: colors.ink, marginHorizontal: 4 },
  person: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  cand: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: radius.md, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, marginBottom: 8 },
  event: { flexDirection: 'row', gap: 10, paddingVertical: 6 },
  warn: { color: '#8A5A00', fontWeight: '700' },
  err: { color: colors.danger, fontWeight: '600', textAlign: 'center', marginTop: 12 },
});
