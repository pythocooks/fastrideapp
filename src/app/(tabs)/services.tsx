import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { VehicleArt } from '../../components/VehicleArt';
import { DFW_AIRPORT } from '../../lib/places';
import { money } from '../../lib/pricing';
import { useDraft, useStore } from '../../lib/store';
import { brand, colors, radius, type } from '../../lib/theme';

type Svc = { title: string; sub: string; icon: React.ComponentProps<typeof Ionicons>['name']; onPress: () => void };

export default function Services() {
  const insets = useSafeAreaInsets();
  const { resetDraft, setDraft } = useDraft();
  const { vehicles } = useStore();
  const ride = (params: Record<string, string> = {}) => { resetDraft(); router.push({ pathname: '/search', params }); };
  const services: Svc[] = [
    { title: 'Ride', sub: 'Point-to-point chauffeur', icon: 'navigate', onPress: () => ride() },
    { title: 'Airport', sub: 'DFW, Love Field & FBOs', icon: 'airplane', onPress: () => { resetDraft(); setDraft({ dropoff: DFW_AIRPORT }); router.push('/ride-options'); } },
    { title: 'Reserve', sub: 'Schedule pickups in advance', icon: 'calendar', onPress: () => ride({ schedule: '1' }) },
    { title: 'Hourly', sub: 'Chauffeur by the hour', icon: 'hourglass', onPress: () => router.push('/hourly') },
    { title: 'Events', sub: 'Weddings, proms, concerts', icon: 'sparkles', onPress: () => router.push({ pathname: '/hourly', params: { vehicle: 'escalade' } }) },
    { title: 'Corporate', sub: 'Business accounts & invoicing', icon: 'briefcase', onPress: () => router.push('/wallet') },
    { title: 'Escalade', sub: 'Top-tier luxury SUV', icon: 'diamond', onPress: () => router.push({ pathname: '/hourly', params: { vehicle: 'escalade' } }) },
    { title: 'Nationwide', sub: 'Worldwide via partners', icon: 'globe', onPress: () => Linking.openURL(`mailto:${brand.email}?subject=Nationwide%20quote`) },
  ];
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 40 }}>
      <Text style={type.display}>Services</Text>
      <Text style={[type.caption, { marginTop: 4 }]}>Fast, reliable and professional — across Dallas–Fort Worth.</Text>
      <View style={styles.grid}>
        {services.map((s) => (
          <Pressable key={s.title} style={styles.card} onPress={s.onPress}>
            <Ionicons name={s.icon} size={26} color={colors.ink} />
            <Text style={styles.title}>{s.title}</Text>
            <Text style={styles.sub}>{s.sub}</Text>
          </Pressable>
        ))}
      </View>

      <Text style={[type.heading, { marginTop: 28, marginBottom: 4 }]}>The fleet · black SUVs</Text>
      <Text style={type.caption}>Published hourly rates. 20% chauffeur gratuity applies to hourly service.</Text>
      {vehicles.map((v) => (
        <Pressable key={v.id} style={styles.fleet} onPress={() => router.push({ pathname: '/hourly', params: { vehicle: v.id } })}>
          <View style={styles.fleetArt}><VehicleArt id={v.id} width={92} /></View>
          <View style={{ flex: 1 }}>
            <Text style={type.bodyStrong}>{v.name}</Text>
            <Text style={type.caption}>{v.model}</Text>
            <Text style={[type.caption, { marginTop: 2 }]}><Ionicons name="person" size={11} /> {v.seats} · {v.hourlyMinimum} hr minimum</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={type.bodyStrong}>{money(v.hourlyRate)}</Text>
            <Text style={type.caption}>per hour</Text>
          </View>
        </Pressable>
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12, marginTop: 20 },
  card: { width: '47.8%', backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16, minHeight: 116 },
  title: { fontSize: 16, fontWeight: '700', marginTop: 12, color: colors.text },
  sub: { fontSize: 12.5, color: colors.textMuted, marginTop: 2 },
  fleet: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border, gap: 12 },
  fleetArt: { width: 100, height: 56, backgroundColor: colors.surface, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
});
