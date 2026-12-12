import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RideMap from '../components/map/RideMap';
import { Button, IconCircle, shadow } from '../components/ui';
import { VehicleArt } from '../components/VehicleArt';
import { fmtDate, fmtTime, paymentIcon } from '../lib/format';
import { PRICING, TRANSFER_VEHICLES, VehicleId, money, quoteTransfer } from '../lib/pricing';
import { useDraft, useStore } from '../lib/store';
import { colors, radius, type } from '../lib/theme';


export default function RideOptions() {
  const insets = useSafeAreaInsets();
  const { draft, setDraft } = useDraft();
  const { payments, defaultPaymentId, promo, requestTrip } = useStore();
  const [selected, setSelected] = useState<VehicleId>('suburban');
  const [showBreakdown, setShowBreakdown] = useState(false);
  const dropoff = draft.dropoff;
  const quotes = useMemo(() => (dropoff ? TRANSFER_VEHICLES.map((v) => quoteTransfer(v, draft.pickup, dropoff, promo?.pct ?? 0)) : []), [draft.pickup, dropoff, promo]);
  if (!dropoff) return null;
  const q = quotes.find((x) => x.vehicle.id === selected)!;
  const pay = payments.find((p) => p.id === defaultPaymentId) ?? payments[0];
  const isAirport = dropoff.kind === 'airport' || dropoff.kind === 'fbo' || draft.pickup.kind === 'airport' || draft.pickup.kind === 'fbo';
  const pickupIsAirport = draft.pickup.kind === 'airport' || draft.pickup.kind === 'fbo';
  const eta = (i: number) => 3 + i * 2;
  const arrive = (i: number) => (draft.scheduledAt ?? Date.now() + eta(i) * 60000) + q.minutes * 60000;
  const sheetH = 440;

  const confirm = () => {
    const trip = requestTrip({
      kind: 'transfer', pickup: draft.pickup, dropoff, vehicleId: selected, total: q.total, lines: q.lines,
      passengers: draft.passengers, flightNumber: draft.flightNumber || undefined, notes: draft.notes || undefined,
      paymentId: pay.id, scheduledAt: draft.scheduledAt ?? undefined, miles: q.miles, minutes: q.minutes,
    });
    if (trip.scheduledAt) router.replace({ pathname: '/trip/[id]', params: { id: trip.id, booked: '1' } });
    else router.replace('/trip-live');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ flex: 1 }}>
        <RideMap pickup={draft.pickup.coord} dropoff={dropoff.coord} topInset={insets.top + 52} />
        <View style={[styles.top, { top: insets.top + 8 }]}>
          <IconCircle name="arrow-back" bg={colors.white} style={shadow} onPress={() => router.back()} />
          <Pressable style={[styles.routeChip, shadow]} onPress={() => router.push('/search')}>
            <Text numberOfLines={1} style={styles.routeText}>{draft.pickup.name}</Text>
            <Ionicons name="arrow-forward" size={14} color={colors.textMuted} style={{ marginHorizontal: 6 }} />
            <Text numberOfLines={1} style={[styles.routeText, { flexShrink: 1 }]}>{dropoff.name}</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.sheet, { height: sheetH + insets.bottom }]}>
        <View style={styles.grabber} />
        <View style={styles.sheetHead}>
          <Text style={type.heading}>{draft.scheduledAt ? `Reserve for ${fmtDate(draft.scheduledAt)}, ${fmtTime(draft.scheduledAt)}` : 'Choose a ride'}</Text>
          <Text style={type.caption}>{q.miles} mi · about {q.minutes} min</Text>
        </View>
        <ScrollView contentContainerStyle={{ paddingHorizontal: 12, paddingBottom: 8 }}>
          {quotes.map((x, i) => {
            const on = x.vehicle.id === selected;
            return (
              <Pressable key={x.vehicle.id} onPress={() => (on ? setShowBreakdown((s) => !s) : setSelected(x.vehicle.id))} style={[styles.opt, on && styles.optOn]}>
                <VehicleArt id={x.vehicle.id} width={78} />
                <View style={{ flex: 1, marginLeft: 10 }}>
                  <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Text style={type.heading}>{x.vehicle.name}</Text>
                    <Ionicons name="person" size={12} color={colors.textMuted} />
                    <Text style={type.caption}>{x.vehicle.seats}</Text>
                  </View>
                  <Text style={type.caption}>{draft.scheduledAt ? x.vehicle.model : `${eta(i)} min away · Drop-off ${fmtTime(arrive(i))}`}</Text>
                  {on && <Text style={[type.caption, { color: colors.text }]}>{x.vehicle.blurb}</Text>}
                </View>
                <View style={{ alignItems: 'flex-end' }}>
                  <Text style={styles.price}>{money(x.total)}</Text>
                  {x.flatRate && <Text style={styles.flat}>FLAT RATE</Text>}
                </View>
              </Pressable>
            );
          })}
          {showBreakdown && (
            <View style={styles.breakdown}>
              {q.lines.map((l) => (
                <View key={l.label} style={styles.line}><Text style={type.caption}>{l.label}</Text><Text style={type.caption}>{money(l.amount, true)}</Text></View>
              ))}
              <View style={styles.line}><Text style={type.bodyStrong}>Estimated total</Text><Text style={type.bodyStrong}>{money(q.total, true)}</Text></View>
              <Text style={[type.caption, { fontSize: 12, marginTop: 4 }]}>{PRICING.notes} Tip is optional and added after your ride.</Text>
            </View>
          )}
          {isAirport && (
            <View style={styles.flight}>
              <Ionicons name="airplane" size={18} color={colors.text} />
              <TextInput
                value={draft.flightNumber}
                onChangeText={(t) => setDraft({ flightNumber: t.toUpperCase() })}
                placeholder={pickupIsAirport ? 'Arriving flight # (we track delays)' : 'Flight # (optional)'}
                placeholderTextColor={colors.textFaint}
                style={styles.flightInput}
                autoCapitalize="characters"
              />
            </View>
          )}
        </ScrollView>
        <View style={[styles.footer, { paddingBottom: insets.bottom + 10 }]}>
          <View style={styles.payRow}>
            <Pressable style={styles.payBtn} onPress={() => router.push('/payment')}>
              <Ionicons name={paymentIcon(pay.kind)} size={18} color={colors.text} />
              <Text style={styles.payText}>{pay.label}{pay.kind === 'card' ? ` ${pay.detail}` : ''}</Text>
              <Ionicons name="chevron-down" size={14} color={colors.textMuted} />
            </Pressable>
            <Pressable style={styles.payBtn} onPress={() => router.push('/wallet')}>
              <Ionicons name="pricetag" size={16} color={promo ? colors.success : colors.text} />
              <Text style={[styles.payText, promo && { color: colors.success }]}>{promo ? `${promo.code} applied` : 'Promo'}</Text>
            </Pressable>
            <IconCircle name="calendar-outline" size={38} onPress={() => router.push('/schedule')} />
          </View>
          <Button title={`${draft.scheduledAt ? 'Reserve' : 'Request'} ${q.vehicle.name} · ${money(q.total)}`} onPress={confirm} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', alignItems: 'center', gap: 10 },
  routeChip: { flex: 1, flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderRadius: radius.pill, height: 40, paddingHorizontal: 14 },
  routeText: { fontWeight: '600', fontSize: 13.5, color: colors.text, maxWidth: '45%' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 22, borderTopRightRadius: 22, marginTop: -22, ...shadow },
  grabber: { alignSelf: 'center', width: 40, height: 5, borderRadius: 3, backgroundColor: colors.border, marginTop: 8 },
  sheetHead: { alignItems: 'center', paddingVertical: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, marginBottom: 6 },
  opt: { flexDirection: 'row', alignItems: 'center', padding: 10, borderRadius: radius.md, borderWidth: 2, borderColor: 'transparent', marginBottom: 4 },
  optOn: { borderColor: colors.ink, backgroundColor: colors.white },
  price: { fontSize: 17, fontWeight: '800', color: colors.text },
  flat: { fontSize: 10, fontWeight: '800', color: colors.success, letterSpacing: 0.6, marginTop: 2 },
  breakdown: { backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, marginHorizontal: 4, marginBottom: 8 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  flight: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 12, marginHorizontal: 4, marginTop: 4, height: 46, gap: 10 },
  flightInput: { flex: 1, fontSize: 15, color: colors.text, height: '100%' },
  footer: { paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  payRow: { flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 },
  payBtn: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: radius.pill, paddingHorizontal: 12, height: 38 },
  payText: { fontWeight: '600', fontSize: 13.5, color: colors.text },
});
