export type LatLng = { latitude: number; longitude: number };

export type Place = {
  id: string;
  name: string;
  address: string;
  coord: LatLng;
  kind?: 'airport' | 'fbo' | 'venue' | 'hotel' | 'area' | 'home' | 'work' | 'saved';
  /** Pricing zone used for Fast-Ride's published flat rates. */
  zone?: 'downtown-dallas' | 'frisco' | 'dfw-airport' | 'love-field';
};

// Dallas–Fort Worth service area points of interest.
export const PLACES: Place[] = [
  { id: 'dfw', name: 'DFW International Airport', address: '2400 Aviation Dr, DFW Airport, TX', coord: { latitude: 32.8998, longitude: -97.0403 }, kind: 'airport', zone: 'dfw-airport' },
  { id: 'dal', name: 'Dallas Love Field', address: '8008 Herb Kelleher Way, Dallas, TX', coord: { latitude: 32.8471, longitude: -96.8518 }, kind: 'airport', zone: 'love-field' },
  { id: 'addison', name: 'Addison Airport (FBO)', address: '4505 Claire Chennault St, Addison, TX', coord: { latitude: 32.9686, longitude: -96.8364 }, kind: 'fbo' },
  { id: 'meacham', name: 'Fort Worth Meacham Airport', address: '201 American Concourse, Fort Worth, TX', coord: { latitude: 32.8198, longitude: -97.3624 }, kind: 'fbo' },
  { id: 'downtown', name: 'Downtown Dallas', address: 'Main St & Akard St, Dallas, TX', coord: { latitude: 32.7811, longitude: -96.7988 }, kind: 'area', zone: 'downtown-dallas' },
  { id: 'adolphus', name: 'The Adolphus Hotel', address: '1321 Commerce St, Dallas, TX', coord: { latitude: 32.7799, longitude: -96.7995 }, kind: 'hotel', zone: 'downtown-dallas' },
  { id: 'aac', name: 'American Airlines Center', address: '2500 Victory Ave, Dallas, TX', coord: { latitude: 32.7905, longitude: -96.8103 }, kind: 'venue', zone: 'downtown-dallas' },
  { id: 'frisco', name: 'Frisco Station', address: 'Warren Pkwy, Frisco, TX', coord: { latitude: 33.1065, longitude: -96.8238 }, kind: 'area', zone: 'frisco' },
  { id: 'star', name: 'The Star in Frisco', address: '1 Cowboys Way, Frisco, TX', coord: { latitude: 33.1103, longitude: -96.8287 }, kind: 'venue', zone: 'frisco' },
  { id: 'att', name: 'AT&T Stadium', address: '1 AT&T Way, Arlington, TX', coord: { latitude: 32.7473, longitude: -97.0945 }, kind: 'venue' },
  { id: 'uptown', name: 'Uptown Dallas', address: 'McKinney Ave, Dallas, TX', coord: { latitude: 32.8007, longitude: -96.8014 }, kind: 'area' },
  { id: 'northpark', name: 'NorthPark Center', address: '8687 N Central Expy, Dallas, TX', coord: { latitude: 32.8687, longitude: -96.7737 }, kind: 'venue' },
  { id: 'legacy', name: 'Legacy West, Plano', address: '7800 Windrose Ave, Plano, TX', coord: { latitude: 33.0771, longitude: -96.8243 }, kind: 'area' },
  { id: 'fw-sundance', name: 'Sundance Square, Fort Worth', address: '420 Main St, Fort Worth, TX', coord: { latitude: 32.7555, longitude: -97.3308 }, kind: 'area' },
  { id: 'stockyards', name: 'Fort Worth Stockyards', address: '131 E Exchange Ave, Fort Worth, TX', coord: { latitude: 32.7893, longitude: -97.3473 }, kind: 'venue' },
  { id: 'gaylord', name: 'Gaylord Texan Resort', address: '1501 Gaylord Trail, Grapevine, TX', coord: { latitude: 32.9541, longitude: -97.0626 }, kind: 'hotel' },
  { id: 'highland', name: 'Highland Park Village', address: '47 Highland Park Village, Dallas, TX', coord: { latitude: 32.8361, longitude: -96.8059 }, kind: 'venue' },
];

export const DEFAULT_PICKUP: Place = {
  id: 'current',
  name: 'Current location',
  address: '1717 Main St, Dallas, TX',
  coord: { latitude: 32.7817, longitude: -96.7965 },
  zone: 'downtown-dallas',
};

export function searchPlaces(q: string, extra: Place[] = []): Place[] {
  const all = [...extra, ...PLACES];
  const s = q.trim().toLowerCase();
  if (!s) return all;
  return all.filter((p) => p.name.toLowerCase().includes(s) || p.address.toLowerCase().includes(s));
}

const R = 3958.8; // miles
export function haversineMiles(a: LatLng, b: LatLng) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

/** Rough road distance/time estimate until a routing API is connected. */
export function estimateRoute(a: LatLng, b: LatLng) {
  const miles = Math.max(0.5, haversineMiles(a, b) * 1.28);
  const avgMph = miles < 6 ? 22 : miles < 15 ? 32 : 42;
  const minutes = Math.round((miles / avgMph) * 60 + 4);
  return { miles: Math.round(miles * 10) / 10, minutes };
}
