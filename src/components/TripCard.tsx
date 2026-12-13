import { Ionicons } from '@expo/vector-icons';
import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { fmtDate, fmtTime, statusLabel } from '../lib/format';
import { money } from '../lib/pricing';
import { Trip, useStore } from '../lib/store';
import { colors, radius, type } from '../lib/theme';

const TONE: Record<string, [string, string]> = {
  awaiting_payment: ['#FFF4E0', '#8A5A00'],
  pending: ['#FDECEC', colors.danger],
  assigned: ['#EEF0FF', '#3B47B5'],
  en_route: ['#E8F5EC', colors.success],
  arrived: ['#E8F5EC', colors.success],
  in_progress: [colors.ink, colors.white],
  completed: [colors.surface, colors.textMuted],
  canceled: [colors.surface, colors.textMuted],
};

export function StatusChip({ status }: { status: string }) {
  const [bg, fg] = TONE[status] ?? [colors.surface, colors.text];
  return <View style={[styles.chip, { backgroundColor: bg }]}><Text style={[styles.chipText, { color: fg }]}>{statusLabel[status] ?? status}</Text></View>;
}

/** Compact ride row used by the chauffeur and ops lists. */
export function TripCard({ trip: t, onPress, showRider, showDriver, showFare = true }: { trip: Trip; onPress?: () => void; showRider?: boolean; showDriver?: boolean; showFare?: boolean }) {
  const { vehicleById } = useStore();
  const when = t.scheduledAt ?? t.requestedAt ?? t.createdAt;
  const v = vehicleById(t.vehicleId);
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && { opacity: 0.85 }]}>
      <View style={styles.top}>
        <Text style={type.bodyStrong}>{t.scheduledAt ? `${fmtDate(when)} · ${fmtTime(when)}` : `ASAP · ${fmtTime(when)}`}</Text>
        <StatusChip status={t.status} />
      </View>
      <View style={styles.leg}><View style={styles.dot} /><Text style={styles.place} numberOfLines={1}>{t.pickup.name}</Text></View>
      <View style={styles.leg}><View style={styles.sq} /><Text style={styles.place} numberOfLines={1}>{t.dropoff ? t.dropoff.name : `As directed · ${t.hours} hr`}</Text></View>
      <View style={styles.meta}>
        <Ionicons name="car-sport" size={14} color={colors.textMuted} />
        <Text style={styles.metaText}>{v.name} · {t.passengers} pax</Text>
        <View style={{ flex: 1 }} />
        {showFare && <Text style={type.bodyStrong}>{money(t.total)}</Text>}
      </View>
      {(showRider || showDriver) && (
        <View style={styles.meta}>
          {showRider && t.rider && <><Ionicons name="person" size={13} color={colors.textMuted} /><Text style={[styles.metaText, { flex: 1 }]} numberOfLines={1}>{t.rider.name}</Text></>}
          {showDriver && <><Ionicons name="id-card" size={13} color={t.driver ? colors.textMuted : colors.danger} /><Text style={[styles.metaText, { flex: 1 }, !t.driver && { color: colors.danger, fontWeight: '700' }]} numberOfLines={1}>{t.driver ? t.driver.fullName ?? t.driver.name : 'Unassigned'}</Text></>}
        </View>
      )}
      {t.flightNumber && <Text style={[type.caption, { marginTop: 4 }]}>✈︎ {t.flightNumber}</Text>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 14, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, marginBottom: 10 },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 },
  chip: { paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6 },
  chipText: { fontSize: 11, fontWeight: '800', letterSpacing: 0.3 },
  leg: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 2 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.ink },
  sq: { width: 8, height: 8, backgroundColor: colors.ink },
  place: { flex: 1, fontSize: 15, color: colors.text },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 8 },
  metaText: { fontSize: 13, color: colors.textMuted, flexShrink: 1 },
});
