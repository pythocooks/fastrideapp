import { Ionicons } from '@expo/vector-icons';
import * as AppleAuthentication from 'expo-apple-authentication';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Logo } from '../components/ui';
import { homeFor } from '../lib/format';
import { useStore } from '../lib/store';
import { brand, colors, radius } from '../lib/theme';

export default function Welcome() {
  const insets = useSafeAreaInsets();
  const { startSignIn, appleSignIn } = useStore();
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [appleOk, setAppleOk] = useState(false);
  const digits = phone.replace(/\D/g, '').slice(0, 10);
  const fmt = (d: string) => (d.length <= 3 ? d : d.length <= 6 ? `(${d.slice(0, 3)}) ${d.slice(3)}` : `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6, 10)}`);

  useEffect(() => { AppleAuthentication.isAvailableAsync().then(setAppleOk).catch(() => setAppleOk(false)); }, []);

  const go = async () => {
    setBusy(true); setError(null);
    try {
      const r = await startSignIn(digits);
      router.push({ pathname: '/verify', params: { phone: fmt(digits), dev: r.devAuth ? '1' : '' } });
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  const apple = async () => {
    try {
      const c = await AppleAuthentication.signInAsync({ requestedScopes: [AppleAuthentication.AppleAuthenticationScope.FULL_NAME, AppleAuthentication.AppleAuthenticationScope.EMAIL] });
      if (!c.identityToken) return;
      const name = [c.fullName?.givenName, c.fullName?.familyName].filter(Boolean).join(' ');
      const r = await appleSignIn(c.identityToken, name, c.email ?? '');
      if (r.isNew) router.push({ pathname: '/verify', params: { profile: '1', name, email: c.email ?? r.user.email } });
      else router.replace(homeFor(r.user.role));
    } catch (e: any) {
      if (e?.code !== 'ERR_REQUEST_CANCELED') setError(e.message ?? 'Apple sign-in failed');
    }
  };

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
            textContentType="telephoneNumber"
            style={styles.input}
            maxLength={14}
            onSubmitEditing={() => digits.length === 10 && go()}
          />
        </View>
        {error && <Text style={styles.error}>{error}</Text>}
        <Pressable style={[styles.cta, (digits.length !== 10 || busy) && { opacity: 0.4 }]} disabled={digits.length !== 10 || busy} onPress={go}>
          {busy ? <ActivityIndicator color={colors.white} /> : <><Text style={styles.ctaText}>Continue</Text><Ionicons name="arrow-forward" size={20} color={colors.white} /></>}
        </Pressable>
        {appleOk && (
          <>
            <View style={styles.orRow}><View style={styles.line} /><Text style={styles.or}>or</Text><View style={styles.line} /></View>
            <AppleAuthentication.AppleAuthenticationButton
              buttonType={AppleAuthentication.AppleAuthenticationButtonType.CONTINUE}
              buttonStyle={AppleAuthentication.AppleAuthenticationButtonStyle.WHITE_OUTLINE}
              cornerRadius={radius.md}
              style={{ height: 54 }}
              onPress={apple}
            />
          </>
        )}
        <Text style={styles.fine}>By continuing you agree to {brand.name}’s Terms and Privacy Policy and to receive SMS about your rides. Message rates may apply. Chauffeurs and Fast-Ride ops sign in here too.</Text>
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
  error: { color: colors.danger, marginTop: 10, fontWeight: '600' },
  cta: { marginTop: 14, height: 54, borderRadius: radius.md, backgroundColor: colors.ink, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  ctaText: { color: colors.white, fontSize: 16, fontWeight: '700' },
  orRow: { flexDirection: 'row', alignItems: 'center', marginVertical: 12, gap: 10 },
  line: { flex: 1, height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  or: { color: colors.textFaint },
  fine: { fontSize: 11.5, color: colors.textFaint, marginTop: 16, lineHeight: 16, textAlign: 'center' },
});
