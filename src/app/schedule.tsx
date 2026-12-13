import { router } from 'expo-router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Divider, Header, ListItem } from '../components/ui';
import { useNow } from '../lib/format';
import { useDraft } from '../lib/store';
import { colors, radius, type } from '../lib/theme';

export default function Schedule() {
  const insets = useSafeAreaInsets();
  const now = useNow(60000);
  const hour = Math.floor(now / 3600000);
  const { draft, setDraft } = useDraft();
  const days = useMemo(() => {
    const t0 = hour * 3600000 + 3599999;
    const startOffset = new Date(t0 + 75 * 60000).getDate() !== new Date(t0).getDate() ? 1 : 0; // too late for any slot today
    return Array.from({ length: 14 }, (_, i) => { const d = new Date(t0); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i + startOffset); return d; });
  }, [hour]);
  const isToday = (d: Date) => d.toDateString() === new Date(now).toDateString();
  const isTmrw = (d: Date) => d.toDateString() === new Date(now + 86400000).toDateString();
  const init = draft.scheduledAt ? new Date(draft.scheduledAt) : null;
  const [day, setDay] = useState(init ? Math.max(0, days.findIndex((d) => d.toDateString() === init.toDateString())) : 0);
  const [slot, setSlot] = useState<number | null>(init ? init.getHours() * 4 + init.getMinutes() / 15 : null);

  const minSlot = isToday(days[day]) ? Math.ceil((now + 60 * 60000 - days[day].getTime()) / (15 * 60000)) : 0; // 1 hr lead time
  const slots = Array.from({ length: 96 }, (_, i) => i).filter((i) => i >= minSlot);
  const label = (i: number) => { const d = new Date(days[day]); d.setMinutes(i * 15); return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }); };
  const when = slot !== null && slot >= minSlot ? days[day].getTime() + slot * 15 * 60000 : null;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Schedule a ride" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 16, gap: 8, alignItems: 'center' }} style={{ flexGrow: 0, flexShrink: 0, height: 96 }}>
        {days.map((d, i) => (
          <Pressable key={i} onPress={() => setDay(i)} style={[styles.day, day === i && styles.dayActive]}>
            <Text style={[styles.dow, day === i && { color: colors.platinum }]}>{isToday(d) ? 'Today' : isTmrw(d) ? 'Tmrw' : d.toLocaleDateString('en-US', { weekday: 'short' })}</Text>
            <Text style={[styles.dnum, day === i && { color: colors.white }]}>{d.getDate()}</Text>
            <Text style={[styles.dow, day === i && { color: colors.platinum }]}>{d.toLocaleDateString('en-US', { month: 'short' })}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.slots}>
        {slots.map((i) => (
          <Pressable key={i} onPress={() => setSlot(i)} style={[styles.slot, slot === i && styles.slotActive]}>
            <Text style={[styles.slotText, slot === i && { color: colors.white }]}>{label(i)}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 12, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border }}>
        <ListItem icon="airplane-outline" title="Flight monitoring" subtitle="For airport pickups, your chauffeur tracks your flight's arrival" />
        <Divider />
        <ListItem icon="document-text-outline" title="Cancellation policy applies" subtitle="Reservations follow the Fast-Ride cancellation policy" />
        <Button title={when ? `Set pickup · ${new Date(when).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}, ${label(slot!)}` : 'Choose a time'} disabled={!when} onPress={() => { setDraft({ scheduledAt: when }); router.back(); }} style={{ marginTop: 8 }} />
        {draft.scheduledAt && <Button title="Pick up now instead" variant="ghost" onPress={() => { setDraft({ scheduledAt: null }); router.back(); }} />}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  day: { width: 64, paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center' },
  dayActive: { backgroundColor: colors.ink },
  dow: { fontSize: 12, color: colors.textMuted, fontWeight: '600' },
  dnum: { fontSize: 22, fontWeight: '800', color: colors.text, marginVertical: 2 },
  slots: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, padding: 16 },
  slot: { width: '31.5%', height: 44, borderRadius: radius.sm, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' },
  slotActive: { backgroundColor: colors.ink },
  slotText: { fontWeight: '600', color: colors.text },
});
