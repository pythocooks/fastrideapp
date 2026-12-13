import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { Avatar, Button, Header } from '../components/ui';
import { initialsOf } from '../lib/format';
import { useStore } from '../lib/store';
import { colors, radius, type } from '../lib/theme';

export default function Profile() {
  const { user, updateProfile } = useStore();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [name, setName] = useState(user?.name ?? '');
  const [email, setEmail] = useState(user?.email ?? '');
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Personal info" />
      <ScrollView contentContainerStyle={{ padding: 20 }}>
        <View style={{ alignItems: 'center', marginBottom: 20 }}><Avatar initials={initialsOf(name)} size={84} /></View>
        <Text style={styles.label}>Name</Text>
        <TextInput value={name} onChangeText={setName} style={styles.input} />
        <Text style={styles.label}>Phone</Text>
        <TextInput value={user?.phone} editable={false} style={[styles.input, { color: colors.textMuted }]} />
        <Text style={styles.label}>Email</Text>
        <TextInput value={email} onChangeText={setEmail} style={styles.input} keyboardType="email-address" autoCapitalize="none" />
        <Text style={[type.caption, { marginBottom: 20 }]}>Receipts and reservation confirmations are sent to this email.</Text>
        {error && <Text style={{ color: colors.danger, marginBottom: 10 }}>{error}</Text>}
        <Button title="Save" loading={busy} onPress={async () => { setBusy(true); try { await updateProfile({ name: name.trim(), email: email.trim() }); router.back(); } catch (e: any) { setError(e.message); setBusy(false); } }} disabled={name.trim().length < 2} />
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: '600', color: colors.textMuted, marginBottom: 6 },
  input: { height: 50, borderRadius: radius.md, backgroundColor: colors.surface, paddingHorizontal: 14, fontSize: 16, color: colors.text, marginBottom: 16 },
});
