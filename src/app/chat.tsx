import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { FlatList, KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header, Pill } from '../components/ui';
import { fmtTime } from '../lib/format';
import { useStore } from '../lib/store';
import { colors, radius, type } from '../lib/theme';

const QUICK = ["I'm on my way out", 'I have extra luggage', "I'm at the curb", 'Running 5 min late'];

export default function Chat() {
  const insets = useSafeAreaInsets();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { trips, messages, sendMessage } = useStore();
  const t = trips.find((x) => x.id === id);
  const [text, setText] = useState('');
  const list = messages[id] ?? [];
  const send = (s: string) => { if (s.trim()) { sendMessage(id, s.trim()); setText(''); } };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={t?.driver?.name ?? 'Chauffeur'} />
      <Text style={[type.caption, { textAlign: 'center', marginBottom: 8 }]}>Messages are shared with Fast-Ride dispatch for your safety.</Text>
      <FlatList
        data={list}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        renderItem={({ item }) => (
          <View style={[styles.bubble, item.from === 'me' ? styles.me : styles.them]}>
            <Text style={{ color: item.from === 'me' ? colors.white : colors.text, fontSize: 15 }}>{item.text}</Text>
            <Text style={{ color: item.from === 'me' ? '#BDB8B3' : colors.textFaint, fontSize: 11, marginTop: 4 }}>{fmtTime(item.at)}</Text>
          </View>
        )}
      />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 6 }}>
        {QUICK.map((q) => <Pill key={q} label={q} onPress={() => send(q)} />)}
      </View>
      <View style={[styles.inputRow, { paddingBottom: insets.bottom + 8 }]}>
        <TextInput value={text} onChangeText={setText} placeholder="Message your chauffeur" placeholderTextColor={colors.textFaint} style={styles.input} onSubmitEditing={() => send(text)} returnKeyType="send" />
        <Pressable onPress={() => send(text)} style={styles.send}><Ionicons name="arrow-up" size={20} color={colors.white} /></Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '78%', padding: 12, borderRadius: radius.lg },
  me: { alignSelf: 'flex-end', backgroundColor: colors.ink, borderBottomRightRadius: 4 },
  them: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderBottomLeftRadius: 4 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 10 },
  input: { flex: 1, height: 46, borderRadius: radius.pill, backgroundColor: colors.surface, paddingHorizontal: 16, fontSize: 15, color: colors.text },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
});
