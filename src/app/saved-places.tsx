import { Ionicons } from '@expo/vector-icons';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { Divider, Header, ListItem, SectionTitle } from '../components/ui';
import { Place } from '../lib/places';
import { useStore } from '../lib/store';
import { colors, type } from '../lib/theme';

export default function SavedPlaces() {
  const { saved, savePlace, removePlace, searchPlaces } = useStore();
  const [showAll, setShowAll] = useState(false);
  const [places, setPlaces] = useState<Place[]>([]);
  useEffect(() => { searchPlaces('').then(setPlaces).catch(() => {}); }, []);
  const suggestions = places.filter((p) => !saved.some((s) => s.name === p.name));
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Saved places" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        {saved.map((p) => (
          <View key={p.id}>
            <ListItem
              icon={p.kind === 'home' ? 'home' : p.kind === 'work' ? 'briefcase' : 'bookmark'}
              title={p.name}
              subtitle={p.address}
              right={<Pressable onPress={() => removePlace(p.id)} hitSlop={10}><Ionicons name="trash-outline" size={20} color={colors.textMuted} /></Pressable>}
            />
            <Divider inset={52} />
          </View>
        ))}
        <SectionTitle>Add a favorite</SectionTitle>
        <Text style={[type.caption, { marginBottom: 4 }]}>Tap a place to save it for one-tap booking.</Text>
        {(showAll ? suggestions : suggestions.slice(0, 6)).map((p) => (
          <View key={p.id}>
            <ListItem icon="add-circle-outline" title={p.name} subtitle={p.address} onPress={() => savePlace({ ...p, kind: 'saved' }).catch(() => {})} />
            <Divider inset={52} />
          </View>
        ))}
        {!showAll && suggestions.length > 6 && <Pressable onPress={() => setShowAll(true)}><Text style={{ fontWeight: '700', marginTop: 12, color: colors.text }}>Show more</Text></Pressable>}
      </ScrollView>
    </View>
  );
}
