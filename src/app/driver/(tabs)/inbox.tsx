import { router } from 'expo-router';
import React from 'react';
import { ScrollView, Text } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Divider, ListItem } from '../../../components/ui';
import { fmtTime } from '../../../lib/format';
import { useStore } from '../../../lib/store';
import { colors, type } from '../../../lib/theme';

export default function DriverInbox() {
  const insets = useSafeAreaInsets();
  const { threads, tripList } = useStore();
  const ops = threads[0];
  const riders = tripList.filter((t) => ['assigned', 'en_route', 'arrived', 'in_progress'].includes(t.status));
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 16, paddingBottom: 30 }}>
      <Text style={[type.display, { marginBottom: 14 }]}>Messages</Text>
      {ops && (
        <ListItem
          icon="headset"
          iconBg={colors.ink}
          title={`Fast-Ride dispatch${ops.unread ? ` · ${ops.unread} new` : ''}`}
          titleStyle={ops.unread ? { fontWeight: '800' } : undefined}
          subtitle={ops.last ? `${ops.last.senderRole === 'admin' ? '' : 'You: '}${ops.last.text} · ${fmtTime(ops.last.at)}` : 'Questions, changes, issues on the road'}
          onPress={() => router.push({ pathname: '/chat', params: { thread: ops.thread } })}
          chevron
        />
      )}
      <Text style={[type.caption, { marginTop: 24, marginBottom: 4, fontWeight: '700' }]}>RIDERS ON YOUR ASSIGNED RIDES</Text>
      {riders.length === 0 && <Text style={type.caption}>Rider chats open when a ride is assigned to you.</Text>}
      {riders.map((t) => (
        <React.Fragment key={t.id}>
          <ListItem icon="person-circle-outline" title={t.rider?.name ?? 'Rider'} subtitle={`${t.pickup.name}${t.dropoff ? ` → ${t.dropoff.name}` : ''}`} onPress={() => router.push({ pathname: '/chat', params: { thread: `trip:${t.id}` } })} chevron />
          <Divider inset={52} />
        </React.Fragment>
      ))}
    </ScrollView>
  );
}
