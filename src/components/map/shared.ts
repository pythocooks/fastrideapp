import { LatLng } from '../../lib/places';

export type RideMapProps = {
  pickup?: LatLng | null;
  dropoff?: LatLng | null;
  driver?: LatLng | null;
  /** Show nearby available vehicles (home screen). */
  ambientCars?: boolean;
  /** Pixels of the map hidden under the bottom sheet, used when fitting. */
  bottomInset?: number;
  topInset?: number;
  routeProgress?: number; // 0..1 portion of route already driven
  center?: LatLng;
  /** Road geometry from the backend; a curve is drawn when absent. */
  route?: LatLng[];
  /** Extra vehicles to draw (ops map). */
  cars?: (LatLng & { heading?: number | null; id: string })[];
};

/** Gently curved route between two points until a directions API is connected. */
export function routePoints(a: LatLng, b: LatLng, n = 40): LatLng[] {
  const mx = (a.latitude + b.latitude) / 2;
  const my = (a.longitude + b.longitude) / 2;
  const dx = b.latitude - a.latitude;
  const dy = b.longitude - a.longitude;
  const c = { latitude: mx - dy * 0.18, longitude: my + dx * 0.18 };
  const pts: LatLng[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push({
      latitude: u * u * a.latitude + 2 * u * t * c.latitude + t * t * b.latitude,
      longitude: u * u * a.longitude + 2 * u * t * c.longitude + t * t * b.longitude,
    });
  }
  return pts;
}

export function ambientCarPositions(center: LatLng): (LatLng & { heading: number })[] {
  const offs = [
    [0.006, -0.008, 40], [-0.007, 0.004, 200], [0.011, 0.009, 120], [-0.004, -0.012, 300], [0.002, 0.014, 80],
  ];
  return offs.map(([a, b, h]) => ({ latitude: center.latitude + a, longitude: center.longitude + b, heading: h }));
}

export function bearing(a: LatLng, b: LatLng) {
  const y = b.longitude - a.longitude;
  const x = (b.latitude - a.latitude) * 1.18;
  return (Math.atan2(y, x) * 180) / Math.PI;
}
