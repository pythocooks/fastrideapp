import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Divider, Header, ListItem, Pill } from '../components/ui';
import { VehicleArt } from '../components/VehicleArt';
import { fmtDate, fmtTime } from '../lib/format';
import { FareLine, VehicleId, money } from '../lib/pricing';
import { useDraft, useStore } from '../lib/store';
import { colors, radius, type } from '../lib/theme';

const OCCASIONS = ['Business', 'Wedding', 'Prom', 'Concert', 'Sports', 'Night out', 'Tour'];

export default function Hourly() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ vehicle?: VehicleId }>();
  const { draft, setDraft } = useDraft();
  const { requestTrip, openPayment, quoteHourly, vehicles, vehicleById, user } = useStore();
  const [vid, setVid] = useState<VehicleId>(params.vehicle ?? 'suburban');
  const v = vehicleById(vid);
  const [q, setQ] = useState<{ total: number; hours: number; lines: FareLine[] } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [hoursRaw, setHours] = useState(v.hourlyMinimum);
  const hours = Math.max(hoursRaw, v.hourlyMinimum);
  const [occasion, setOccasion] = useState<string | null>(null);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!draft.scheduledAt) {
      const d = new Date(Date.now() + 86400000); d.setHours(18, 0, 0, 0);
      setDraft({ scheduledAt: d.getTime() });
    }
  }, []);
  useEffect(() => { quoteHourly(vid, hours).then(setQ).catch((e) => setError(e.message)); }, [vid, hours]);
  const business = draft.paymentMethod === 'business' && user?.businessAccount;
  const pax = Math.min(draft.passengers, v.seats);

  const book = async () => {
    if (!q) return;
    setBusy(true); setError(null);
    try {
      const { trip, payUrl } = await requestTrip({
        kind: 'hourly', pickup: draft.pickup, vehicleId: vid, hours, passengers: pax,
        notes: [occasion, notes].filter(Boolean).join(' · ') || undefined, paymentMethod: business ? 'business' : 'card', scheduledAt: draft.scheduledAt ?? undefined,
      });
      router.replace({ pathname: '/trip/[id]', params: { id: trip.id, booked: '1' } });
      if (payUrl) await openPayment(payUrl, trip.id, 'fare');
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Hourly & events" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 24 }}>
        <Text style={type.caption}>Keep a professional chauffeur and vehicle for as long as you need — meetings, multi-stop days, weddings and nights out.</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 16, marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}>
          {vehicles.map((x) => (
            <Pressable key={x.id} onPress={() => setVid(x.id)} style={[styles.veh, vid === x.id && styles.vehOn]}>
              <VehicleArt id={x.id} width={96} />
              <Text style={styles.vehName}>{x.name}</Text>
              <Text style={type.caption}>{money(x.hourlyRate)}/hr · {x.seats} seats</Text>
            </Pressable>
          ))}
        </ScrollView>
        <Text style={[type.caption, { marginTop: 8 }]}>{v.model} · {v.blurb}</Text>

        <View style={styles.card}>
          <ListItem icon="location" title="Pickup" subtitle={draft.pickup.name === 'Current location' ? draft.pickup.address : draft.pickup.name} onPress={() => router.push({ pathname: '/search', params: { target: 'pickup' } })} chevron />
          <Divider inset={52} />
          <ListItem icon="calendar" title="Date & start time" subtitle={draft.scheduledAt ? `${fmtDate(draft.scheduledAt)} at ${fmtTime(draft.scheduledAt)}` : 'Choose'} onPress={() => router.push('/schedule')} chevron />
          <Divider inset={52} />
          <View style={styles.stepRow}>
            <View style={{ flex: 1 }}>
              <Text style={type.bodyStrong}>Duration</Text>
              <Text style={type.caption}>{v.hourlyMinimum} hour minimum for {v.name}</Text>
            </View>
            <Stepper value={hours} min={v.hourlyMinimum} max={24} onChange={setHours} suffix=" hr" />
          </View>
          <Divider />
          <View style={styles.stepRow}>
            <View style={{ flex: 1 }}>
              <Text style={type.bodyStrong}>Passengers</Text>
              <Text style={type.caption}>Up to {v.seats}</Text>
            </View>
            <Stepper value={pax} min={1} max={v.seats} onChange={(n) => setDraft({ passengers: n })} />
          </View>
        </View>

        <Text style={[type.heading, { marginTop: 20, marginBottom: 10 }]}>Occasion</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {OCCASIONS.map((o) => <Pill key={o} label={o} active={occasion === o} onPress={() => setOccasion(occasion === o ? null : o)} />)}
        </View>
        <TextInput value={notes} onChangeText={setNotes} placeholder="Itinerary, stops or special requests" placeholderTextColor={colors.textFaint} style={styles.notes} multiline />

        <View style={styles.quote}>
          {!q && <Text style={type.caption}>Getting price…</Text>}
          {q?.lines.map((l) => (
            <View key={l.label} style={styles.line}><Text style={type.body}>{l.label}</Text><Text style={type.body}>{money(l.amount, true)}</Text></View>
          ))}
          <View style={[styles.line, { borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, marginTop: 6, paddingTop: 10 }]}>
            <Text style={type.heading}>Total</Text><Text style={type.heading}>{q ? money(q.total, true) : '—'}</Text>
          </View>
          <Text style={[type.caption, { fontSize: 12, marginTop: 6 }]}>Hourly rates may vary by date, time, availability, holidays and events. Tolls, parking and airport fees may apply. Fast-Ride assigns your chauffeur before pickup.</Text>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + 10 }]}>
        <Pressable style={styles.pay} onPress={() => router.push('/payment')}>
          <Ionicons name={business ? 'briefcase' : 'card'} size={18} color={colors.text} />
          <Text style={{ fontWeight: '600', color: colors.text, flex: 1, marginLeft: 8 }}>{business ? 'Business account' : 'Card or Apple Pay'}</Text>
          <Ionicons name="chevron-forward" size={16} color={colors.textMuted} />
        </Pressable>
        {error && <Text style={{ color: colors.danger, fontWeight: '600', marginBottom: 8 }}>{error}</Text>}
        <Button title={q ? `Reserve ${v.name} · ${money(q.total)}` : 'Getting price…'} onPress={book} disabled={!draft.scheduledAt || !q} loading={busy} />
      </View>
    </View>
  );
}

function Stepper({ value, min, max, onChange, suffix = '' }: { value: number; min: number; max: number; onChange: (n: number) => void; suffix?: string }) {
  return (
    <View style={styles.stepper}>
      <Pressable onPress={() => onChange(Math.max(min, value - 1))} style={[styles.stepBtn, value <= min && { opacity: 0.3 }]}><Ionicons name="remove" size={18} color={colors.text} /></Pressable>
      <Text style={styles.stepVal}>{value}{suffix}</Text>
      <Pressable onPress={() => onChange(Math.min(max, value + 1))} style={[styles.stepBtn, value >= max && { opacity: 0.3 }]}><Ionicons name="add" size={18} color={colors.text} /></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  veh: { width: 150, padding: 12, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 2, borderColor: 'transparent' },
  vehOn: { borderColor: colors.ink, backgroundColor: colors.white },
  vehName: { fontWeight: '700', fontSize: 15, marginTop: 6, color: colors.text },
  card: { marginTop: 16, borderRadius: radius.lg, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border, paddingHorizontal: 14 },
  stepRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12 },
  stepper: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.surface, borderRadius: radius.pill },
  stepBtn: { width: 38, height: 38, alignItems: 'center', justifyContent: 'center' },
  stepVal: { minWidth: 46, textAlign: 'center', fontWeight: '700', fontSize: 15, color: colors.text },
  notes: { marginTop: 12, minHeight: 70, backgroundColor: colors.surface, borderRadius: radius.md, padding: 12, fontSize: 15, color: colors.text, textAlignVertical: 'top' },
  quote: { marginTop: 18, backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16 },
  line: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 3 },
  footer: { paddingHorizontal: 16, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderColor: colors.border, backgroundColor: colors.white },
  pay: { flexDirection: 'row', alignItems: 'center', paddingVertical: 8, marginBottom: 8 },
});
