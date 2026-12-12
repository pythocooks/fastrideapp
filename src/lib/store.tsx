import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { DEFAULT_PICKUP, LatLng, Place } from './places';
import { FareLine, VehicleId } from './pricing';

export type PaymentMethod = { id: string; kind: 'card' | 'apple_pay' | 'corporate' | 'cash'; label: string; detail: string };

export type Driver = {
  name: string;
  initials: string;
  rating: number;
  trips: number;
  years: number;
  vehicle: string;
  color: string;
  plate: string;
  phone: string;
};

export type TripStatus = 'scheduled' | 'searching' | 'assigned' | 'arrived' | 'in_progress' | 'completed' | 'canceled';

export type Trip = {
  id: string;
  kind: 'transfer' | 'hourly';
  pickup: Place;
  dropoff?: Place;
  stops?: Place[];
  vehicleId: VehicleId;
  total: number;
  lines: FareLine[];
  hours?: number;
  passengers: number;
  flightNumber?: string;
  notes?: string;
  paymentId: string;
  createdAt: number;
  scheduledAt?: number;
  status: TripStatus;
  driver?: Driver;
  /** 0..1 progress of the current leg (driver → pickup, then pickup → dropoff). */
  progress: number;
  etaMin?: number;
  rating?: number;
  tip?: number;
  miles?: number;
  minutes?: number;
};

export type User = { name: string; phone: string; email: string; memberSince: number };

export type Message = { id: string; from: 'me' | 'driver'; text: string; at: number };

type State = {
  user: User | null;
  payments: PaymentMethod[];
  defaultPaymentId: string;
  saved: Place[];
  trips: Trip[];
  activeTripId: string | null;
  promo: { code: string; pct: number } | null;
  messages: Record<string, Message[]>;
  trustedContacts: { name: string; phone: string }[];
};

const DRIVERS: Driver[] = [
  { name: 'Marcus W.', initials: 'MW', rating: 4.98, trips: 3412, years: 9, vehicle: 'Chevrolet Suburban', color: 'Black', plate: 'FRD 2214', phone: '+14699960411' },
  { name: 'Elena R.', initials: 'ER', rating: 4.97, trips: 2087, years: 6, vehicle: 'Cadillac Escalade', color: 'Black', plate: 'FRD 7781', phone: '+14699960411' },
  { name: 'James T.', initials: 'JT', rating: 4.99, trips: 4630, years: 12, vehicle: 'Mercedes-Benz Sprinter', color: 'Obsidian Black', plate: 'FRD 5530', phone: '+14699960411' },
];

const initial: State = {
  user: null,
  payments: [
    { id: 'pm_apple', kind: 'apple_pay', label: 'Apple Pay', detail: 'Default' },
    { id: 'pm_visa', kind: 'card', label: 'Visa', detail: '•••• 4242' },
    { id: 'pm_corp', kind: 'corporate', label: 'Business account', detail: 'Invoice monthly' },
  ],
  defaultPaymentId: 'pm_apple',
  saved: [
    { id: 'home', name: 'Home', address: '4512 Lemmon Ave, Dallas, TX', coord: { latitude: 32.8168, longitude: -96.8099 }, kind: 'home' },
    { id: 'work', name: 'Work', address: '2200 Ross Ave, Dallas, TX', coord: { latitude: 32.7871, longitude: -96.7978 }, kind: 'work', zone: 'downtown-dallas' },
  ],
  trips: [],
  activeTripId: null,
  promo: null,
  messages: {},
  trustedContacts: [],
};

const PROMOS: Record<string, number> = { WELCOME10: 0.1, DFW15: 0.15 };

const KEY = 'fastride.state.v1';
const uid = () => Math.random().toString(36).slice(2, 10);

const atHour = (ts: number, h: number, m: number) => { const d = new Date(ts); d.setHours(h, m, 0, 0); return d.getTime(); };

function seedHistory(): Trip[] {
  const day = 86400000;
  const now = Date.now();
  const mk = (p: Partial<Trip>): Trip => ({
    id: uid(), kind: 'transfer', passengers: 1, paymentId: 'pm_visa', progress: 1, status: 'completed',
    pickup: DEFAULT_PICKUP, vehicleId: 'suburban', total: 165, lines: [], createdAt: now, ...p,
  } as Trip);
  return [
    mk({ createdAt: atHour(now - 2 * day, 7, 40), pickup: { id: 'downtown', name: 'The Adolphus Hotel', address: '1321 Commerce St, Dallas, TX', coord: { latitude: 32.7799, longitude: -96.7995 }, zone: 'downtown-dallas' }, dropoff: { id: 'dfw', name: 'DFW International Airport', address: 'Terminal D', coord: { latitude: 32.8998, longitude: -97.0403 }, zone: 'dfw-airport' }, total: 165, lines: [{ label: 'Flat airport rate', amount: 165 }], tip: 25, rating: 5, driver: DRIVERS[0], miles: 20.9, minutes: 34 }),
    mk({ createdAt: atHour(now - 9 * day, 16, 15), vehicleId: 'escalade', pickup: { id: 'star', name: 'The Star in Frisco', address: '1 Cowboys Way, Frisco, TX', coord: { latitude: 33.1103, longitude: -96.8287 }, zone: 'frisco' }, dropoff: { id: 'dal', name: 'Dallas Love Field', address: '8008 Herb Kelleher Way', coord: { latitude: 32.8471, longitude: -96.8518 }, zone: 'love-field' }, total: 262, lines: [{ label: 'Flat airport rate', amount: 262 }], tip: 40, rating: 5, driver: DRIVERS[1], miles: 23.4, minutes: 38 }),
    mk({ createdAt: atHour(now - 21 * day, 18, 0), kind: 'hourly', vehicleId: 'sprinter', hours: 6, total: 1188, lines: [{ label: '6 hr × $165/hr', amount: 990 }, { label: 'Chauffeur gratuity (20%)', amount: 198 }], pickup: { id: 'uptown', name: 'Uptown Dallas', address: 'McKinney Ave, Dallas, TX', coord: { latitude: 32.8007, longitude: -96.8014 } }, passengers: 10, driver: DRIVERS[2], rating: 5 }),
  ];
}

type Ctx = State & {
  ready: boolean;
  signIn: (u: Omit<User, 'memberSince'>) => void;
  signOut: () => void;
  updateUser: (u: Partial<User>) => void;
  requestTrip: (t: Omit<Trip, 'id' | 'createdAt' | 'status' | 'progress'>) => Trip;
  cancelTrip: (id: string) => void;
  rateTrip: (id: string, rating: number, tip: number) => void;
  setDefaultPayment: (id: string) => void;
  addCard: (last4: string, brand: string) => void;
  applyPromo: (code: string) => boolean;
  savePlace: (p: Place) => void;
  removePlace: (id: string) => void;
  sendMessage: (tripId: string, text: string) => void;
  addTrustedContact: (c: { name: string; phone: string }) => void;
  activeTrip: Trip | null;
  driverPosition: (t: Trip) => LatLng | null;
};

const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>(initial);
  const [ready, setReady] = useState(false);
  const timers = useRef<ReturnType<typeof setInterval>[]>([]);

  useEffect(() => {
    AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) {
          const s = JSON.parse(raw) as State;
          // An in-flight simulated ride cannot resume after relaunch.
          s.trips = s.trips.map((t) => (['searching', 'assigned', 'arrived', 'in_progress'].includes(t.status) ? { ...t, status: 'canceled' } : t));
          s.activeTripId = null;
          setState({ ...initial, ...s });
        }
      })
      .finally(() => setReady(true));
    return () => timers.current.forEach(clearInterval);
  }, []);

  useEffect(() => {
    if (ready) AsyncStorage.setItem(KEY, JSON.stringify(state)).catch(() => {});
  }, [state, ready]);

  const patchTrip = useCallback((id: string, fn: (t: Trip) => Partial<Trip>) => {
    setState((s) => ({ ...s, trips: s.trips.map((t) => (t.id === id ? { ...t, ...fn(t) } : t)) }));
  }, []);

  /**
   * Dispatch simulation. Stands in for the dispatch backend: matches a
   * chauffeur, drives to the pickup, then to the destination.
   */
  const simulate = useCallback(
    (trip: Trip) => {
      const driver = DRIVERS[trip.vehicleId === 'escalade' ? 1 : trip.vehicleId === 'sprinter' ? 2 : 0];
      let tick = 0;
      const t = setInterval(() => {
        tick++;
        setState((s) => {
          const cur = s.trips.find((x) => x.id === trip.id);
          if (!cur || cur.status === 'canceled' || cur.status === 'completed') {
            clearInterval(t);
            return s;
          }
          let next: Partial<Trip> = {};
          if (cur.status === 'searching' && tick >= 4) next = { status: 'assigned', driver, progress: 0, etaMin: 6 };
          else if (cur.status === 'assigned') {
            const p = Math.min(1, cur.progress + 0.025);
            next = p >= 1 ? { status: 'arrived', progress: 1, etaMin: 0 } : { progress: p, etaMin: Math.max(1, Math.ceil(6 * (1 - p))) };
          } else if (cur.status === 'arrived' && tick % 12 === 0) next = { status: 'in_progress', progress: 0, etaMin: cur.minutes ?? 20 };
          else if (cur.status === 'in_progress') {
            const p = Math.min(1, cur.progress + 0.02);
            next = p >= 1 ? { status: 'completed', progress: 1, etaMin: 0 } : { progress: p, etaMin: Math.max(1, Math.ceil((cur.minutes ?? 20) * (1 - p))) };
          }
          if (next.status === 'assigned') {
            const msg: Message = { id: uid(), from: 'driver', text: `Hi, this is ${driver.name.split(' ')[0]} with Fast-Ride. I'm on my way in a ${driver.color.toLowerCase()} ${driver.vehicle}.`, at: Date.now() };
            return { ...s, trips: s.trips.map((x) => (x.id === cur.id ? { ...x, ...next } : x)), messages: { ...s.messages, [cur.id]: [msg] } };
          }
          return { ...s, trips: s.trips.map((x) => (x.id === cur.id ? { ...x, ...next } : x)) };
        });
      }, 1000);
      timers.current.push(t);
    },
    [],
  );

  const value = useMemo<Ctx>(() => {
    const activeTrip = state.trips.find((t) => t.id === state.activeTripId) ?? null;
    return {
      ...state,
      ready,
      activeTrip,
      signIn: (u) => setState((s) => ({ ...s, user: { ...u, memberSince: Date.now() }, trips: s.trips.length ? s.trips : seedHistory() })),
      signOut: () => setState({ ...initial }),
      updateUser: (u) => setState((s) => (s.user ? { ...s, user: { ...s.user, ...u } } : s)),
      requestTrip: (t) => {
        const trip: Trip = { ...t, id: uid(), createdAt: Date.now(), status: t.scheduledAt ? 'scheduled' : 'searching', progress: 0 };
        setState((s) => ({ ...s, trips: [trip, ...s.trips], activeTripId: t.scheduledAt ? s.activeTripId : trip.id, promo: null }));
        if (!t.scheduledAt) simulate(trip);
        return trip;
      },
      cancelTrip: (id) => setState((s) => ({ ...s, trips: s.trips.map((t) => (t.id === id ? { ...t, status: 'canceled' } : t)), activeTripId: s.activeTripId === id ? null : s.activeTripId })),
      rateTrip: (id, rating, tip) => {
        patchTrip(id, () => ({ rating, tip }));
        setState((s) => ({ ...s, activeTripId: s.activeTripId === id ? null : s.activeTripId }));
      },
      setDefaultPayment: (id) => setState((s) => ({ ...s, defaultPaymentId: id })),
      addCard: (last4, brand) => setState((s) => ({ ...s, payments: [...s.payments, { id: 'pm_' + uid(), kind: 'card', label: brand, detail: '•••• ' + last4 }] })),
      applyPromo: (code) => {
        const pct = PROMOS[code.trim().toUpperCase()];
        if (!pct) return false;
        setState((s) => ({ ...s, promo: { code: code.trim().toUpperCase(), pct } }));
        return true;
      },
      savePlace: (p) => setState((s) => ({ ...s, saved: [...s.saved.filter((x) => x.id !== p.id), p] })),
      removePlace: (id) => setState((s) => ({ ...s, saved: s.saved.filter((x) => x.id !== id) })),
      sendMessage: (tripId, text) => {
        setState((s) => ({ ...s, messages: { ...s.messages, [tripId]: [...(s.messages[tripId] ?? []), { id: uid(), from: 'me', text, at: Date.now() }] } }));
        setTimeout(() => {
          setState((s) => ({ ...s, messages: { ...s.messages, [tripId]: [...(s.messages[tripId] ?? []), { id: uid(), from: 'driver', text: 'Got it, thank you!', at: Date.now() }] } }));
        }, 2500);
      },
      addTrustedContact: (c) => setState((s) => ({ ...s, trustedContacts: [...s.trustedContacts, c] })),
      driverPosition: (t) => {
        if (!t.driver) return null;
        const lerp = (a: LatLng, b: LatLng, p: number) => ({ latitude: a.latitude + (b.latitude - a.latitude) * p, longitude: a.longitude + (b.longitude - a.longitude) * p });
        if (t.status === 'assigned') {
          const start = { latitude: t.pickup.coord.latitude + 0.018, longitude: t.pickup.coord.longitude - 0.022 };
          return lerp(start, t.pickup.coord, t.progress);
        }
        if (t.status === 'arrived') return t.pickup.coord;
        if (t.status === 'in_progress' && t.dropoff) return lerp(t.pickup.coord, t.dropoff.coord, t.progress);
        if (t.status === 'completed') return (t.dropoff ?? t.pickup).coord;
        return null;
      },
    };
  }, [state, ready, simulate, patchTrip]);

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const c = useContext(StoreContext);
  if (!c) throw new Error('useStore outside provider');
  return c;
}

/** Booking draft shared between search → options → confirm screens. */
type Draft = {
  pickup: Place;
  dropoff: Place | null;
  stops: Place[];
  scheduledAt: number | null;
  mode: 'transfer' | 'hourly';
  flightNumber: string;
  notes: string;
  passengers: number;
};
const DraftContext = createContext<{ draft: Draft; setDraft: (p: Partial<Draft>) => void; resetDraft: () => void } | null>(null);
const initialDraft: Draft = { pickup: DEFAULT_PICKUP, dropoff: null, stops: [], scheduledAt: null, mode: 'transfer', flightNumber: '', notes: '', passengers: 1 };

export function DraftProvider({ children }: { children: React.ReactNode }) {
  const [draft, set] = useState<Draft>(initialDraft);
  const value = useMemo(() => ({ draft, setDraft: (p: Partial<Draft>) => set((d) => ({ ...d, ...p })), resetDraft: () => set(initialDraft) }), [draft]);
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}
export function useDraft() {
  const c = useContext(DraftContext);
  if (!c) throw new Error('useDraft outside provider');
  return c;
}
