import * as Location from 'expo-location';
import { useEffect, useState } from 'react';
import { DEFAULT_PICKUP, Place } from './places';

let cached: Place | null = null;

/** The rider's current location as a pickup place. Falls back to downtown Dallas. */
export function useCurrentPlace(): Place {
  const [place, setPlace] = useState<Place>(cached ?? DEFAULT_PICKUP);
  useEffect(() => {
    if (cached) return;
    let alive = true;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') return;
      const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
      const coord = { latitude: pos.coords.latitude, longitude: pos.coords.longitude };
      let address = `${coord.latitude.toFixed(4)}, ${coord.longitude.toFixed(4)}`;
      try {
        const [a] = await Location.reverseGeocodeAsync(coord);
        if (a) address = [a.streetNumber && a.street ? `${a.streetNumber} ${a.street}` : a.street ?? a.name, a.city, a.region].filter(Boolean).join(', ');
      } catch {}
      cached = { id: 'current', name: 'Current location', address, coord };
      if (alive) setPlace(cached);
    })().catch(() => {});
    return () => { alive = false; };
  }, []);
  return place;
}
