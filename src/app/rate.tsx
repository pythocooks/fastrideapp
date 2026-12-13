import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar, Button, Pill } from '../components/ui';
import { money } from '../lib/pricing';
import { useStore } from '../lib/store';
import { colors, radius, type } from '../lib/theme';

const TAGS = ['Professional', 'Smooth driving', 'Spotless vehicle', 'On time', 'Great conversation', 'Helped with bags'];

export default function Rate() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { trips, rateTrip, openPayment } = useStore();
  const t = trips[id];
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [stars, setStars] = useState(5);
  const [tip, setTip] = useState<number | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [custom, setCustom] = useState('');
  if (!t || !t.driver) return null;
  const tipOpts = [0.15, 0.2, 0.25].map((p) => Math.round(t.total * p));
  const tipAmt = tip === -1 ? Number(custom) || 0 : tip ?? 0;

  const done = async () => {
    setBusy(true); setError(null);
    try {
      const r = await rateTrip(t.id, stars, tipAmt, tags);
      router.replace({ pathname: '/trip/[id]', params: { id: t.id } });
      if (r.payUrl) await openPayment(r.payUrl, t.id, 'tip');
    } catch (e: any) { setError(e.message); setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <ScrollView contentContainerStyle={{ paddingTop: insets.top + 24, paddingHorizontal: 24, paddingBottom: 24, alignItems: 'center' }}>
        <View style={styles.check}><Ionicons name="checkmark" size={28} color={colors.white} /></View>
        <Text style={[type.caption, { marginTop: 10 }]}>You’ve arrived at {t.dropoff?.name}</Text>
        <Text style={[type.title, { marginTop: 4 }]}>{money(t.total, true)}</Text>
        <View style={{ marginTop: 28 }}><Avatar initials={t.driver.initials} size={72} /></View>
        <Text style={[type.title, { marginTop: 12, textAlign: 'center' }]}>How was your ride with {t.driver.name.split(' ')[0]}?</Text>
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
          {[1, 2, 3, 4, 5].map((n) => (
            <Pressable key={n} onPress={() => setStars(n)} hitSlop={6} accessibilityLabel={`${n} stars`}>
              <Ionicons name={n <= stars ? 'star' : 'star-outline'} size={38} color={n <= stars ? colors.ink : colors.textFaint} />
            </Pressable>
          ))}
        </View>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: 8, marginTop: 18 }}>
          {TAGS.map((g) => <Pill key={g} label={g} active={tags.includes(g)} onPress={() => setTags(tags.includes(g) ? tags.filter((x) => x !== g) : [...tags, g])} />)}
        </View>

        <Text style={[type.heading, { marginTop: 28, alignSelf: 'flex-start' }]}>Add a tip for {t.driver.name.split(' ')[0]}</Text>
        <Text style={[type.caption, { alignSelf: 'flex-start', marginTop: 2 }]}>{t.paymentMethod === 'business' ? 'Optional. Billed to your business account.' : 'Optional. 100% goes to your chauffeur; paid securely by card or Apple Pay.'}</Text>
        <View style={styles.tips}>
          {tipOpts.map((a) => (
            <Pressable key={a} onPress={() => setTip(tip === a ? null : a)} style={[styles.tip, tip === a && styles.tipOn]}>
              <Text style={[styles.tipText, tip === a && { color: colors.white }]}>{money(a)}</Text>
            </Pressable>
          ))}
          <Pressable onPress={() => setTip(-1)} style={[styles.tip, tip === -1 && styles.tipOn]}>
            <Text style={[styles.tipText, tip === -1 && { color: colors.white }]}>Custom</Text>
          </Pressable>
        </View>
        {tip === -1 && <TextInput value={custom} onChangeText={(s) => setCustom(s.replace(/[^\d.]/g, ''))} placeholder="$0" keyboardType="decimal-pad" autoFocus style={styles.custom} placeholderTextColor={colors.textFaint} />}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 12 }}>
        {error && <Text style={{ color: colors.danger, marginBottom: 8, textAlign: 'center' }}>{error}</Text>}
        <Button title={tipAmt > 0 ? `Submit · tip ${money(tipAmt)}` : 'Submit rating'} onPress={done} loading={busy} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  check: { width: 52, height: 52, borderRadius: 26, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center' },
  tips: { flexDirection: 'row', gap: 8, marginTop: 12, alignSelf: 'stretch' },
  tip: { flex: 1, height: 50, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  tipOn: { backgroundColor: colors.ink },
  tipText: { fontWeight: '700', fontSize: 15, color: colors.text },
  custom: { alignSelf: 'stretch', marginTop: 10, height: 50, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 18, fontWeight: '700', color: colors.text },
});
