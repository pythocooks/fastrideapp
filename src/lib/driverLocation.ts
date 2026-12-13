import * as Location from 'expo-location';
import { useEffect, useRef, useState } from 'react';
import { LatLng } from './places';

/**
 * While the chauffeur is online, watch GPS and report it to the backend
 * (every ~5 s / 25 m). Dispatch uses it to pick the nearest chauffeur and the
 * rider sees the car approach. Returns the latest fix, or null.
 */
export function useDriverLocation(online: boolean, send: (p: LatLng & { heading?: number | null }) => unknown) {
  const [pos, setPos] = useState<(LatLng & { heading?: number | null }) | null>(null);
  const [denied, setDenied] = useState(false);
  const sendRef = useRef(send);
  useEffect(() => { sendRef.current = send; }, [send]);
  useEffect(() => {
    if (!online) return;
    let sub: Location.LocationSubscription | null = null;
    let alive = true;
    (async () => {
      const { status } = await Location.requestForegroundPermissionsAsync();
      if (status !== 'granted') { setDenied(true); return; }
      setDenied(false);
      sub = await Location.watchPositionAsync({ accuracy: Location.Accuracy.High, timeInterval: 5000, distanceInterval: 25 }, (l) => {
        if (!alive) return;
        const p = { latitude: l.coords.latitude, longitude: l.coords.longitude, heading: l.coords.heading != null && l.coords.heading >= 0 ? l.coords.heading : null };
        setPos(p);
        sendRef.current(p);
      });
      if (!alive) sub.remove();
    })().catch(() => setDenied(true));
    return () => { alive = false; sub?.remove(); };
  }, [online]);
  return { pos, denied };
}
