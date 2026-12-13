import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Linking, Pressable, ScrollView, Share, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Divider, Header, ListItem, SectionTitle } from '../components/ui';
import { useStore } from '../lib/store';
import { brand, colors, radius, type } from '../lib/theme';

export default function Safety() {
  const { activeTrip, contacts, addContact, removeContact } = useStore();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const shareTrip = () => Share.share({ message: activeTrip?.driver ? `Follow my ${brand.name} ride: ${activeTrip.driver.name}, ${activeTrip.driver.color} ${activeTrip.driver.vehicle} (${activeTrip.driver.plate}), heading to ${activeTrip.dropoff?.name}.` : `I'm riding with ${brand.name}.` });

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Safety toolkit" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        <Pressable style={styles.sos} onPress={() => Linking.openURL('tel:911')}>
          <Ionicons name="alert-circle" size={26} color={colors.white} />
          <View style={{ flex: 1, marginLeft: 12 }}>
            <Text style={{ color: colors.white, fontWeight: '800', fontSize: 17 }}>Call 911</Text>
            <Text style={{ color: '#FBD5D5', fontSize: 13 }}>Your trip details will be ready to share with responders.</Text>
          </View>
        </Pressable>

        <ListItem icon="share-social-outline" title="Share my trip" subtitle="Let friends and family follow your route and ETA" onPress={shareTrip} chevron />
        <Divider inset={52} />
        <ListItem icon="call-outline" title="Call Fast-Ride dispatch" subtitle={brand.phone} onPress={() => Linking.openURL(`tel:${brand.phoneE164}`)} chevron />
        <Divider inset={52} />
        <ListItem icon="keypad-outline" title="Verify your ride with a PIN" subtitle="Confirm your chauffeur before you get in" />
        <Divider inset={52} />
        <ListItem icon="id-card-outline" title="Professional chauffeurs" subtitle="Every ride is with a Fast-Ride professional chauffeur" />

        <SectionTitle>Trusted contacts</SectionTitle>
        <Text style={type.caption}>Quickly share trip status with these people.</Text>
        {contacts.map((c) => (
          <View key={c.id}><ListItem icon="person-circle-outline" title={c.name} subtitle={c.phone} right={<Pressable onPress={() => removeContact(c.id)} hitSlop={10} accessibilityLabel={`Remove ${c.name}`}><Ionicons name="trash-outline" size={20} color={colors.textMuted} /></Pressable>} /><Divider inset={52} /></View>
        ))}
        <TextInput value={name} onChangeText={setName} placeholder="Name" style={styles.input} placeholderTextColor={colors.textFaint} />
        <TextInput value={phone} onChangeText={setPhone} placeholder="Mobile number" keyboardType="phone-pad" style={styles.input} placeholderTextColor={colors.textFaint} />
        <Button title="Add trusted contact" variant="secondary" icon="add" disabled={!name || phone.replace(/\D/g, '').length < 10} onPress={async () => { await addContact({ name, phone }).catch(() => {}); setName(''); setPhone(''); }} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  sos: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.danger, borderRadius: radius.lg, padding: 16, marginBottom: 8 },
  input: { height: 50, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.text, marginTop: 10 },
});
