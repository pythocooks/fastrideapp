import { Ionicons } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Button, Divider, Header, ListItem, SectionTitle } from '../components/ui';
import { paymentIcon } from '../lib/format';
import { useStore } from '../lib/store';
import { brand, colors, radius, type } from '../lib/theme';

export default function Wallet() {
  const { payments, defaultPaymentId, setDefaultPayment, addCard, applyPromo, promo } = useStore();
  const [adding, setAdding] = useState(false);
  const [card, setCard] = useState('');
  const [exp, setExp] = useState('');
  const [cvc, setCvc] = useState('');
  const [code, setCode] = useState('');
  const [promoMsg, setPromoMsg] = useState<string | null>(null);
  const digits = card.replace(/\D/g, '');
  const brandOf = digits.startsWith('4') ? 'Visa' : /^5[1-5]/.test(digits) ? 'Mastercard' : /^3[47]/.test(digits) ? 'Amex' : 'Card';
  const valid = digits.length >= 15 && /^\d{2}\/\d{2}$/.test(exp) && cvc.length >= 3;

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Wallet" />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: 40 }}>
        <View style={styles.cash}>
          <Text style={{ color: colors.platinum, fontWeight: '700', letterSpacing: 1, fontSize: 12 }}>FAST-RIDE CREDIT</Text>
          <Text style={{ color: colors.white, fontSize: 32, fontWeight: '800', marginTop: 6 }}>$0.00</Text>
          <Text style={{ color: '#BDB8B3', marginTop: 4 }}>Gift cards and ride credits appear here.</Text>
        </View>

        <SectionTitle>Payment methods</SectionTitle>
        {payments.map((p) => (
          <View key={p.id}>
            <ListItem icon={paymentIcon(p.kind)} title={p.label} subtitle={p.detail} onPress={() => setDefaultPayment(p.id)} right={p.id === defaultPaymentId ? <Text style={styles.def}>Default</Text> : null} />
            <Divider inset={52} />
          </View>
        ))}
        {!adding ? (
          <ListItem icon="add" title="Add debit or credit card" onPress={() => setAdding(true)} />
        ) : (
          <View style={styles.form}>
            <TextInput value={digits.replace(/(\d{4})(?=\d)/g, '$1 ')} onChangeText={setCard} placeholder="Card number" keyboardType="number-pad" maxLength={19} style={styles.input} placeholderTextColor={colors.textFaint} />
            <View style={{ flexDirection: 'row', gap: 10 }}>
              <TextInput value={exp} onChangeText={(s) => { const d = s.replace(/\D/g, '').slice(0, 4); setExp(d.length > 2 ? `${d.slice(0, 2)}/${d.slice(2)}` : d); }} placeholder="MM/YY" keyboardType="number-pad" style={[styles.input, { flex: 1 }]} placeholderTextColor={colors.textFaint} />
              <TextInput value={cvc} onChangeText={(s) => setCvc(s.replace(/\D/g, '').slice(0, 4))} placeholder="CVC" keyboardType="number-pad" secureTextEntry style={[styles.input, { flex: 1 }]} placeholderTextColor={colors.textFaint} />
            </View>
            <Button title={`Save ${brandOf}`} disabled={!valid} onPress={() => { addCard(digits.slice(-4), brandOf); setAdding(false); setCard(''); setExp(''); setCvc(''); }} />
            <Text style={[type.caption, { fontSize: 12, marginTop: 8 }]}>Card details are tokenized by the payment processor and never stored on this device.</Text>
          </View>
        )}

        <SectionTitle>Promotions</SectionTitle>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TextInput value={code} onChangeText={setCode} placeholder="Promo code" autoCapitalize="characters" style={[styles.input, { flex: 1, marginBottom: 0 }]} placeholderTextColor={colors.textFaint} />
          <Button small title="Apply" onPress={() => setPromoMsg(applyPromo(code) ? 'Applied to your next ride' : 'That code is not valid')} style={{ height: 50, borderRadius: radius.md }} />
        </View>
        {(promoMsg || promo) && (
          <View style={styles.promo}>
            <Ionicons name={promo ? 'pricetag' : 'alert-circle'} size={16} color={promo ? colors.success : colors.danger} />
            <Text style={{ marginLeft: 8, color: promo ? colors.success : colors.danger, fontWeight: '600' }}>{promo ? `${promo.code}: ${Math.round(promo.pct * 100)}% off your next ride` : promoMsg}</Text>
          </View>
        )}

        <SectionTitle>Business</SectionTitle>
        <ListItem icon="briefcase-outline" title="Corporate account" subtitle={`Centralized billing, monthly invoices and expense reports. Contact ${brand.email} to set up.`} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  cash: { backgroundColor: colors.ink, borderRadius: radius.lg, padding: 20, marginTop: 4 },
  def: { fontSize: 12, fontWeight: '700', color: colors.textMuted, backgroundColor: colors.surface, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, overflow: 'hidden' },
  form: { marginTop: 12 },
  input: { height: 50, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.text, marginBottom: 10 },
  promo: { flexDirection: 'row', alignItems: 'center', marginTop: 10 },
});
