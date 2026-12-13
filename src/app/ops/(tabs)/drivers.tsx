import { router } from 'expo-router';
import React from 'react';
import { Linking, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, IconCircle } from '../../../components/ui';
import { initialsOf } from '../../../lib/format';
import { OpsDriver, useStore } from '../../../lib/store';
import { colors, radius, type } from '../../../lib/theme';

const STATE: Record<OpsDriver['state'], [string, string]> = { available: ['Available', colors.success], on_trip: ['On a ride', '#3B47B5'], offline: ['Offline', colors.textFaint] };

export default function OpsDrivers() {
  const insets = useSafeAreaInsets();
  const { drivers, trips } = useStore();
  const order = { available: 0, on_trip: 1, offline: 2 };
  const list = Object.values(drivers).sort((a, b) => order[a.state] - order[b.state] || a.name.localeCompare(b.name));
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 30 }}>
      <Text style={type.display}>Chauffeurs</Text>
      <Text style={[type.caption, { marginBottom: 14 }]}>{list.filter((d) => d.online).length} of {list.length} online</Text>
      {list.map((d) => {
        const [label, color] = STATE[d.state];
        const cur = d.currentTripId ? trips[d.currentTripId] : undefined;
        return (
          <View key={d.id} style={styles.card}>
            <View>
              <Avatar initials={initialsOf(d.name)} size={46} />
              <View style={[styles.led, { backgroundColor: color }]} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={type.bodyStrong}>{d.name}{d.simulated ? ' · sim' : ''}</Text>
              <Text style={type.caption} numberOfLines={1}>{d.color} {d.vehicle} · {d.plate}</Text>
              <Text style={[styles.state, { color }]} numberOfLines={1}>
                {label}{cur ? ` · ${cur.pickup.name}${cur.dropoff ? ` → ${cur.dropoff.name}` : ''}` : ''}{d.assignedCount ? ` · ${d.assignedCount} upcoming` : ''}
              </Text>
            </View>
            <IconCircle name="chatbubble" size={36} onPress={() => router.push({ pathname: '/chat', params: { thread: `ops:${d.id}` } })} />
            <IconCircle name="call" size={36} onPress={() => Linking.openURL(`tel:${d.phone}`)} />
          </View>
        );
      })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  card: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 12, borderRadius: radius.lg, backgroundColor: colors.white, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, marginBottom: 10 },
  led: { position: 'absolute', right: -1, bottom: -1, width: 14, height: 14, borderRadius: 7, borderWidth: 2, borderColor: colors.white },
  state: { fontSize: 12, fontWeight: '700', marginTop: 2 },
});
