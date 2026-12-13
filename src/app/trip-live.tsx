import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Animated, Easing, Linking, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RideMap from '../components/map/RideMap';
import { Avatar, Button, Divider, IconCircle, IconName, shadow } from '../components/ui';
import { VehicleArt } from '../components/VehicleArt';
import { fmtTime, useNow } from '../lib/format';
import { money } from '../lib/pricing';
import { useStore } from '../lib/store';
import { brand, colors, radius, type } from '../lib/theme';

export default function TripLive() {
  const insets = useSafeAreaInsets();
  const now = useNow(30000);
  const { id } = useLocalSearchParams<{ id?: string }>();
  const { trips, activeTrip, cancelTrip, messages, vehicleById, payAgain, openPayment, getTrip, user } = useStore();
  const t = (id ? trips[id] : null) ?? activeTrip;
  const [payBusy, setPayBusy] = React.useState(false);

  useEffect(() => { if (id && !trips[id]) getTrip(id).catch(() => router.replace('/home')); }, [id]);
  useEffect(() => {
    if (t?.status === 'completed' && !t.rating) router.replace({ pathname: '/rate', params: { id: t.id } });
    if (t?.status === 'completed' && t.rating) router.replace({ pathname: '/trip/[id]', params: { id: t.id } });
  }, [t?.status]);
  if (!t) return null;

  const v = vehicleById(t.vehicleId);
  const d = t.driver;
  const pos = d?.location ?? null;
  const unread = (messages[`trip:${t.id}`] ?? []).filter((m) => m.senderId !== user?.id).length;
  const pin = t.pin;

  const pay = async () => {
    setPayBusy(true);
    try { const r = await payAgain(t.id); await openPayment(r.payUrl, t.id, 'fare'); } catch (e: any) { Alert.alert('Payment', e.message); } finally { setPayBusy(false); }
  };

  const confirmCancel = () => {
    const go = async () => { try { await cancelTrip(t.id); router.replace('/home'); } catch (e: any) { Alert.alert('Could not cancel', e.message); } };
    const msg = t.status === 'awaiting_payment' ? 'Your card has not been charged.' : !d ? 'No chauffeur has been assigned yet.' : 'Your chauffeur is already assigned. The Fast-Ride cancellation policy applies; any refund is issued by Fast-Ride.';
    if (Platform.OS === 'web') { if (window.confirm(`Cancel ride? ${msg}`)) go(); return; }
    Alert.alert('Cancel ride?', msg, [{ text: 'Keep ride', style: 'cancel' }, { text: 'Cancel ride', style: 'destructive', onPress: go }]);
  };
  const share = () => Share.share({ message: `I'm riding with ${brand.name}${d ? ` — ${d.name}, ${d.color} ${d.vehicle} (${d.plate})` : ''}. Heading to ${t.dropoff?.name ?? t.pickup.name}.` });

  const meet = t.pickup.name === 'Current location' ? t.pickup.address : t.pickup.name;
  const headline =
    t.status === 'awaiting_payment' ? 'Complete payment to request'
    : t.status === 'pending' ? 'Assigning your chauffeur'
    : t.status === 'assigned' ? `${d?.name.split(' ')[0]} is your chauffeur`
    : t.status === 'en_route' ? `Your chauffeur arrives in ${t.etaMin ?? '–'} min`
    : t.status === 'arrived' ? 'Your chauffeur has arrived'
    : t.status === 'canceled' ? 'Ride canceled'
    : t.dropoff ? `Arriving at ${fmtTime(now + (t.etaMin ?? 0) * 60000)}` : `On your ${t.hours}-hour ride`;
  const sub =
    t.status === 'awaiting_payment' ? `${v.name} · ${money(t.total)} · card not yet charged`
    : t.status === 'pending' ? 'Fast-Ride dispatch is matching you with a chauffeur'
    : t.status === 'assigned' ? 'They will start heading to you shortly'
    : t.status === 'en_route' ? `Meet at ${meet}`
    : t.status === 'arrived' ? 'Share your PIN with your chauffeur to start'
    : t.status === 'canceled' ? (t.canceledBy === 'ops' ? 'Fast-Ride canceled this ride. Contact us with any questions.' : 'This ride was canceled.')
    : t.dropoff ? `Heading to ${t.dropoff.name} · ${t.etaMin ?? '–'} min` : `${t.etaMin ?? 0} min remaining`;
  const waiting = t.status === 'pending' || t.status === 'awaiting_payment';

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}>
        <RideMap
          pickup={t.pickup.coord}
          dropoff={t.status === 'in_progress' ? t.dropoff?.coord : null}
          route={t.status === 'in_progress' ? t.route : undefined}
          driver={pos}
          ambientCars={waiting}
          topInset={insets.top + 48}
          routeProgress={t.status === 'in_progress' ? t.progress : 0}
        />
        <View style={[styles.top, { top: insets.top + 8 }]}>
          <IconCircle name="chevron-down" bg={colors.white} style={shadow} onPress={() => router.replace('/home')} />
          <IconCircle name="shield-checkmark" bg={colors.white} color={colors.ink} style={shadow} onPress={() => router.push('/safety')} />
        </View>
      </View>

      <View style={[styles.sheet, { paddingBottom: insets.bottom + 12 }]}>
        <View style={styles.grabber} />
        <View style={styles.head}>
          <View style={{ flex: 1 }}>
            <Text style={type.title}>{headline}</Text>
            <Text style={[type.caption, { marginTop: 2 }]}>{sub}</Text>
          </View>
          {pin && ['assigned', 'en_route', 'arrived'].includes(t.status) && (
            <View style={styles.pin}><Text style={styles.pinLabel}>PIN</Text><Text style={styles.pinVal}>{pin}</Text></View>
          )}
        </View>
        {waiting ? <Searching /> : t.status === 'in_progress' ? <ProgressBar p={t.progress} /> : null}

        <ScrollView style={{ maxHeight: 290 }} contentContainerStyle={{ paddingHorizontal: 20 }}>
          {d && (
            <>
              <View style={styles.driver}>
                <View>
                  <Avatar initials={d.initials} size={56} />
                  <View style={styles.rating}><Text style={styles.ratingText}>★ {d.rating.toFixed(2)}</Text></View>
                </View>
                <View style={{ flex: 1, marginLeft: 14 }}>
                  <Text style={type.heading}>{d.name}</Text>
                  <Text style={type.caption}>{d.years} years with Fast-Ride · {d.trips.toLocaleString()} rides</Text>
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <View style={styles.plate}><Text style={styles.plateText}>{d.plate}</Text></View>
                  <Text style={[type.caption, { marginTop: 4 }]}>{d.color} {d.vehicle}</Text>
                </View>
              </View>
              <View style={styles.actions}>
                <Action icon="chatbubble-ellipses" label="Message" badge={unread} onPress={() => router.push({ pathname: '/chat', params: { thread: `trip:${t.id}` } })} />
                <Action icon="call" label="Call" onPress={() => Linking.openURL(`tel:${d.phone}`)} />
                <Action icon="share-outline" label="Share trip" onPress={share} />
                <Action icon="shield-checkmark" label="Safety" onPress={() => router.push('/safety')} />
              </View>
            </>
          )}
          {!d && (
            <View style={{ alignItems: 'center', paddingVertical: 8 }}>
              <VehicleArt id={t.vehicleId} width={150} />
            </View>
          )}
          <Divider />
          <View style={styles.stop}>
            <View style={styles.dot} />
            <View style={{ flex: 1 }}><Text style={type.bodyStrong}>{t.pickup.name}</Text><Text style={type.caption}>{t.pickup.address}</Text></View>
          </View>
          {t.dropoff && (
            <View style={styles.stop}>
              <View style={styles.sq} />
              <View style={{ flex: 1 }}><Text style={type.bodyStrong}>{t.dropoff.name}</Text><Text style={type.caption}>{t.dropoff.address}</Text></View>
              {t.status !== 'in_progress' && <Text style={type.caption}>{money(t.total)}</Text>}
            </View>
          )}
          {t.flightNumber && (
            <View style={styles.stop}><Ionicons name="airplane" size={16} color={colors.text} style={{ width: 22 }} /><Text style={type.body}>Flight {t.flightNumber} · tracked</Text></View>
          )}
          {t.status === 'awaiting_payment' && <Button title={`Pay ${money(t.total)}`} icon="card" onPress={pay} loading={payBusy} style={{ marginTop: 12 }} />}
          {t.status === 'canceled' && <Button title="Back to home" onPress={() => router.replace('/home')} style={{ marginTop: 12 }} />}
          {['awaiting_payment', 'pending', 'assigned', 'en_route', 'arrived'].includes(t.status) && <Button title="Cancel ride" variant="secondary" onPress={confirmCancel} style={{ marginTop: 12 }} />}
        </ScrollView>
      </View>
    </View>
  );
}

function Action({ icon, label, onPress, badge }: { icon: IconName; label: string; onPress: () => void; badge?: number }) {
  return (
    <Pressable style={{ alignItems: 'center', flex: 1 }} onPress={onPress}>
      <View>
        <IconCircle name={icon} size={48} />
        {!!badge && <View style={styles.badge}><Text style={{ color: '#fff', fontSize: 11, fontWeight: '700' }}>{badge}</Text></View>}
      </View>
      <Text style={{ fontSize: 12, fontWeight: '600', marginTop: 6, color: colors.text }}>{label}</Text>
    </Pressable>
  );
}

function Searching() {
  const [x] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const a = Animated.loop(Animated.timing(x, { toValue: 1, duration: 1400, easing: Easing.inOut(Easing.ease), useNativeDriver: false }));
    a.start();
    return () => a.stop();
  }, []);
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.bar, { width: '35%', left: x.interpolate({ inputRange: [0, 1], outputRange: ['-35%', '100%'] }) }]} />
    </View>
  );
}
const ProgressBar = ({ p }: { p: number }) => (
  <View style={styles.track}><View style={[styles.bar, { width: `${Math.round(p * 100)}%` }]} /></View>
);

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, marginTop: -22, ...shadow },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginTop: 8 },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 20, paddingTop: 12, paddingBottom: 12 },
  pin: { backgroundColor: colors.ink, borderRadius: radius.sm, paddingHorizontal: 10, paddingVertical: 6, alignItems: 'center' },
  pinLabel: { color: colors.platinum, fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  pinVal: { color: colors.white, fontSize: 18, fontWeight: '800', letterSpacing: 2 },
  track: { height: 4, backgroundColor: colors.surfaceAlt, marginHorizontal: 20, borderRadius: 2, overflow: 'hidden', marginBottom: 8 },
  bar: { position: 'absolute', top: 0, bottom: 0, backgroundColor: colors.ink, borderRadius: 2 },
  driver: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  rating: { position: 'absolute', bottom: -6, alignSelf: 'center', backgroundColor: colors.white, borderRadius: 10, paddingHorizontal: 6, paddingVertical: 1, ...shadow },
  ratingText: { fontSize: 11, fontWeight: '700', color: colors.text },
  plate: { backgroundColor: colors.surface, borderRadius: 6, paddingHorizontal: 10, paddingVertical: 4 },
  plateText: { fontWeight: '800', fontSize: 16, letterSpacing: 1, color: colors.text },
  actions: { flexDirection: 'row', paddingVertical: 12 },
  badge: { position: 'absolute', top: -2, right: -2, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center' },
  stop: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, gap: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink, marginHorizontal: 6 },
  sq: { width: 10, height: 10, backgroundColor: colors.ink, marginHorizontal: 6 },
});
