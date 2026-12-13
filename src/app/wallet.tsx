import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Divider, Header, ListItem, SectionTitle } from '../components/ui';
import { useStore } from '../lib/store';
import { brand, colors, radius, type } from '../lib/theme';

export default function Wallet() {
  const { applyPromo, promo, user, paymentsMode } = useStore();
  const [code, setCode] = useState('');
  const [promoMsg, setPromoMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const apply = async () => {
    setBusy(true); setPromoMsg(null);
    try { await applyPromo(code.trim()); setCode(''); } catch (e: any) { setPromoMsg(e.message); } finally { setBusy(false); }
  };

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Wallet" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        <View style={styles.cash}>
          <Text style={{ color: colors.platinum, fontWeight: '700', letterSpacing: 1, fontSize: 12 }}>HOW YOU PAY</Text>
          <Text style={{ color: colors.white, fontSize: 22, fontWeight: '800', marginTop: 6 }}>Card or Apple Pay, per ride</Text>
          <Text style={{ color: '#BDB8B3', marginTop: 6 }}>When you book, a secure Fast-Ride payment page opens. Card details go straight to our processor (PayAnywhere) and are never stored on this phone or by Fast-Ride.</Text>
          {paymentsMode === 'mock' && <Text style={{ color: '#F5C26B', marginTop: 8, fontSize: 12, fontWeight: '700' }}>TEST MODE · no real charges</Text>}
        </View>

        <SectionTitle>Payment methods</SectionTitle>
        <ListItem icon="logo-apple" title="Apple Pay" subtitle="On the payment page, in Safari" />
        <Divider inset={52} />
        <ListItem icon="card-outline" title="Debit or credit card" subtitle="Visa, Mastercard, Amex, Discover" />
        <Divider inset={52} />
        <ListItem
          icon="briefcase-outline"
          title="Business account"
          subtitle={user?.businessAccount ? 'Active. Rides are invoiced monthly.' : `Monthly invoicing for companies. Email ${brand.email} to set up.`}
          right={user?.businessAccount ? <Text style={styles.def}>Active</Text> : null}
          onPress={user?.businessAccount ? undefined : () => Linking.openURL(`mailto:${brand.email}?subject=Business%20account`)}
        />

        <SectionTitle>Promotions</SectionTitle>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TextInput value={code} onChangeText={setCode} placeholder="Promo code" autoCapitalize="characters" style={[styles.input, { flex: 1 }]} placeholderTextColor={colors.textFaint} />
          <Button small title="Apply" onPress={apply} loading={busy} disabled={!code.trim()} style={{ height: 50, borderRadius: radius.md }} />
        </View>
        {(promoMsg || promo) && (
          <View style={styles.promo}>
            <Ionicons name={promoMsg ? 'alert-circle' : 'pricetag'} size={16} color={promoMsg ? colors.danger : colors.success} />
            <Text style={{ marginLeft: 8, color: promoMsg ? colors.danger : colors.success, fontWeight: '600' }}>{promoMsg ?? `${promo!.code}: ${Math.round(promo!.pct * 100)}% off your next ride`}</Text>
          </View>
        )}
        <Text style={[type.caption, { marginTop: 16 }]}>Canceled rides are refunded to the original payment method.</Text>
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  cash: { backgroundColor: colors.ink, borderRadius: radius.lg, padding: 20, marginTop: 4 },
  def: { fontSize: 12, fontWeight: '700', color: colors.success, backgroundColor: '#E8F5EC', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  input: { height: 50, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.text },
  promo: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
});
