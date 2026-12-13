import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import React from 'react';
import { useStore } from '../../../lib/store';
import { colors } from '../../../lib/theme';

export default function OpsTabs() {
  const { threads, tripList } = useStore();
  const unread = threads.reduce((a, t) => a + t.unread, 0);
  const pending = tripList.filter((t) => t.status === 'pending').length;
  const icon = (name: React.ComponentProps<typeof Ionicons>['name']) =>
    function TabIcon({ color, focused }: { color: any; focused: boolean }) {
      return <Ionicons name={(focused ? name : `${name}-outline`) as any} size={24} color={color} />;
    };
  return (
    <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.ink, tabBarInactiveTintColor: colors.textFaint, tabBarLabelStyle: { fontSize: 11, fontWeight: '600' } }}>
      <Tabs.Screen name="index" options={{ title: 'Dispatch', tabBarIcon: icon('grid'), tabBarBadge: pending || undefined }} />
      <Tabs.Screen name="drivers" options={{ title: 'Chauffeurs', tabBarIcon: icon('people') }} />
      <Tabs.Screen name="messages" options={{ title: 'Messages', tabBarIcon: icon('chatbubbles'), tabBarBadge: unread || undefined }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person') }} />
    </Tabs>
  );
}
