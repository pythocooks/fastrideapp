import { router } from 'expo-router';
import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Divider, ListItem } from '../../../components/ui';
import { fmtTime } from '../../../lib/format';
import { useStore } from '../../../lib/store';
import { colors, type } from '../../../lib/theme';

export default function OpsMessages() {
  const insets = useSafeAreaInsets();
  const { threads } = useStore();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 30 }}>
      <Text style={type.display}>Messages</Text>
      <Text style={[type.caption, { marginBottom: 10 }]}>Direct lines to every chauffeur. Rider chats are on each ride.</Text>
      {threads.map((t) => (
        <View key={t.thread}>
          <ListItem
            icon={t.online ? 'radio-button-on' : 'radio-button-off'}
            title={`${t.driverName}${t.unread ? ` · ${t.unread} new` : ''}`}
            titleStyle={t.unread ? { fontWeight: '800' } : undefined}
            subtitle={t.last ? `${t.last.senderRole === 'admin' ? 'Ops: ' : ''}${t.last.text} · ${fmtTime(t.last.at)}` : t.online ? 'Online · no messages yet' : 'Offline · no messages yet'}
            onPress={() => router.push({ pathname: '/chat', params: { thread: t.thread } })}
            chevron
          />
          <Divider inset={52} />
        </View>
      ))}
    </ScrollView>
  );
}
