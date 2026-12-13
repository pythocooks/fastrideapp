import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, TextInputInstance, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Header } from '../components/ui';
import { homeFor } from '../lib/format';
import { useStore } from '../lib/store';
import { colors, radius, type } from '../lib/theme';

const LEN = 6;

export default function Verify() {
  const params = useLocalSearchParams<{ phone?: string; dev?: string; profile?: string; name?: string; email?: string }>();
  const insets = useSafeAreaInsets();
  const { verify, startSignIn, updateProfile, user } = useStore();
  const [step, setStep] = useState<'code' | 'profile'>(params.profile ? 'profile' : 'code');
  const [code, setCode] = useState('');
  const [name, setName] = useState(params.name ?? '');
  const [email, setEmail] = useState(params.email ?? '');
  const [phone, setPhone] = useState('');
  const [resend, setResend] = useState(30);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const ref = useRef<TextInputInstance>(null);
  const needsPhone = !!params.profile && !user?.phone;

  useEffect(() => {
    const t = setInterval(() => setResend((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);

  const onCode = (t: string) => {
    const c = t.replace(/\D/g, '').slice(0, LEN);
    setCode(c);
    if (c.length !== LEN || busy) return;
    setBusy(true); setError(null);
    verify(params.phone!, c)
      .then((r) => { if (r.isNew) setStep('profile'); else router.replace(homeFor(r.user.role)); })
      .catch((e) => { setError(e.message); setCode(''); })
      .finally(() => setBusy(false));
  };

  const finish = async () => {
    setBusy(true); setError(null);
    try {
      const u = await updateProfile({ name: name.trim(), email: email.trim(), ...(needsPhone ? { phone } : {}) });
      router.replace(homeFor(u.role));
    } catch (e: any) { setError(e.message); } finally { setBusy(false); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header onBack={() => router.back()} />
      <View style={{ flex: 1, paddingHorizontal: 24 }}>
        {step === 'code' ? (
          <>
            <Text style={type.title}>Enter the {LEN}-digit code sent to {params.phone}</Text>
            <Pressable style={styles.codeRow} onPress={() => ref.current?.focus()}>
              {Array.from({ length: LEN }).map((_, i) => (
                <View key={i} style={[styles.box, code.length === i && styles.boxActive]}>
                  <Text style={styles.digit}>{code[i] ?? ''}</Text>
                </View>
              ))}
            </Pressable>
            <TextInput ref={ref} value={code} onChangeText={onCode} keyboardType="number-pad" autoFocus style={styles.hidden} textContentType="oneTimeCode" autoComplete="sms-otp" editable={!busy} />
            {error && <Text style={styles.error}>{error}</Text>}
            <Pressable disabled={resend > 0} onPress={() => { startSignIn(params.phone!).catch((e) => setError(e.message)); setResend(30); }}>
              <Text style={[type.caption, { marginTop: 20 }, resend === 0 && { color: colors.text, fontWeight: '700' }]}>{resend > 0 ? `Resend code in 0:${String(resend).padStart(2, '0')}` : 'Resend code'}</Text>
            </Pressable>
            {params.dev ? <Text style={[type.caption, { marginTop: 12, color: colors.warning }]}>Development server: use 000000 or the code printed in the server log.</Text> : null}
          </>
        ) : (
          <>
            <Text style={type.title}>What should your chauffeur call you?</Text>
            <Text style={[type.caption, { marginTop: 6 }]}>Your name is shared with your chauffeur. Receipts go to your email.</Text>
            <TextInput value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor={colors.textFaint} style={[styles.input, { marginTop: 24 }]} autoFocus textContentType="name" />
            <TextInput value={email} onChangeText={setEmail} placeholder="Email for receipts" placeholderTextColor={colors.textFaint} style={styles.input} keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" />
            {needsPhone && <TextInput value={phone} onChangeText={setPhone} placeholder="Mobile number" placeholderTextColor={colors.textFaint} style={styles.input} keyboardType="phone-pad" textContentType="telephoneNumber" />}
            {error && <Text style={styles.error}>{error}</Text>}
          </>
        )}
      </View>
      {step === 'profile' && (
        <View style={{ padding: 24, paddingBottom: insets.bottom + 16 }}>
          <Button title="Get started" onPress={finish} loading={busy} disabled={name.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(email) || (needsPhone && phone.replace(/\D/g, '').length < 10)} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  codeRow: { flexDirection: 'row', gap: 8, marginTop: 28 },
  box: { flex: 1, maxWidth: 52, height: 62, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  boxActive: { borderColor: colors.ink, backgroundColor: colors.white },
  digit: { fontSize: 26, fontWeight: '700', color: colors.text },
  hidden: { position: 'absolute', opacity: 0, height: 1, width: 1 },
  input: { backgroundColor: colors.surface, borderRadius: radius.md, height: 54, paddingHorizontal: 16, fontSize: 17, marginBottom: 12, color: colors.text },
  error: { color: colors.danger, marginTop: 14, fontWeight: '600' },
});
