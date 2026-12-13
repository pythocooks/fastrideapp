import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { Divider, Header, IconName, ListItem, Pill } from '../components/ui';
import { fmtDate, fmtTime } from '../lib/format';
import { useCurrentPlace } from '../lib/location';
import { Place } from '../lib/places';
import { useDraft, useStore } from '../lib/store';
import { colors, radius, type } from '../lib/theme';

const iconFor = (p: Place): IconName =>
  p.kind === 'airport' || p.kind === 'fbo' ? 'airplane' : p.kind === 'home' ? 'home' : p.kind === 'work' ? 'briefcase' : p.kind === 'hotel' ? 'bed' : p.kind === 'venue' ? 'star' : 'location';

export default function Search() {
  const params = useLocalSearchParams<{ schedule?: string; target?: string }>();
  const { draft, setDraft } = useDraft();
  const { saved, searchPlaces } = useStore();
  const here = useCurrentPlace();
  const [field, setField] = useState<'pickup' | 'dropoff'>(params.target === 'pickup' ? 'pickup' : 'dropoff');
  const [pickupText, setPickupText] = useState(draft.pickup.id === 'current' ? '' : draft.pickup.name);
  const [dropText, setDropText] = useState('');
  const [results, setResults] = useState<Place[]>([]);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { if (draft.pickup.id === 'current') setDraft({ pickup: here }); }, [here]);
  useEffect(() => { if (params.schedule && !draft.scheduledAt) router.push('/schedule'); }, []);

  const q = field === 'pickup' ? pickupText : dropText;
  useEffect(() => {
    const t = setTimeout(() => {
      searchPlaces(q).then((r) => { setResults(r); setError(null); }).catch((e) => setError(e.message));
    }, q ? 200 : 0);
    return () => clearTimeout(t);
  }, [q]);
  const savedMatches = q ? saved.filter((p) => (p.name + p.address).toLowerCase().includes(q.toLowerCase())) : [];
  const list = [...savedMatches, ...results];

  const choose = (p: Place) => {
    if (field === 'pickup') {
      setDraft({ pickup: p });
      setPickupText(p.name);
      setField('dropoff');
      return;
    }
    setDraft({ dropoff: p });
    if (params.target === 'pickup') router.back();
    else router.replace('/ride-options');
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title={draft.scheduledAt ? 'Reserve a ride' : 'Plan your ride'} />
      <View style={{ flexDirection: 'row', paddingHorizontal: 16, marginBottom: 12 }}>
        <Pill icon="time" label={draft.scheduledAt ? `${fmtDate(draft.scheduledAt)}, ${fmtTime(draft.scheduledAt)}` : 'Pickup now'} active onPress={() => router.push('/schedule')} />
        <Pill icon="person" label={draft.passengers > 1 ? `${draft.passengers} riders` : 'For me'} onPress={() => setDraft({ passengers: draft.passengers >= 6 ? 1 : draft.passengers + 1 })} />
      </View>
      <View style={styles.box}>
        <View style={styles.rail}>
          <View style={styles.dot} />
          <View style={styles.railLine} />
          <View style={styles.square} />
        </View>
        <View style={{ flex: 1 }}>
          <TextInput value={pickupText} onChangeText={setPickupText} onFocus={() => setField('pickup')} placeholder="Current location" placeholderTextColor={colors.text} style={[styles.input, field === 'pickup' && styles.inputActive]} />
          <TextInput value={dropText} onChangeText={setDropText} onFocus={() => setField('dropoff')} autoFocus={params.target !== 'pickup'} placeholder="Where to?" placeholderTextColor={colors.textFaint} style={[styles.input, { marginTop: 8 }, field === 'dropoff' && styles.inputActive]} />
        </View>
        <Pressable style={styles.swap} onPress={() => router.push('/hourly')} accessibilityLabel="Book hourly instead">
          <Ionicons name="hourglass-outline" size={20} color={colors.text} />
        </Pressable>
      </View>

      <FlatList
        data={list}
        keyExtractor={(p, i) => p.id + i}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}
        ListHeaderComponent={!q ? (
          <View>
            {field === 'pickup' && (
              <>
                <ListItem icon="navigate" title="Use current location" subtitle={here.address} onPress={() => { setDraft({ pickup: here }); setPickupText(''); setField('dropoff'); }} />
                <Divider inset={52} />
              </>
            )}
            {saved.map((p) => (
              <View key={p.id}>
                <ListItem icon={iconFor(p)} title={p.name} subtitle={p.address} onPress={() => choose(p)} />
                <Divider inset={52} />
              </View>
            ))}
            <Text style={[type.micro, { marginTop: 18, marginBottom: 4 }]}>POPULAR IN DALLAS–FORT WORTH</Text>
          </View>
        ) : undefined}
        renderItem={({ item }) => (
          <>
            <ListItem icon={iconFor(item)} title={item.name} subtitle={item.address} onPress={() => choose(item)} />
            <Divider inset={52} />
          </>
        )}
        ListEmptyComponent={<Text style={[type.caption, { marginTop: 20 }]}>{error ?? 'No matches in the Fast-Ride service area. For trips outside DFW, contact us for a nationwide quote.'}</Text>}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  box: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 8, alignItems: 'center' },
  rail: { width: 24, alignItems: 'center', marginRight: 8 },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.ink },
  railLine: { width: 2, height: 38, backgroundColor: colors.ink, marginVertical: 4 },
  square: { width: 10, height: 10, backgroundColor: colors.ink },
  input: { height: 46, borderRadius: radius.sm, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.text, borderWidth: 1.5, borderColor: 'transparent' },
  inputActive: { borderColor: colors.ink, backgroundColor: colors.white },
  swap: { width: 40, height: 40, borderRadius: 20, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', marginLeft: 8 },
});
