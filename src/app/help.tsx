import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Divider, Header, ListItem, SectionTitle } from '../components/ui';
import { brand, colors, radius, type } from '../lib/theme';

const FAQ = [
  { q: 'How are fares calculated?', a: 'Popular airport routes use Fast-Ride flat rates (for example, Downtown Dallas to DFW is $165 in a Premium SUV). Other trips are priced by distance, with a $125 minimum. Tolls, parking and airport fees may apply.' },
  { q: 'How does hourly service work?', a: 'Book a vehicle and chauffeur by the hour. Minimums run from 4 to 8 hours depending on the vehicle, and a 20% chauffeur gratuity applies to all hourly service.' },
  { q: 'Do you track my flight?', a: 'Yes. Add your flight number when booking an airport pickup and your chauffeur will monitor arrival times.' },
  { q: 'Which airports do you serve?', a: 'DFW International, Dallas Love Field, and other commercial and private airports and FBOs across Dallas–Fort Worth.' },
  { q: 'Can I book outside Dallas–Fort Worth?', a: 'Yes. Nationwide and worldwide transportation is arranged through trusted partners. Contact us for a quote.' },
];

export default function Help() {
  const [open, setOpen] = useState<number | null>(0);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Help" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        <View style={styles.contact}>
          <Text style={{ color: colors.white, fontSize: 20, fontWeight: '800' }}>Talk to our team</Text>
          <Text style={{ color: '#BDB8B3', marginTop: 4 }}>Reach Fast-Ride reservations directly.</Text>
          <View style={styles.btns}>
            <Btn icon="call" label="Call" onPress={() => Linking.openURL(`tel:${brand.phoneE164}`)} />
            <Btn icon="logo-whatsapp" label="WhatsApp" onPress={() => Linking.openURL(brand.whatsapp)} />
            <Btn icon="mail" label="Email" onPress={() => Linking.openURL(`mailto:${brand.email}`)} />
          </View>
        </View>

        <SectionTitle>Frequently asked</SectionTitle>
        {FAQ.map((f, i) => (
          <View key={i}>
            <Pressable onPress={() => setOpen(open === i ? null : i)} style={styles.q}>
              <Text style={[type.bodyStrong, { flex: 1 }]}>{f.q}</Text>
              <Ionicons name={open === i ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />
            </Pressable>
            {open === i && <Text style={[type.body, { color: colors.textMuted, paddingBottom: 14, lineHeight: 21 }]}>{f.a}</Text>}
            <Divider />
          </View>
        ))}

        <SectionTitle>Legal</SectionTitle>
        <ListItem icon="document-text-outline" title="Cancellation policy" onPress={() => Linking.openURL(`${brand.website}/cancelation-policy`)} chevron />
        <Divider inset={52} />
        <ListItem icon="document-lock-outline" title="Privacy policy" onPress={() => Linking.openURL(`${brand.website}/privacy-policy`)} chevron />
        <Divider inset={52} />
        <ListItem icon="reader-outline" title="Terms & conditions" onPress={() => Linking.openURL(`${brand.website}/terms-and-condition`)} chevron />
        <Text style={[type.caption, { marginTop: 20 }]}>© {new Date().getFullYear()} {brand.legalName}</Text>
      </ScrollView>
    </View>
  );
}

const Btn = ({ icon, label, onPress }: { icon: React.ComponentProps<typeof Ionicons>['name']; label: string; onPress: () => void }) => (
  <Pressable onPress={onPress} style={styles.btn}>
    <Ionicons name={icon} size={20} color={colors.ink} />
    <Text style={{ fontWeight: '700', marginTop: 4, color: colors.ink }}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  contact: { backgroundColor: colors.ink, borderRadius: radius.lg, padding: 20, marginTop: 4 },
  btns: { flexDirection: 'row', gap: 10, marginTop: 16 },
  btn: { flex: 1, backgroundColor: colors.white, borderRadius: radius.md, paddingVertical: 12, alignItems: 'center' },
  q: { flexDirection: 'row', alignItems: 'center', paddingVertical: 16 },
});
