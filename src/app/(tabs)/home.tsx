import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import RideMap from '../../components/map/RideMap';
import { Divider, IconCircle, ListItem, shadow } from '../../components/ui';
import { VehicleArt } from '../../components/VehicleArt';
import { DEFAULT_PICKUP, DFW_AIRPORT, Place } from '../../lib/places';
import { useDraft, useStore } from '../../lib/store';
import { colors, radius, type } from '../../lib/theme';

export default function Home() {
  const insets = useSafeAreaInsets();
  const { user, saved, tripList, activeTrip } = useStore();
  const { setDraft, resetDraft } = useDraft();
  const first = user?.name.split(' ')[0] ?? '';
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';

  const recent = tripList.filter((t) => t.dropoff && t.status === 'completed').map((t) => t.dropoff!).filter((p, i, a) => a.findIndex((x) => x.name === p.name) === i).slice(0, 2);

  const goTo = (dropoff: Place) => {
    resetDraft();
    setDraft({ dropoff, pickup: DEFAULT_PICKUP });
    router.push('/ride-options');
  };
  const openSearch = (schedule = false) => {
    resetDraft();
    router.push({ pathname: '/search', params: schedule ? { schedule: '1' } : {} });
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <View style={{ height: 300 }}>
        <RideMap pickup={DEFAULT_PICKUP.coord} ambientCars topInset={insets.top} />
        <View style={[styles.topBar, { top: insets.top + 8 }]}>
          <View style={styles.brandChip}><Text style={styles.brandText}>FAST-RIDE</Text></View>
          <IconCircle name="notifications-outline" bg={colors.white} style={shadow} onPress={() => router.push('/help')} />
        </View>
      </View>
      <ScrollView style={styles.sheet} contentContainerStyle={{ padding: 20, paddingBottom: 40 }} showsVerticalScrollIndicator={false}>
        <Text style={type.title}>{greet}{first ? `, ${first}` : ''}</Text>

        {activeTrip && (
          <Pressable style={styles.active} onPress={() => router.push({ pathname: '/trip-live', params: { id: activeTrip.id } })}>
            <View style={styles.pulse} />
            <View style={{ flex: 1 }}>
              <Text style={{ color: colors.white, fontWeight: '700' }}>{activeTrip.status === 'in_progress' ? 'On your way' : activeTrip.status === 'pending' ? 'Ride requested' : 'Ride in progress'}</Text>
              <Text style={{ color: '#BDB8B3', fontSize: 13 }}>{activeTrip.driver ? `${activeTrip.driver.name} · ${activeTrip.driver.plate}` : 'Assigning your chauffeur…'}</Text>
            </View>
            <Ionicons name="chevron-forward" color={colors.white} size={18} />
          </Pressable>
        )}

        <View style={styles.searchRow}>
          <Pressable style={styles.search} onPress={() => openSearch()} accessibilityRole="search">
            <Ionicons name="search" size={20} color={colors.text} />
            <Text style={styles.searchText}>Where to?</Text>
          </Pressable>
          <Pressable style={styles.later} onPress={() => openSearch(true)}>
            <Ionicons name="time" size={16} color={colors.text} />
            <Text style={{ fontWeight: '700', marginLeft: 6, color: colors.text }}>Later</Text>
          </Pressable>
        </View>

        {[...saved, ...recent].slice(0, 4).map((p, i) => (
          <View key={p.id + i}>
            <ListItem
              icon={p.kind === 'home' ? 'home' : p.kind === 'work' ? 'briefcase' : 'time'}
              title={p.name}
              subtitle={p.address}
              onPress={() => goTo(p)}
              chevron
            />
            <Divider inset={52} />
          </View>
        ))}

        <Text style={[type.heading, { marginTop: 22, marginBottom: 12 }]}>Suggestions</Text>
        <View style={styles.grid}>
          <Tile label="Ride" art="suburban" onPress={() => openSearch()} />
          <Tile label="Airport" icon="airplane" onPress={() => goTo(DFW_AIRPORT)} />
          <Tile label="Hourly" icon="hourglass" onPress={() => router.push('/hourly')} />
          <Tile label="Reserve" icon="calendar" onPress={() => openSearch(true)} />
        </View>

        <Pressable style={styles.promo} onPress={() => goTo(DFW_AIRPORT)}>
          <View style={{ flex: 1 }}>
            <Text style={styles.promoKicker}>FLAT AIRPORT RATES</Text>
            <Text style={styles.promoTitle}>Downtown Dallas → DFW{'\n'}$165, no surprises</Text>
            <Text style={styles.promoCta}>Book now  →</Text>
          </View>
          <VehicleArt id="escalade" width={130} light />
        </Pressable>
      </ScrollView>
    </View>
  );
}

function Tile({ label, icon, art, onPress }: { label: string; icon?: React.ComponentProps<typeof Ionicons>['name']; art?: 'suburban'; onPress: () => void }) {
  return (
    <Pressable style={styles.tile} onPress={onPress}>
      <View style={styles.tileArt}>{art ? <VehicleArt id={art} width={58} /> : <Ionicons name={icon!} size={26} color={colors.ink} />}</View>
      <Text style={styles.tileLabel}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  topBar: { position: 'absolute', left: 16, right: 16, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  brandChip: { backgroundColor: colors.ink, paddingHorizontal: 14, height: 36, borderRadius: radius.pill, justifyContent: 'center' },
  brandText: { color: colors.white, fontWeight: '800', letterSpacing: 2, fontSize: 13, fontFamily: 'Georgia' },
  sheet: { flex: 1, marginTop: -24, backgroundColor: colors.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  searchRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.pill, marginTop: 16, marginBottom: 6, paddingLeft: 18, paddingRight: 6, height: 56 },
  search: { flex: 1, flexDirection: 'row', alignItems: 'center', height: '100%' },
  searchText: { fontSize: 18, fontWeight: '700', marginLeft: 12, color: colors.text },
  later: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.white, borderRadius: radius.pill, paddingHorizontal: 14, height: 42 },
  grid: { flexDirection: 'row', gap: 10 },
  tile: { flex: 1, alignItems: 'center' },
  tileArt: { width: '100%', height: 64, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  tileLabel: { marginTop: 6, fontWeight: '600', fontSize: 13, color: colors.text },
  promo: { marginTop: 24, backgroundColor: colors.ink, borderRadius: radius.lg, padding: 18, flexDirection: 'row', alignItems: 'center', overflow: 'hidden' },
  promoKicker: { color: colors.platinum, fontSize: 11, fontWeight: '700', letterSpacing: 1.2 },
  promoTitle: { color: colors.white, fontSize: 18, fontWeight: '800', marginTop: 6, lineHeight: 23 },
  promoCta: { color: colors.white, marginTop: 10, fontWeight: '700' },
  active: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.ink, borderRadius: radius.md, padding: 14, marginTop: 14, gap: 12 },
  pulse: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#4ADE80' },
});
