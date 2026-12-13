export type LatLng = { latitude: number; longitude: number };

export type Place = {
  id: string;
  name: string;
  address: string;
  coord: LatLng;
  kind?: 'airport' | 'fbo' | 'venue' | 'hotel' | 'area' | 'home' | 'work' | 'saved' | string;
  zone?: string;
};

/** Fallback pickup until the device reports a location (downtown Dallas). */
export const DEFAULT_PICKUP: Place = {
  id: 'current',
  name: 'Current location',
  address: '1717 Main St, Dallas, TX',
  coord: { latitude: 32.7817, longitude: -96.7965 },
};

export const DFW_AIRPORT: Place = { id: 'dfw', name: 'DFW International Airport', address: '2400 Aviation Dr, DFW Airport, TX', coord: { latitude: 32.8998, longitude: -97.0403 }, kind: 'airport' };
