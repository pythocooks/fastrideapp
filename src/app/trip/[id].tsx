import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RideMap from '../../components/map/RideMap';
import { Avatar, Button, Divider, Header, ListItem } from '../../components/ui';
import { VehicleArt } from '../../components/VehicleArt';
import { fmtDate, fmtTime, statusLabel } from '../../lib/format';
import { money } from '../../lib/pricing';
import { isLive, useDraft, useStore } from '../../lib/store';
import { brand, colors, radius, type } from '../../lib/theme';

export default function TripDetail() {
  const insets = useSafeAreaInsets();
  const { id, booked } = useLocalSearchParams<{ id: string; booked?: string }>();
  const { trips, cancelTrip, getTrip, vehicleById, payAgain, openPayment } = useStore();
  const { resetDraft, setDraft } = useDraft();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const t = trips[id];
  useEffect(() => { getTrip(id).catch(() => {}); }, [id]);
  if (!t) return null;
  const v = vehicleById(t.vehicleId);
  const when = t.scheduledAt ?? t.createdAt;
  const upcoming = ['pending', 'assigned', 'awaiting_payment'].includes(t.status);
  const pay = async () => {
    setBusy(true); setError(null);
    try { const r = await payAgain(t.id); await openPayment(r.payUrl, t.id, 'fare'); } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };
  const cancel = async () => {
    setBusy(true);
    try { await cancelTrip(t.id); back(); } catch (e: any) { setError(e.message); setBusy(false); }
  };
  const total = t.total + (t.tip ?? 0);
  const back = () => router.replace('/activity');

  const rebook = () => { resetDraft(); setDraft({ pickup: t.pickup, dropoff: t.dropoff ?? null }); router.push(t.kind === 'hourly' ? { pathname: '/hourly', params: { vehicle: t.vehicleId } } : '/ride-options'); };
  const emailReceipt = () => Share.share({ message: `${brand.name} receipt — ${fmtDate(when)}\n${t.pickup.name} → ${t.dropoff?.name ?? `${t.hours} hr ${v.name}`}\nTotal ${money(total, true)}` });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={t.status === 'awaiting_payment' ? 'Complete payment' : booked ? 'Reservation received' : upcoming ? 'Upcoming ride' : 'Trip details'} onBack={booked ? () => router.replace('/home') : back} />
      <ScrollView contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}>
        {t.status === 'awaiting_payment' && (
          <View style={[styles.confirm, { backgroundColor: '#FFF4E0' }]}>
            <Ionicons name="card" size={22} color={colors.text} />
            <Text style={[type.body, { flex: 1, marginLeft: 10 }]}>Your ride is held for one hour. Pay to send it to dispatch.</Text>
          </View>
        )}
        {booked && t.status !== 'awaiting_payment' && (
          <View style={styles.confirm}>
            <Ionicons name="checkmark-circle" size={24} color={colors.success} />
            <Text style={[type.body, { flex: 1, marginLeft: 10 }]}>Paid and sent to dispatch. We’ll notify you when your chauffeur is assigned, and again when they’re on the way.</Text>
          </View>
        )}
        {t.dropoff ? (
          <View style={styles.map}><RideMap pickup={t.pickup.coord} dropoff={t.dropoff.coord} route={t.route} /></View>
        ) : (
          <View style={[styles.map, { alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface }]}><VehicleArt id={t.vehicleId} width={220} /></View>
        )}
        <View style={{ paddingHorizontal: 20 }}>
          <Text style={[type.title, { marginTop: 16 }]}>{t.kind === 'hourly' ? `${t.hours}-hour ${v.name}` : `${v.name} to ${t.dropoff?.name}`}</Text>
          <Text style={type.caption}>{fmtDate(when)} · {fmtTime(when)} · {statusLabel[t.status]}</Text>

          <View style={styles.route}>
            <View style={styles.row}><View style={styles.dot} /><View style={{ flex: 1 }}><Text style={type.bodyStrong}>{t.pickup.name}</Text><Text style={type.caption}>{t.pickup.address}</Text></View></View>
            {t.dropoff && <View style={styles.row}><View style={styles.sq} /><View style={{ flex: 1 }}><Text style={type.bodyStrong}>{t.dropoff.name}</Text><Text style={type.caption}>{t.dropoff.address}</Text></View></View>}
          </View>

          {t.driver && (
            <>
              <Divider />
              <View style={[styles.row, { paddingVertical: 14 }]}>
                <Avatar initials={t.driver.initials} size={44} />
                <View style={{ flex: 1 }}>
                  <Text style={type.bodyStrong}>{t.driver.name}</Text>
                  <Text style={type.caption}>{t.driver.color} {t.driver.vehicle} · {t.driver.plate}</Text>
                </View>
                {t.rating ? <Text style={type.bodyStrong}>{'★'.repeat(t.rating)}</Text> : null}
              </View>
            </>
          )}

          <Divider />
          <Text style={[type.heading, { marginTop: 16, marginBottom: 6 }]}>{t.status === 'completed' ? 'Receipt' : 'Fare'}</Text>
          {t.lines.map((l) => (
            <View key={l.label} style={styles.line}><Text style={type.body}>{l.label}</Text><Text style={type.body}>{money(l.amount, true)}</Text></View>
          ))}
          {!!t.tip && <View style={styles.line}><Text style={type.body}>Tip</Text><Text style={type.body}>{money(t.tip, true)}</Text></View>}
          <View style={[styles.line, { marginTop: 6 }]}><Text style={type.heading}>Total</Text><Text style={type.heading}>{money(total, true)}</Text></View>
          <View style={[styles.row, { marginTop: 8 }]}>
            <Ionicons name={t.paymentMethod === 'business' ? 'briefcase-outline' : 'card-outline'} size={16} color={colors.textMuted} />
            <Text style={type.caption}>{t.paymentMethod === 'business' ? 'Business account' : t.paid ? 'Paid by card / Apple Pay' : t.status === 'canceled' ? 'Not charged' : 'Not paid yet'}{t.promoCode ? ` · ${t.promoCode}` : ''}</Text>
          </View>
          {t.pin && isLive(t) && <ListItem icon="keypad" title={`Ride PIN ${t.pin}`} subtitle="Tell your chauffeur this PIN when you get in" />}
          {t.flightNumber && <ListItem icon="airplane" title={`Flight ${t.flightNumber}`} subtitle="Your chauffeur monitors this flight" />}
          {t.notes && <ListItem icon="document-text-outline" title="Notes" subtitle={t.notes} />}

          <View style={{ gap: 10, marginTop: 20 }}>
            {t.status === 'completed' && <Button title="Email receipt" variant="secondary" icon="mail-outline" onPress={emailReceipt} />}
            {(t.status === 'completed' || t.status === 'canceled') && <Button title="Book this ride again" icon="refresh" onPress={rebook} />}
            {error && <Text style={{ color: colors.danger, textAlign: 'center' }}>{error}</Text>}
            {t.status === 'awaiting_payment' && <Button title={`Pay ${money(t.total)}`} icon="card" onPress={pay} loading={busy} />}
            {isLive(t) && t.status !== 'awaiting_payment' && <Button title="Track ride" icon="navigate" onPress={() => router.push({ pathname: '/trip-live', params: { id: t.id } })} />}
            {upcoming && <Button title={t.status === 'awaiting_payment' ? 'Discard request' : 'Cancel reservation'} variant="danger" onPress={cancel} loading={busy} />}
            <Button title="Get help with this trip" variant="ghost" icon="help-buoy-outline" onPress={() => router.push('/help')} />
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  confirm: { flexDirection: 'row', alignItems: 'center', backgroundColor: '#E8F5EC', marginHorizontal: 16, padding: 14, borderRadius: radius.md, marginBottom: 12 },
  map: { height: 190, marginHorizontal: 16, borderRadius: radius.lg, overflow: 'hidden' },
  route: { marginVertical: 14, gap: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink, marginHorizontal: 4 },
  sq: { width: 10, height: 10, backgroundColor: colors.ink, marginHorizontal: 4 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4 },
});
