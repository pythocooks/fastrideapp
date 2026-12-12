import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { useStore } from '../../lib/store';
import { colors } from '../../lib/theme';

export default function TabsLayout() {
  const { user, ready } = useStore();
  if (ready && !user) return <Redirect href="/welcome" />;
  const icon = (name: React.ComponentProps<typeof Ionicons>['name']) => ({ color, focused }: { color: any; focused: boolean }) => (
    <Ionicons name={(focused ? name : `${name}-outline`) as any} size={24} color={color} />
  );
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.ink,
        tabBarInactiveTintColor: colors.textFaint,
        tabBarStyle: { borderTopColor: colors.border, backgroundColor: colors.white },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tabs.Screen name="home" options={{ title: 'Home', tabBarIcon: icon('home') }} />
      <Tabs.Screen name="services" options={{ title: 'Services', tabBarIcon: icon('grid') }} />
      <Tabs.Screen name="activity" options={{ title: 'Activity', tabBarIcon: icon('receipt') }} />
      <Tabs.Screen name="account" options={{ title: 'Account', tabBarIcon: icon('person') }} />
    </Tabs>
  );
}
