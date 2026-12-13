import { config } from './config.ts';

export type LatLng = { latitude: number; longitude: number };
export type Place = { id: string; name: string; address: string; coord: LatLng; kind?: string; zone?: string };
export type Route = { miles: number; minutes: number; points: LatLng[]; source: 'google' | 'estimate' };

const R = 3958.8;
export function haversineMiles(a: LatLng, b: LatLng) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export function estimateRoute(a: LatLng, b: LatLng): Route {
  const miles = Math.max(0.5, haversineMiles(a, b) * 1.28);
  const avgMph = miles < 6 ? 22 : miles < 15 ? 32 : 42;
  return { miles: Math.round(miles * 10) / 10, minutes: Math.round((miles / avgMph) * 60 + 4), points: curve(a, b), source: 'estimate' };
}

/** A gentle curve standing in for road geometry when no routing key is configured. */
export function curve(a: LatLng, b: LatLng, n = 40): LatLng[] {
  const dx = b.latitude - a.latitude;
  const dy = b.longitude - a.longitude;
  const c = { latitude: (a.latitude + b.latitude) / 2 - dy * 0.18, longitude: (a.longitude + b.longitude) / 2 + dx * 0.18 };
  return Array.from({ length: n + 1 }, (_, i) => {
    const t = i / n, u = 1 - t;
    return {
      latitude: u * u * a.latitude + 2 * u * t * c.latitude + t * t * b.latitude,
      longitude: u * u * a.longitude + 2 * u * t * c.longitude + t * t * b.longitude,
    };
  });
}

/** Google Routes API when GOOGLE_MAPS_API_KEY is set, otherwise an estimate. */
export async function route(a: LatLng, b: LatLng): Promise<Route> {
  if (!config.googleMapsKey) return estimateRoute(a, b);
  try {
    const res = await fetch('https://routes.googleapis.com/directions/v2:computeRoutes', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': config.googleMapsKey,
        'X-Goog-FieldMask': 'routes.distanceMeters,routes.duration,routes.polyline.encodedPolyline',
      },
      body: JSON.stringify({
        origin: { location: { latLng: a } },
        destination: { location: { latLng: b } },
        travelMode: 'DRIVE',
        routingPreference: 'TRAFFIC_AWARE',
      }),
      signal: AbortSignal.timeout(5000),
    });
    if (!res.ok) throw new Error(`Routes API ${res.status}`);
    const j = (await res.json()) as any;
    const r = j.routes?.[0];
    if (!r) throw new Error('no route');
    return {
      miles: Math.round((r.distanceMeters / 1609.34) * 10) / 10,
      minutes: Math.round(parseInt(r.duration, 10) / 60),
      points: decodePolyline(r.polyline.encodedPolyline),
      source: 'google',
    };
  } catch (e) {
    console.warn('[routes] falling back to estimate:', (e as Error).message);
    return estimateRoute(a, b);
  }
}

export function decodePolyline(s: string): LatLng[] {
  const out: LatLng[] = [];
  let i = 0, lat = 0, lng = 0;
  while (i < s.length) {
    for (const which of [0, 1]) {
      let shift = 0, result = 0, b: number;
      do { b = s.charCodeAt(i++) - 63; result |= (b & 0x1f) << shift; shift += 5; } while (b >= 0x20);
      const d = result & 1 ? ~(result >> 1) : result >> 1;
      if (which === 0) lat += d; else lng += d;
    }
    out.push({ latitude: lat / 1e5, longitude: lng / 1e5 });
  }
  return out;
}

/** Point a fraction p (0..1) of the way along a polyline. */
export function along(points: LatLng[], p: number): LatLng {
  if (points.length === 1 || p <= 0) return points[0];
  if (p >= 1) return points[points.length - 1];
  const segs = points.slice(1).map((pt, i) => haversineMiles(points[i], pt));
  const total = segs.reduce((a, b) => a + b, 0);
  let target = total * p;
  for (let i = 0; i < segs.length; i++) {
    if (target <= segs[i]) {
      const f = segs[i] ? target / segs[i] : 0;
      const a = points[i], b = points[i + 1];
      return { latitude: a.latitude + (b.latitude - a.latitude) * f, longitude: a.longitude + (b.longitude - a.longitude) * f };
    }
    target -= segs[i];
  }
  return points[points.length - 1];
}

export function bearing(a: LatLng, b: LatLng) {
  return ((Math.atan2(b.longitude - a.longitude, (b.latitude - a.latitude) * 1.18) * 180) / Math.PI + 360) % 360;
}

export const isPlace = (p: any): p is Place =>
  p && typeof p.name === 'string' && typeof p.address === 'string' && p.coord &&
  Number.isFinite(p.coord.latitude) && Number.isFinite(p.coord.longitude) &&
  Math.abs(p.coord.latitude) <= 90 && Math.abs(p.coord.longitude) <= 180;

/** Keep only the fields we store; never trust client-supplied zones for pricing. */
export function cleanPlace(p: Place, knownZone?: string): Place {
  return {
    id: String(p.id ?? '').slice(0, 64), name: String(p.name).slice(0, 120), address: String(p.address).slice(0, 200),
    coord: { latitude: Number(p.coord.latitude), longitude: Number(p.coord.longitude) },
    kind: p.kind ? String(p.kind).slice(0, 20) : undefined,
    zone: knownZone,
  };
}
