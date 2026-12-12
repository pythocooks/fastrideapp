import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleProp, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { colors, radius, type } from '../lib/theme';

export type IconName = React.ComponentProps<typeof Ionicons>['name'];

export function Button({ title, onPress, variant = 'primary', icon, disabled, loading, style, small }: {
  title: string; onPress?: () => void; variant?: 'primary' | 'secondary' | 'ghost' | 'danger'; icon?: IconName; disabled?: boolean; loading?: boolean; style?: StyleProp<ViewStyle>; small?: boolean;
}) {
  const bg = variant === 'primary' ? colors.ink : variant === 'secondary' ? colors.surface : variant === 'danger' ? '#FCEBEB' : 'transparent';
  const fg = variant === 'primary' ? colors.white : variant === 'danger' ? colors.danger : colors.text;
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [styles.btn, small && styles.btnSmall, { backgroundColor: bg, opacity: disabled ? 0.4 : pressed ? 0.85 : 1 }, style]}
    >
      {loading ? <ActivityIndicator color={fg} /> : (
        <View style={styles.row}>
          {icon && <Ionicons name={icon} size={small ? 16 : 19} color={fg} style={{ marginRight: 8 }} />}
          <Text style={[styles.btnText, small && { fontSize: 14 }, { color: fg }]}>{title}</Text>
        </View>
      )}
    </Pressable>
  );
}

export function IconCircle({ name, size = 40, bg = colors.surface, color = colors.text, onPress, style }: { name: IconName; size?: number; bg?: string; color?: string; onPress?: () => void; style?: StyleProp<ViewStyle> }) {
  const inner = (
    <View style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Ionicons name={name} size={size * 0.48} color={color} />
    </View>
  );
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} hitSlop={8}>{inner}</Pressable> : inner;
}

export function ListItem({ icon, title, subtitle, right, onPress, chevron, iconBg, titleStyle }: {
  icon?: IconName; title: string; subtitle?: string; right?: React.ReactNode; onPress?: () => void; chevron?: boolean; iconBg?: string; titleStyle?: StyleProp<TextStyle>;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} style={({ pressed }) => [styles.item, pressed && { backgroundColor: colors.surface }]}>
      {icon && <IconCircle name={icon} size={38} bg={iconBg ?? colors.surface} />}
      <View style={{ flex: 1, marginLeft: icon ? 14 : 0 }}>
        <Text style={[type.bodyStrong, titleStyle]} numberOfLines={1}>{title}</Text>
        {subtitle ? <Text style={[type.caption, { marginTop: 2 }]} numberOfLines={2}>{subtitle}</Text> : null}
      </View>
      {right}
      {chevron && <Ionicons name="chevron-forward" size={18} color={colors.textFaint} />}
    </Pressable>
  );
}

export const Divider = ({ inset = 0 }: { inset?: number }) => <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginLeft: inset }} />;

export function SectionTitle({ children, style }: { children: React.ReactNode; style?: StyleProp<TextStyle> }) {
  return <Text style={[type.heading, { marginTop: 24, marginBottom: 8 }, style]}>{children}</Text>;
}

export function Header({ title, right, onBack, transparent }: { title?: string; right?: React.ReactNode; onBack?: () => void; transparent?: boolean }) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.header, { paddingTop: insets.top + 6 }, !transparent && { backgroundColor: colors.bg }]}>
      <IconCircle name="arrow-back" bg={transparent ? colors.white : 'transparent'} onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} style={transparent ? styles.shadow : undefined} />
      <Text style={[type.heading, { flex: 1, textAlign: 'center' }]} numberOfLines={1}>{title}</Text>
      <View style={{ minWidth: 40, alignItems: 'flex-end' }}>{right}</View>
    </View>
  );
}

export function Avatar({ initials, size = 48, dark = true }: { initials: string; size?: number; dark?: boolean }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: dark ? colors.ink : colors.surfaceAlt, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ color: dark ? colors.white : colors.text, fontWeight: '700', fontSize: size * 0.36 }}>{initials}</Text>
    </View>
  );
}

export function Logo({ height = 120 }: { height?: number }) {
  return <Image source={require('../../assets/logo-white.png')} style={{ height, width: height * (363 / 300) }} resizeMode="contain" accessibilityLabel="Fast-Ride.com logo" />;
}

export function Pill({ label, active, onPress, icon }: { label: string; active?: boolean; onPress?: () => void; icon?: IconName }) {
  return (
    <Pressable onPress={onPress} style={[styles.pill, active && { backgroundColor: colors.ink }]}>
      {icon && <Ionicons name={icon} size={15} color={active ? colors.white : colors.text} style={{ marginRight: 6 }} />}
      <Text style={{ fontWeight: '600', fontSize: 14, color: active ? colors.white : colors.text }}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export const shadow = {
  shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 8,
};

const styles = StyleSheet.create({
  btn: { height: 54, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18 },
  btnSmall: { height: 40, borderRadius: radius.pill, paddingHorizontal: 14 },
  btnText: { fontSize: 16, fontWeight: '700' },
  row: { flexDirection: 'row', alignItems: 'center' },
  item: { flexDirection: 'row', alignItems: 'center', paddingVertical: 12, paddingHorizontal: 0, minHeight: 60 },
  header: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, paddingBottom: 8 },
  shadow,
  pill: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, height: 36, borderRadius: radius.pill, backgroundColor: colors.surface, marginRight: 8 },
  card: { backgroundColor: colors.white, borderRadius: radius.lg, padding: 16, borderWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
});
