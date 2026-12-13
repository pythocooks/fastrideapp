import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Pill } from '../../components/ui';
import { VehicleArt } from '../../components/VehicleArt';
import { money } from '../../lib/pricing';
import { Trip, useStore } from '../../lib/store';
import { colors, radius, type } from '../../lib/theme';
import { fmtDate, fmtTime, useNow } from '../../lib/format';


export default function Activity() {
  const insets = useSafeAreaInsets();
  const { tripList } = useStore();
  const [tab, setTab] = useState<'past' | 'upcoming'>('past');
  const now = useNow(60000);
  const upcoming = tripList.filter((t) => ['pending', 'assigned'].includes(t.status) && t.scheduledAt && t.scheduledAt > now).reverse();
  const past = tripList.filter((t) => t.status === 'completed' || t.status === 'canceled').sort((a, b) => (b.scheduledAt ?? b.createdAt) - (a.scheduledAt ?? a.createdAt));
  const list = tab === 'past' ? past : upcoming;

  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 40 }}>
      <Text style={type.display}>Activity</Text>
      <View style={{ flexDirection: 'row', marginTop: 16, marginBottom: 8 }}>
        <Pill label="Past" active={tab === 'past'} onPress={() => setTab('past')} />
        <Pill label={`Upcoming${upcoming.length ? ` (${upcoming.length})` : ''}`} active={tab === 'upcoming'} onPress={() => setTab('upcoming')} />
      </View>
      {list.length === 0 && (
        <View style={styles.empty}>
          <Ionicons name={tab === 'past' ? 'receipt-outline' : 'calendar-outline'} size={40} color={colors.textFaint} />
          <Text style={[type.bodyStrong, { marginTop: 12 }]}>{tab === 'past' ? 'No rides yet' : 'No upcoming reservations'}</Text>
          <Text style={[type.caption, { textAlign: 'center', marginTop: 4 }]}>{tab === 'past' ? 'Your completed rides and receipts appear here.' : 'Reserve a ride ahead of time and it will show up here.'}</Text>
        </View>
      )}
      {list.map((t) => <TripRow key={t.id} t={t} />)}
    </ScrollView>
  );
}

function TripRow({ t }: { t: Trip }) {
  const { vehicleById } = useStore();
  const v = vehicleById(t.vehicleId);
  const when = t.scheduledAt ?? t.createdAt;
  return (
    <Pressable style={styles.row} onPress={() => router.push({ pathname: '/trip/[id]', params: { id: t.id } })}>
      <View style={styles.art}><VehicleArt id={t.vehicleId} width={64} /></View>
      <View style={{ flex: 1 }}>
        <Text style={type.bodyStrong} numberOfLines={1}>{t.kind === 'hourly' ? `${t.hours} hr ${v.name}` : t.dropoff?.name}</Text>
        <Text style={type.caption}>{fmtDate(when)} · {fmtTime(when)}</Text>
        <Text style={[type.caption, t.status === 'canceled' && { color: colors.danger }]}>
          {t.status === 'canceled' ? 'Canceled' : t.status === 'pending' ? 'Reserved · assigning chauffeur' : t.status === 'assigned' ? `Reserved · ${t.driver?.name ?? ''}` : money(t.total + (t.tip ?? 0), true)}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  art: { width: 76, height: 52, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  empty: { alignItems: 'center', paddingVertical: 60, paddingHorizontal: 30 },
});
