import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../components/ui';
import { brand, colors, radius } from '../lib/theme';

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const [phone, setPhone] = useState('');
  const digits = phone.replace(/\D/g, '');
  const fmt = (d: string) => (d.length <= 3 ? d : d.length <= 6 ? `(${d.slice(0, 3)}) ${d.slice(3)}` : `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6, 10)}`);
  const go = () => router.push({ pathname: '/verify', params: { phone: fmt(digits) } });

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.ink }}>
      <StatusBar style="light" />
      <View style={[styles.top, { paddingTop: insets.top + 12 }]}>
        <Logo height={150} />
        <Text style={styles.tagline}>Professional chauffeur service{'\n'}across Dallas–Fort Worth</Text>
      </View>
      <View style={[styles.sheet, { paddingBottom: insets.bottom + 20 }]}>
        <Text style={styles.h}>Ride in comfort. Arrive on time.</Text>
        <Text style={styles.label}>Enter your mobile number</Text>
        <View style={styles.inputRow}>
          <View style={styles.cc}><Text style={styles.flag}>🇺🇸</Text><Text style={styles.ccText}>+1</Text></View>
          <TextInput
            value={fmt(digits)}
            onChangeText={setPhone}
            placeholder="(214) 555-0123"
            placeholderTextColor={colors.textFaint}
            keyboardType="phone-pad"
            style={styles.input}
            maxLength={14}
            onSubmitEditing={() => digits.length === 10 && go()}
          />
        </View>
        <Pressable style={[styles.cta, digits.length !== 10 && { opacity: 0.4 }]} disabled={digits.length !== 10} onPress={go}>
          <Text style={styles.ctaText}>Continue</Text>
          <Ionicons name="arrow-forward" size={20} color={colors.white} />
        </Pressable>
        <View style={styles.orRow}><View style={styles.line} /><Text style={styles.or}>or</Text><View style={styles.line} /></View>
        <Pressable style={styles.apple} onPress={() => router.push({ pathname: '/verify', params: { phone: '(214) 555-0123', apple: '1' } })}>
          <Ionicons name="logo-apple" size={20} color={colors.text} />
          <Text style={styles.appleText}>Continue with Apple</Text>
        </Pressable>
        <Text style={styles.fine}>By continuing you agree to {brand.name}'s Terms and Privacy Policy and to receive SMS about your rides. Message rates may apply.</Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  top: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 24 },
  tagline: { color: '#BDB8B3', fontSize: 15, textAlign: 'center', marginTop: 12, lineHeight: 21 },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, padding: 24 },
  h: { fontSize: 24, fontWeight: '800', color: colors.text, letterSpacing: -0.4, marginBottom: 14 },
  label: { fontSize: 13, color: colors.textMuted, marginBottom: 8, fontWeight: '600' },
  inputRow: { flexDirection: 'row', gap: 10 },
  cc: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 14, height: 54 },
  flag: { fontSize: 18 },
  ccText: { fontSize: 17, fontWeight: '600', color: colors.text },
  input: { flex: 1, minWidth: 0, width: '100%', backgroundColor: colors.surface, borderRadius: radius.md, paddingHorizontal: 16, height: 54, fontSize: 17, color: colors.text, fontWeight: '600' },
  cta: { marginTop: 14, height: 54, borderRadius: radius.md, backgroundColor: colors.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  orRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 12, gap: 10 },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  or: { color: colors.textFaint },
  apple: { height: 54, borderRadius: radius.md, borderWidth: 1.5, borderColor: colors.text, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  appleText: { fontSize: 16, fontWeight: '700', color: colors.text },
  fine: { fontSize: 11.5, color: colors.textFaint, marginTop: 16, lineHeight: 16, textAlign: 'center' },
});
