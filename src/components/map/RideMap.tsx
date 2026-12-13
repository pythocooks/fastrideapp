import React, { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import MapView, { Marker, Polyline } from 'react-native-maps';
import { colors } from '../../lib/theme';
import { DEFAULT_PICKUP } from '../../lib/places';
import { CarGlyph } from './CarGlyph';
import { RideMapProps, ambientCarPositions, bearing, routePoints } from './shared';

// iOS: Apple Maps via react-native-maps.
export default function RideMap({ pickup, dropoff, driver, ambientCars, bottomInset = 0, topInset = 0, center, route: routeProp, cars: extraCars = [] }: RideMapProps) {
  const ref = useRef<MapView>(null);
  const focus = center ?? pickup ?? DEFAULT_PICKUP.coord;
  const route = useMemo(() => (pickup && dropoff ? (routeProp?.length ? routeProp : routePoints(pickup, dropoff)) : []), [pickup, dropoff, routeProp]);
  const cars = useMemo(() => (ambientCars ? ambientCarPositions(focus) : []), [ambientCars, focus]);

  useEffect(() => {
    const pts = [pickup, dropoff, driver].filter(Boolean) as { latitude: number; longitude: number }[];
    if (pts.length > 1) {
      ref.current?.fitToCoordinates(pts, { edgePadding: { top: topInset + 60, bottom: bottomInset + 40, left: 50, right: 50 }, animated: true });
    } else {
      ref.current?.animateToRegion({ ...focus, latitudeDelta: 0.035, longitudeDelta: 0.035 }, 400);
    }
  }, [pickup, dropoff, driver, bottomInset, topInset]);

  return (
    <View style={StyleSheet.absoluteFill}>
      <MapView
        ref={ref}
        style={StyleSheet.absoluteFill}
        initialRegion={{ ...focus, latitudeDelta: 0.035, longitudeDelta: 0.035 }}
        showsUserLocation
        showsPointsOfInterests={false}
        showsCompass={false}
        mapType="mutedStandard"
        userInterfaceStyle="light"
        mapPadding={{ top: topInset, bottom: bottomInset, left: 0, right: 0 }}
      >
        {route.length > 0 && <Polyline coordinates={route} strokeColor={colors.ink} strokeWidth={4} />}
        {pickup && (
          <Marker coordinate={pickup} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.pickup}><View style={styles.pickupDot} /></View>
          </Marker>
        )}
        {dropoff && (
          <Marker coordinate={dropoff} anchor={{ x: 0.5, y: 0.5 }}>
            <View style={styles.dropoff}><View style={styles.dropoffDot} /></View>
          </Marker>
        )}
        {cars.map((c, i) => (
          <Marker key={i} coordinate={c} anchor={{ x: 0.5, y: 0.5 }} flat rotation={c.heading}>
            <CarGlyph />
          </Marker>
        ))}
        {extraCars.map((c) => (
          <Marker key={c.id} coordinate={c} anchor={{ x: 0.5, y: 0.5 }} flat rotation={c.heading ?? 0}>
            <CarGlyph />
          </Marker>
        ))}
        {driver && (
          <Marker coordinate={driver} anchor={{ x: 0.5, y: 0.5 }} flat rotation={pickup ? bearing(driver, dropoff ?? pickup) : 0}>
            <CarGlyph />
          </Marker>
        )}
      </MapView>
    </View>
  );
}

const styles = StyleSheet.create({
  pickup: { width: 22, height: 22, borderRadius: 11, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  pickupDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.white },
  dropoff: { width: 22, height: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  dropoffDot: { width: 8, height: 8, backgroundColor: colors.white },
});
