import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Text, View } from 'react-native';
import { Divider, Header, ListItem } from '../components/ui';
import { useDraft, useStore } from '../lib/store';
import { colors, type } from '../lib/theme';

export default function Payment() {
  const { user } = useStore();
  const { draft, setDraft } = useDraft();
  const check = (on: boolean) => (on ? <Ionicons name="checkmark-circle" size={22} color={colors.ink} /> : null);
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Payment" />
      <View style={{ paddingHorizontal: 20 }}>
        <ListItem icon="card" title="Card or Apple Pay" subtitle="Pay securely through PayAnywhere when you book" onPress={() => { setDraft({ paymentMethod: 'card' }); router.back(); }} right={check(draft.paymentMethod === 'card')} />
        <Divider inset={52} />
        {user?.businessAccount ? (
          <ListItem icon="briefcase" title="Business account" subtitle="Billed to your company on a monthly invoice" onPress={() => { setDraft({ paymentMethod: 'business' }); router.back(); }} right={check(draft.paymentMethod === 'business')} />
        ) : (
          <ListItem icon="briefcase-outline" title="Business account" subtitle="Ask Fast-Ride to set up corporate billing" onPress={() => router.push('/wallet')} chevron />
        )}
        <Text style={[type.caption, { marginTop: 16 }]}>Card details are entered on PayAnywhere’s secure page and are never stored by Fast-Ride.</Text>
      </View>
    </View>
  );
}
