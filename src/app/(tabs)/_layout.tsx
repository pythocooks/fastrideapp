import { Ionicons } from '@expo/vector-icons';
import { Redirect, Tabs } from 'expo-router';
import React from 'react';
import { useStore } from '../../lib/store';
import { colors } from '../../lib/theme';

export default function TabsLayout() {
  const { user, ready } = useStore();
  if (ready && (!user || !user.name)) return <Redirect href="/welcome" />;
  if (user?.role === 'driver') return <Redirect href="/driver" />;
  if (user?.role === 'admin') return <Redirect href="/ops" />;
  const icon = (name: React.ComponentProps<typeof Ionicons>['name']) =>
    function TabIcon({ color, focused }: { color: any; focused: boolean }) {
      return <Ionicons name={(focused ? name : `${name}-outline`) as any} size={24} color={color} />;
    };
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
