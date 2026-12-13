import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Linking, Platform, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header, IconCircle, Pill } from '../components/ui';
import { fmtTime } from '../lib/format';
import { Message, useStore } from '../lib/store';
import { colors, radius, type } from '../lib/theme';

const QUICK: Record<string, string[]> = {
  rider: ["I'm on my way out", 'I have extra luggage', "I'm at the curb", 'Running 5 min late'],
  driver: ["I'm here", 'Running a few minutes late', 'At the curb in a black SUV', 'On my way'],
  driverOps: ['On my way to pickup', 'Rider is a no-show', 'Running late', 'Vehicle issue, please call'],
  admin: ['Please call dispatch', 'Can you take another ride?', 'Rider is waiting at the curb', 'Thanks!'],
};

/** Conversation screen for any thread: trip:<id> (rider ↔ chauffeur, ops can join) or ops:<driverId> (ops ↔ chauffeur). */
export default function Chat() {
  const insets = useSafeAreaInsets();
  const { thread } = useLocalSearchParams<{ thread: string }>();
  const { trips, messages, sendMessage, loadMessages, markRead, user, threads } = useStore();
  const [text, setText] = useState('');
  const [error, setError] = useState<string | null>(null);
  const list = messages[thread] ?? [];
  const listRef = useRef<FlatList<Message>>(null);
  const [kind, ref] = thread.split(':');
  const trip = kind === 'trip' ? trips[ref] : undefined;

  useEffect(() => { loadMessages(thread).catch((e) => setError(e.message)); }, [thread]);
  useEffect(() => { if (list.length) { markRead(thread); setTimeout(() => listRef.current?.scrollToEnd({ animated: true }), 50); } }, [list.length]);

  const title = kind === 'ops'
    ? user?.role === 'admin' ? threads.find((t) => t.thread === thread)?.driverName ?? 'Chauffeur' : 'Fast-Ride dispatch'
    : user?.role === 'rider' ? trip?.driver?.name ?? 'Chauffeur' : user?.role === 'driver' ? trip?.rider?.name ?? 'Rider' : `${trip?.rider?.name ?? 'Rider'} ↔ ${trip?.driver?.name ?? 'chauffeur'}`;
  const phone = kind === 'trip' && user?.role !== 'rider' ? (user?.role === 'driver' ? trip?.rider?.phone : trip?.driver?.phone) : undefined;
  const quick = user?.role === 'driver' && kind === 'ops' ? QUICK.driverOps : QUICK[user?.role ?? 'rider'];
  const send = async (s: string) => {
    if (!s.trim()) return;
    setText('');
    try { await sendMessage(thread, s.trim()); setError(null); } catch (e: any) { setError(e.message); setText(s); }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={title} right={phone ? <IconCircle name="call" size={36} onPress={() => Linking.openURL(`tel:${phone}`)} /> : undefined} />
      <Text style={[type.caption, { textAlign: 'center', marginBottom: 8, paddingHorizontal: 20 }]}>
        {kind === 'ops' ? 'Direct line between the chauffeur and Fast-Ride dispatch.' : 'Messages are visible to Fast-Ride dispatch for your safety.'}
      </Text>
      <FlatList
        ref={listRef}
        data={list}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16, gap: 8 }}
        ListEmptyComponent={<Text style={[type.caption, { textAlign: 'center', marginTop: 40 }]}>No messages yet.</Text>}
        renderItem={({ item }) => {
          const mine = item.senderId === user?.id;
          return (
            <View style={[styles.bubble, mine ? styles.me : styles.them]}>
              {!mine && (item.senderRole === 'admin' || user?.role === 'admin') && <Text style={styles.sender}>{item.senderRole === 'admin' ? 'Fast-Ride ops' : item.senderName}</Text>}
              <Text style={{ color: mine ? colors.white : colors.text, fontSize: 15 }}>{item.text}</Text>
              <Text style={{ color: mine ? '#BDB8B3' : colors.textFaint, fontSize: 11, marginTop: 4 }}>{fmtTime(item.at)}</Text>
            </View>
          );
        }}
      />
      {error && <Text style={{ color: colors.danger, textAlign: 'center', marginBottom: 6 }}>{error}</Text>}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: 12, gap: 6 }}>
        {quick.map((q) => <Pill key={q} label={q} onPress={() => send(q)} />)}
      </View>
      <View style={[styles.inputRow, { paddingBottom: insets.bottom + 8 }]}>
        <TextInput value={text} onChangeText={setText} placeholder="Message" placeholderTextColor={colors.textFaint} style={styles.input} onSubmitEditing={() => send(text)} returnKeyType="send" />
        <Pressable onPress={() => send(text)} style={styles.send} accessibilityLabel="Send"><Ionicons name="arrow-up" size={20} color={colors.white} /></Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  bubble: { maxWidth: '78%', padding: 12, borderRadius: radius.lg },
  me: { alignSelf: 'flex-end', backgroundColor: colors.ink, borderBottomRightRadius: 4 },
  them: { alignSelf: 'flex-start', backgroundColor: colors.surface, borderBottomLeftRadius: 4 },
  sender: { fontSize: 11, fontWeight: '700', color: colors.textMuted, marginBottom: 3 },
  inputRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingTop: 10 },
  input: { flex: 1, height: 46, borderRadius: radius.pill, backgroundColor: colors.surface, paddingHorizontal: 16, fontSize: 15, color: colors.text },
  send: { width: 46, height: 46, borderRadius: 23, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
});
