import React from 'react';
import { Text, View } from 'react-native';
import { StaffAccount } from '../../../components/AccountScreen';
import { useStore } from '../../../lib/store';
import { colors, radius, type } from '../../../lib/theme';

export default function DriverAccount() {
  const { driver } = useStore();
  return (
    <StaffAccount>
      {driver && (
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.lg, padding: 16, marginBottom: 12 }}>
          <Text style={type.caption}>Vehicle</Text>
          <Text style={type.heading}>{driver.color} {driver.vehicle}</Text>
          <Text style={[type.body, { marginTop: 2 }]}>Plate {driver.plate} · {driver.trips} rides · {driver.years} yrs with Fast-Ride</Text>
        </View>
      )}
    </StaffAccount>
  );
}
