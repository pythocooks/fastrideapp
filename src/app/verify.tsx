import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, TextInput, TextInputInstance, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Header } from '../components/ui';
import { useStore } from '../lib/store';
import { colors, radius, type } from '../lib/theme';

export default function Verify() {
  const { phone, apple } = useLocalSearchParams<{ phone: string; apple?: string }>();
  const insets = useSafeAreaInsets();
  const { signIn } = useStore();
  const [step, setStep] = useState<'code' | 'profile'>(apple ? 'profile' : 'code');
  const [code, setCode] = useState('');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [resend, setResend] = useState(30);
  const ref = useRef<TextInputInstance>(null);

  useEffect(() => {
    const t = setInterval(() => setResend((s) => Math.max(0, s - 1)), 1000);
    return () => clearInterval(t);
  }, []);
  useEffect(() => { if (code.length === 4) setTimeout(() => setStep('profile'), 250); }, [code]);

  const finish = () => {
    signIn({ name: name.trim(), email: email.trim(), phone: `+1 ${phone}` });
    router.replace('/home');
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header onBack={() => (step === 'profile' && !apple ? setStep('code') : router.back())} />
      <View style={{ flex: 1, paddingHorizontal: 24 }}>
        {step === 'code' ? (
          <>
            <Text style={type.title}>Enter the 4-digit code sent to {phone}</Text>
            <View style={styles.codeRow} onTouchEnd={() => ref.current?.focus()}>
              {[0, 1, 2, 3].map((i) => (
                <View key={i} style={[styles.box, code.length === i && styles.boxActive]}>
                  <Text style={styles.digit}>{code[i] ?? ''}</Text>
                </View>
              ))}
            </View>
            <TextInput ref={ref} value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" autoFocus style={styles.hidden} textContentType="oneTimeCode" />
            <Text style={[type.caption, { marginTop: 20 }]}>{resend > 0 ? `Resend code in 0:${String(resend).padStart(2, '0')}` : 'Didn’t get it? Tap to resend'}</Text>
          </>
        ) : (
          <>
            <Text style={type.title}>What should your chauffeur call you?</Text>
            <Text style={[type.caption, { marginTop: 6 }]}>Your name is shared with your chauffeur. Receipts go to your email.</Text>
            <TextInput value={name} onChangeText={setName} placeholder="Full name" placeholderTextColor={colors.textFaint} style={[styles.input, { marginTop: 24 }]} autoFocus textContentType="name" />
            <TextInput value={email} onChangeText={setEmail} placeholder="Email for receipts" placeholderTextColor={colors.textFaint} style={styles.input} keyboardType="email-address" autoCapitalize="none" textContentType="emailAddress" />
          </>
        )}
      </View>
      {step === 'profile' && (
        <View style={{ padding: 24, paddingBottom: insets.bottom + 16 }}>
          <Button title="Get started" onPress={finish} disabled={name.trim().length < 2 || !/^\S+@\S+\.\S+$/.test(email)} />
        </View>
      )}
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  codeRow: { flexDirection: 'row', gap: 12, marginTop: 28 },
  box: { width: 62, height: 68, borderRadius: radius.md, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: 'transparent' },
  boxActive: { borderColor: colors.ink, backgroundColor: colors.white },
  digit: { fontSize: 28, fontWeight: '700', color: colors.text },
  hidden: { position: 'absolute', opacity: 0, height: 1, width: 1 },
  input: { backgroundColor: colors.surface, borderRadius: radius.md, height: 54, paddingHorizontal: 16, fontSize: 17, marginBottom: 12, color: colors.text },
});
