import * as WebBrowser from 'expo-web-browser';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { ApiError, api, connectLive, tokenStore } from './api';
import { DEFAULT_PICKUP, LatLng, Place } from './places';
import { FareLine, Vehicle, VehicleId } from './pricing';

export type Role = 'rider' | 'driver' | 'admin';
export type User = { id: string; name: string; email: string; phone: string; role: Role; rating: number; businessAccount: boolean; memberSince: number };
export type DriverProfile = { vehicleId: VehicleId; vehicle: string; color: string; plate: string; years: number; trips: number; online: boolean };

export type TripStatus = 'awaiting_payment' | 'pending' | 'assigned' | 'en_route' | 'arrived' | 'in_progress' | 'completed' | 'canceled';
export type TripDriver = { id: string; name: string; fullName?: string; initials: string; rating: number; trips: number; years: number; vehicle: string; color: string; plate: string; phone: string; location?: LatLng & { heading?: number } };
export type Trip = {
  id: string;
  kind: 'transfer' | 'hourly';
  status: TripStatus;
  pickup: Place;
  dropoff?: Place;
  vehicleId: VehicleId;
  passengers: number;
  hours?: number;
  flightNumber?: string;
  notes?: string;
  paymentMethod: 'card' | 'business';
  total: number;
  lines: FareLine[];
  miles?: number;
  minutes?: number;
  route?: LatLng[];
  promoCode?: string;
  pin?: string;
  progress: number;
  etaMin?: number;
  rating?: number;
  tip: number;
  scheduledAt?: number;
  createdAt: number;
  requestedAt?: number;
  assignedAt?: number;
  completedAt?: number;
  canceledAt?: number;
  canceledBy?: string;
  paid: boolean;
  payments?: { purpose: 'fare' | 'tip'; status: string; amount: number; needsReview: boolean }[];
  driver?: TripDriver;
  rider?: { id: string; name: string; initials: string; rating: number; phone: string };
};
export type Message = { id: string; thread: string; senderId: string; senderName: string; senderRole: Role; text: string; at: number };
export type OpsDriver = {
  id: string; name: string; phone: string; rating: number; vehicleId: VehicleId; vehicle: string; color: string; plate: string;
  online: boolean; simulated: boolean; connected: boolean; location: (LatLng & { heading?: number }) | null; locationAt: number | null;
  state: 'offline' | 'available' | 'on_trip'; currentTripId: string | null; assignedCount: number;
};
export type Thread = { thread: string; driverId: string; driverName: string; online: boolean; last: Message | null; unread: number };
export type Notice = { id: number; title: string; body: string; data?: any };
export type Quote = { vehicleId: VehicleId; total: number; lines: FareLine[]; flatRate: boolean; miles: number; minutes: number };

type State = {
  ready: boolean;
  user: User | null;
  driver: DriverProfile | null;
  vehicles: Vehicle[];
  paymentsMode: 'mock' | 'sandbox' | 'production';
  saved: Place[];
  contacts: { id: string; name: string; phone: string }[];
  promo: { code: string; pct: number } | null;
  trips: Record<string, Trip>;
  messages: Record<string, Message[]>;
  drivers: Record<string, OpsDriver>;
  threads: Thread[];
  notice: Notice | null;
  live: boolean;
};

const empty: State = {
  ready: false, user: null, driver: null, vehicles: [], paymentsMode: 'mock', saved: [], contacts: [], promo: null,
  trips: {}, messages: {}, drivers: {}, threads: [], notice: null, live: false,
};

const SOON = 60 * 60000;
export const isLive = (t: Trip) =>
  ['en_route', 'arrived', 'in_progress'].includes(t.status) || (['pending', 'assigned'].includes(t.status) && (!t.scheduledAt || t.scheduledAt - Date.now() < SOON));

export const paymentReturnUrl = () => (Platform.OS === 'web' ? `${globalThis.location?.origin}/payment-complete` : 'fastride://payment-complete');

function useStoreValue() {
  const [s, setS] = useState<State>(empty);
  const set = useCallback((p: Partial<State> | ((s: State) => Partial<State>)) => setS((cur) => ({ ...cur, ...(typeof p === 'function' ? p(cur) : p) })), []);
  const paymentWaiter = useRef<{ tripId: string; purpose: 'fare' | 'tip' } | null>(null);
  const noticeId = useRef(0);

  const mergeTrips = (list: Trip[]) => set((cur) => ({ trips: { ...cur.trips, ...Object.fromEntries(list.map((t) => [t.id, t])) } }));

  const loadAll = useCallback(async (user: User) => {
    const [cat, trips] = await Promise.all([api('GET', '/catalog'), api<{ trips: Trip[] }>('GET', '/trips')]);
    const patch: Partial<State> = { vehicles: cat.vehicles, paymentsMode: cat.payments.mode, trips: Object.fromEntries(trips.trips.map((t) => [t.id, t])) };
    if (user.role === 'rider') {
      const [pl, ct, pr] = await Promise.all([api('GET', '/me/places'), api('GET', '/me/contacts'), api('GET', '/me/promo')]);
      Object.assign(patch, { saved: pl.places, contacts: ct.contacts, promo: pr.promo });
    }
    if (user.role === 'admin') {
      const b = await api('GET', '/admin/board');
      const all = [...b.pending, ...b.active, ...b.scheduled, ...b.recent] as Trip[];
      patch.trips = { ...patch.trips, ...Object.fromEntries(all.map((t) => [t.id, t])) };
      patch.drivers = Object.fromEntries((b.drivers as OpsDriver[]).map((d) => [d.id, d]));
    }
    if (user.role !== 'rider') patch.threads = (await api('GET', '/threads')).threads;
    set(patch);
  }, [set]);

  const loadMe = useCallback(async () => {
    const me = await api<{ user: User; driver?: DriverProfile }>('GET', '/me');
    set({ user: me.user, driver: me.driver ?? null });
    return me.user;
  }, [set]);

  // Boot: restore session.
  useEffect(() => {
    (async () => {
      const t = await tokenStore.load();
      if (t) {
        try { const u = await loadMe(); if (u.name) await loadAll(u); } catch (e) { if (e instanceof ApiError && e.status === 401) await tokenStore.save(null); }
      }
      set({ ready: true });
    })();
  }, []);

  // Live updates while signed in.
  useEffect(() => {
    if (!s.user?.name) return;
    const user = s.user;
    let first = true;
    return connectLive(
      (e) => {
        if (e.type === 'trip') {
          if (e.trip.removed) { set((cur) => { const trips = { ...cur.trips }; delete trips[e.trip.id]; return { trips }; }); return; }
          const t = e.trip as Trip;
          mergeTrips([t]);
          const w = paymentWaiter.current;
          if (w && w.tripId === t.id && (w.purpose === 'fare' ? t.paid : true) && Platform.OS !== 'web') {
            if (w.purpose === 'fare' && t.paid) { paymentWaiter.current = null; WebBrowser.dismissBrowser(); }
          }
        } else if (e.type === 'message') {
          set((cur) => {
            const list = cur.messages[e.thread] ?? [];
            if (list.some((m) => m.id === e.message.id)) return {};
            const threads = cur.threads.map((th) => (th.thread === e.thread ? { ...th, last: e.message, unread: e.message.senderId === user.id ? th.unread : th.unread + 1 } : th));
            return { messages: { ...cur.messages, [e.thread]: [...list, e.message] }, threads };
          });
        } else if (e.type === 'driver') {
          set((cur) => ({ drivers: { ...cur.drivers, [e.driver.id]: e.driver } }));
        } else if (e.type === 'notify') {
          set({ notice: { id: ++noticeId.current, title: e.title, body: e.body, data: e.data } });
        }
      },
      () => { set({ live: true }); if (!first) loadAll(user).catch(() => {}); first = false; },
    );
  }, [s.user?.id, s.user?.name]);

  const actions = useMemo(() => ({
    // ----- Auth -----
    startSignIn: (phone: string) => api<{ devAuth: boolean }>('POST', '/auth/start', { phone }),
    verify: async (phone: string, code: string) => {
      const r = await api<{ token: string; user: User; isNew: boolean }>('POST', '/auth/verify', { phone, code });
      await tokenStore.save(r.token);
      set({ user: r.user });
      if (!r.isNew) { const u = await loadMe(); await loadAll(u); }
      return r;
    },
    appleSignIn: async (identityToken: string, fullName: string, email: string) => {
      const r = await api<{ token: string; user: User; isNew: boolean }>('POST', '/auth/apple', { identityToken, fullName, email });
      await tokenStore.save(r.token);
      set({ user: r.user });
      if (!r.isNew) { const u = await loadMe(); await loadAll(u); }
      return r;
    },
    updateProfile: async (p: { name?: string; email?: string; phone?: string }) => {
      const r = await api<{ user: User }>('PATCH', '/me', p);
      const u = await loadMe();
      await loadAll(u);
      return r.user;
    },
    signOut: async () => {
      await api('POST', '/auth/logout').catch(() => {});
      await tokenStore.save(null);
      setS({ ...empty, ready: true });
    },
    refresh: async () => { if (s.user) { const u = await loadMe(); await loadAll(u); } },
    dismissNotice: () => set({ notice: null }),
    registerPushToken: (token: string) => api('POST', '/me/push-token', { token }).catch(() => {}),

    // ----- Rider -----
    searchPlaces: (q: string) => api<{ places: Place[] }>('GET', `/places?q=${encodeURIComponent(q)}`).then((r) => r.places),
    quote: (pickup: Place, dropoff: Place) => api<{ route: { miles: number; minutes: number; points: LatLng[] }; quotes: Quote[]; promo: State['promo'] }>('POST', '/quotes', { pickup, dropoff }),
    quoteHourly: (vehicleId: VehicleId, hours: number) => api<{ quote: { total: number; hours: number; lines: FareLine[] } }>('POST', '/quotes/hourly', { vehicleId, hours }).then((r) => r.quote),
    requestTrip: async (body: Record<string, unknown>) => {
      const r = await api<{ trip: Trip; payUrl?: string }>('POST', '/trips', { ...body, returnUrl: paymentReturnUrl() });
      mergeTrips([r.trip]);
      set({ promo: null });
      return r;
    },
    /** Opens the PayAnywhere page. Resolves once the browser closes; the trip updates live when paid. */
    openPayment: async (payUrl: string, tripId: string, purpose: 'fare' | 'tip') => {
      paymentWaiter.current = { tripId, purpose };
      if (Platform.OS === 'web') { globalThis.open?.(payUrl, '_blank'); return; }
      await WebBrowser.openBrowserAsync(payUrl, { presentationStyle: WebBrowser.WebBrowserPresentationStyle.PAGE_SHEET, controlsColor: '#1B191A' });
      paymentWaiter.current = null;
      const t = await api<{ trip: Trip }>('GET', `/trips/${tripId}`);
      mergeTrips([t.trip]);
    },
    payAgain: (tripId: string) => api<{ payUrl: string }>('POST', `/trips/${tripId}/pay`, { returnUrl: paymentReturnUrl() }),
    cancelTrip: async (id: string) => { const r = await api<{ trip: Trip }>('POST', `/trips/${id}/cancel`); mergeTrips([r.trip]); return r.trip; },
    rateTrip: async (id: string, rating: number, tip: number, tags: string[]) => {
      const r = await api<{ trip: Trip; payUrl?: string }>('POST', `/trips/${id}/rate`, { rating, tip, tags, returnUrl: paymentReturnUrl() });
      mergeTrips([r.trip]);
      return r;
    },
    getTrip: async (id: string) => { const r = await api<{ trip: Trip }>('GET', `/trips/${id}`); mergeTrips([r.trip]); return r.trip; },
    savePlace: async (p: Place) => { const r = await api<{ place: Place }>('POST', '/me/places', p); set((cur) => ({ saved: [...cur.saved, r.place] })); },
    removePlace: async (id: string) => { await api('DELETE', `/me/places/${id}`); set((cur) => ({ saved: cur.saved.filter((p) => p.id !== id) })); },
    addContact: async (c: { name: string; phone: string }) => { const r = await api('POST', '/me/contacts', c); set((cur) => ({ contacts: [...cur.contacts, r.contact] })); },
    removeContact: async (id: string) => { await api('DELETE', `/me/contacts/${id}`); set((cur) => ({ contacts: cur.contacts.filter((c) => c.id !== id) })); },
    applyPromo: async (code: string) => { const r = await api('POST', '/me/promo', { code }); set({ promo: r.promo }); return r.promo; },

    // ----- Messages -----
    loadMessages: async (thread: string) => {
      const r = await api<{ messages: Message[] }>('GET', `/threads/${encodeURIComponent(thread)}/messages`);
      set((cur) => ({ messages: { ...cur.messages, [thread]: r.messages }, threads: cur.threads.map((t) => (t.thread === thread ? { ...t, unread: 0 } : t)) }));
    },
    sendMessage: async (thread: string, text: string) => {
      const r = await api<{ message: Message }>('POST', `/threads/${encodeURIComponent(thread)}/messages`, { text });
      set((cur) => {
        const list = cur.messages[thread] ?? [];
        return list.some((m) => m.id === r.message.id) ? {} : { messages: { ...cur.messages, [thread]: [...list, r.message] } };
      });
    },
    markRead: (thread: string) => {
      api('POST', `/threads/${encodeURIComponent(thread)}/read`).catch(() => {});
      set((cur) => ({ threads: cur.threads.map((t) => (t.thread === thread ? { ...t, unread: 0 } : t)) }));
    },

    // ----- Chauffeur -----
    setOnline: async (online: boolean) => { await api('POST', '/driver/status', { online }); set((cur) => ({ driver: cur.driver ? { ...cur.driver, online } : cur.driver })); },
    sendLocation: (p: LatLng & { heading?: number | null }) => api('POST', '/driver/location', p).catch(() => {}),
    tripAction: async (id: string, action: 'en-route' | 'arrived' | 'start' | 'complete' | 'decline', body?: object) => {
      const r = await api<{ trip?: Trip }>('POST', `/trips/${id}/${action}`, body ?? {});
      if (r.trip) mergeTrips([r.trip]);
      if (action === 'decline') set((cur) => { const trips = { ...cur.trips }; delete trips[id]; return { trips }; });
      return r.trip;
    },
    earnings: () => api<{ today: { trips: number; fares: number; tips: number }; week: { trips: number; fares: number; tips: number }; trips: Trip[] }>('GET', '/driver/earnings'),

    // ----- Ops -----
    assign: async (tripId: string, driverId: string, force = false) => {
      const r = await api<{ trip: Trip }>('POST', `/trips/${tripId}/assign`, { driverId, force });
      mergeTrips([r.trip]);
      return r.trip;
    },
    unassign: async (tripId: string) => { const r = await api<{ trip: Trip }>('POST', `/trips/${tripId}/unassign`); mergeTrips([r.trip]); },
    tripEvents: (tripId: string) => api<{ events: { event: string; detail: string | null; at: number; actor: string | null }[] }>('GET', `/trips/${tripId}/events`).then((r) => r.events),
  }), [s.user?.id, loadAll, loadMe, set]);

  const derived = useMemo(() => {
    const trips = Object.values(s.trips).sort((a, b) => (b.scheduledAt ?? b.createdAt) - (a.scheduledAt ?? a.createdAt));
    const vehicleById = (vid: string) => s.vehicles.find((v) => v.id === vid) ?? { id: vid as VehicleId, name: vid === 'escalade' ? 'Escalade' : 'Premium SUV', model: '', seats: 6, bags: 6, hourlyRate: 0, hourlyMinimum: 4, transferFactor: 1, blurb: '' };
    return {
      tripList: trips,
      activeTrip: s.user?.role === 'rider' ? trips.filter((t) => isLive(t)).sort((a, b) => b.createdAt - a.createdAt)[0] ?? null : null,
      vehicleById,
    };
  }, [s.trips, s.vehicles, s.user?.role]);

  return { ...s, ...actions, ...derived };
}

type Ctx = ReturnType<typeof useStoreValue>;
const StoreContext = createContext<Ctx | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const value = useStoreValue();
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
  scheduledAt: number | null;
  flightNumber: string;
  notes: string;
  passengers: number;
  paymentMethod: 'card' | 'business';
};
const DraftContext = createContext<{ draft: Draft; setDraft: (p: Partial<Draft>) => void; resetDraft: () => void } | null>(null);
const initialDraft: Draft = { pickup: DEFAULT_PICKUP, dropoff: null, scheduledAt: null, flightNumber: '', notes: '', passengers: 1, paymentMethod: 'card' };

export function DraftProvider({ children }: { children: React.ReactNode }) {
  const [draft, set] = useState<Draft>(initialDraft);
  const value = useMemo(() => ({
    draft,
    setDraft: (p: Partial<Draft>) => set((d) => ({ ...d, ...p })),
    resetDraft: () => set((d) => ({ ...initialDraft, paymentMethod: d.paymentMethod })),
  }), [draft]);
  return <DraftContext.Provider value={value}>{children}</DraftContext.Provider>;
}
export function useDraft() {
  const c = useContext(DraftContext);
  if (!c) throw new Error('useDraft outside provider');
  return c;
}
