import { router } from 'expo-router';
import React from 'react';
import { Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { initialsOf } from '../lib/format';
import { useStore } from '../lib/store';
import { brand, colors, type } from '../lib/theme';
import { Avatar, Divider, ListItem } from './ui';

/** Account tab for chauffeurs and ops. */
export function StaffAccount({ children }: { children?: React.ReactNode }) {
  const insets = useSafeAreaInsets();
  const { user, signOut } = useStore();
  return (
    <ScrollView style={{ flex: 1, backgroundColor: colors.bg }} contentContainerStyle={{ paddingTop: insets.top + 16, paddingHorizontal: 20, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', marginBottom: 18 }}>
        <View style={{ flex: 1 }}>
          <Text style={type.display}>{user?.name}</Text>
          <Text style={type.caption}>{user?.role === 'admin' ? 'Fast-Ride operations' : `Chauffeur · ★ ${(user?.rating ?? 5).toFixed(2)}`}</Text>
        </View>
        <Avatar initials={initialsOf(user?.name ?? '')} size={64} />
      </View>
      {children}
      <ListItem icon="person-outline" title="Personal info" subtitle={`${user?.phone ?? ''}${user?.email ? ` · ${user.email}` : ''}`} onPress={() => router.push('/profile')} chevron />
      <Divider inset={52} />
      <ListItem icon="call-outline" title="Fast-Ride office" subtitle={brand.phone} onPress={() => Linking.openURL(`tel:${brand.phoneE164}`)} chevron />
      <Divider inset={52} />
      <ListItem icon="mail-outline" title="Email" subtitle={brand.email} onPress={() => Linking.openURL(`mailto:${brand.email}`)} chevron />
      <Pressable onPress={async () => { await signOut(); router.replace('/welcome'); }} style={{ marginTop: 24 }}>
        <Text style={{ color: colors.danger, fontWeight: '700', fontSize: 16 }}>Sign out</Text>
      </Pressable>
      <Text style={[type.caption, { marginTop: 24 }]}>{brand.name} v1.0 · {brand.legalName}</Text>
    </ScrollView>
  );
}
