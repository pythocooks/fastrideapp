import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';
import { Button, Divider, Header, ListItem } from '../components/ui';
import { paymentIcon } from '../lib/format';
import { useStore } from '../lib/store';
import { colors } from '../lib/theme';

export default function Payment() {
  const { payments, defaultPaymentId, setDefaultPayment } = useStore();
  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Header title="Payment" />
      <View style={{ paddingHorizontal: 20 }}>
        {payments.map((p) => (
          <View key={p.id}>
            <ListItem
              icon={paymentIcon(p.kind)}
              title={p.label}
              subtitle={p.detail}
              onPress={() => { setDefaultPayment(p.id); router.back(); }}
              right={p.id === defaultPaymentId ? <Ionicons name="checkmark-circle" size={22} color={colors.ink} /> : null}
            />
            <Divider inset={52} />
          </View>
        ))}
        <Button title="Add payment method" variant="secondary" icon="add" onPress={() => router.push('/wallet')} style={{ marginTop: 16 }} />
      </View>
    </View>
  );
}
