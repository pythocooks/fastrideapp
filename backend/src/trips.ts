import { randomInt } from 'node:crypto';
import { HttpError, type User } from './auth.ts';
import { type Db, type Row, id, now } from './db.ts';
import { type LatLng, type Place, along, estimateRoute, haversineMiles } from './geo.ts';
import type { Hub } from './realtime.ts';

export type TripStatus = 'awaiting_payment' | 'pending' | 'assigned' | 'en_route' | 'arrived' | 'in_progress' | 'completed' | 'canceled';
export const ACTIVE: TripStatus[] = ['pending', 'assigned', 'en_route', 'arrived', 'in_progress'];
export const ON_TRIP: TripStatus[] = ['en_route', 'arrived', 'in_progress'];

const DISPATCH_PHONE = '+14699960411';
const initials = (name: string) => name.split(' ').filter(Boolean).map((s) => s[0]).join('').slice(0, 2).toUpperCase() || '?';
const firstLast = (name: string) => { const [f, ...r] = name.split(' '); return r.length ? `${f} ${r[r.length - 1][0]}.` : f; };

export function tripRow(db: Db, tripId: string): Row {
  const t = db.prepare('SELECT * FROM trips WHERE id = ?').get(tripId) as Row | undefined;
  if (!t) throw new HttpError(404, 'Trip not found');
  return t;
}

export function canSee(t: Row, u: User) {
  return u.role === 'admin' || t.rider_id === u.id || (t.driver_id && t.driver_id === u.id);
}

export function driverInfo(db: Db, driverId: string) {
  return db.prepare('SELECT u.id, u.name, u.phone, u.rating, d.* FROM drivers d JOIN users u ON u.id = d.user_id WHERE d.user_id = ?').get(driverId) as Row | undefined;
}

/** Trip as a given viewer may see it. Riders never see chauffeurs' personal numbers; chauffeurs never see the PIN. */
export function viewTrip(db: Db, t: Row, viewer: User) {
  const d = t.driver_id ? driverInfo(db, t.driver_id) : undefined;
  const rider = db.prepare('SELECT id, name, phone, rating FROM users WHERE id = ?').get(t.rider_id) as Row;
  const pay = db.prepare("SELECT purpose, status, amount, needs_review FROM payments WHERE trip_id = ? ORDER BY created_at").all(t.id) as Row[];
  const isRider = viewer.id === t.rider_id;
  const isAdmin = viewer.role === 'admin';
  const showDriverPos = d && d.lat != null && ON_TRIP.includes(t.status);
  return {
    id: t.id,
    kind: t.kind,
    status: t.status as TripStatus,
    pickup: JSON.parse(t.pickup) as Place,
    dropoff: t.dropoff ? (JSON.parse(t.dropoff) as Place) : undefined,
    vehicleId: t.vehicle_id,
    passengers: t.passengers,
    hours: t.hours ?? undefined,
    flightNumber: t.flight_number ?? undefined,
    notes: t.notes ?? undefined,
    paymentMethod: t.payment_method,
    total: t.total,
    lines: JSON.parse(t.lines),
    miles: t.miles ?? undefined,
    minutes: t.minutes ?? undefined,
    route: t.route ? (JSON.parse(t.route) as LatLng[]) : undefined,
    promoCode: t.promo_code ?? undefined,
    pin: isRider || isAdmin ? t.pin : undefined,
    progress: t.progress,
    etaMin: t.eta_min ?? undefined,
    rating: t.rating ?? undefined,
    tip: t.tip,
    scheduledAt: t.scheduled_at ?? undefined,
    createdAt: t.created_at,
    requestedAt: t.requested_at ?? undefined,
    assignedAt: t.assigned_at ?? undefined,
    completedAt: t.completed_at ?? undefined,
    canceledAt: t.canceled_at ?? undefined,
    canceledBy: t.canceled_by ?? undefined,
    paid: t.payment_method === 'business' || pay.some((p) => p.purpose === 'fare' && p.status === 'approved'),
    payments: isAdmin || isRider ? pay.map((p) => ({ purpose: p.purpose, status: p.status, amount: p.amount, needsReview: !!p.needs_review })) : undefined,
    driver: d
      ? {
          id: d.id, name: firstLast(d.name), fullName: isAdmin ? d.name : undefined, initials: initials(d.name), rating: d.rating,
          trips: d.trips_count, years: d.years, vehicle: d.vehicle, color: d.color, plate: d.plate,
          phone: isAdmin ? d.phone : DISPATCH_PHONE,
          location: showDriverPos || isAdmin ? (d.lat != null ? { latitude: d.lat, longitude: d.lng, heading: d.heading } : undefined) : undefined,
        }
      : undefined,
    rider: !isRider ? { id: rider.id, name: isAdmin ? rider.name : firstLast(rider.name), initials: initials(rider.name), rating: rider.rating, phone: rider.phone } : undefined,
  };
}
export type TripView = ReturnType<typeof viewTrip>;

export function logEvent(db: Db, tripId: string, actorId: string | null, event: string, detail?: unknown) {
  db.prepare('INSERT INTO trip_events (trip_id, actor_id, event, detail, created_at) VALUES (?,?,?,?,?)').run(tripId, actorId, event, detail === undefined ? null : JSON.stringify(detail), now());
}

/** Push the latest trip state to everyone who can see it. */
export function publishTrip(db: Db, hub: Hub, tripId: string) {
  const t = tripRow(db, tripId);
  const users = new Set<string>([t.rider_id, ...(t.driver_id ? [t.driver_id] : []), ...hub.adminIds()]);
  for (const uid of users) {
    const u = db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as User;
    hub.send(uid, { type: 'trip', trip: viewTrip(db, t, u) });
  }
}

export const newPin = () => String(randomInt(1000, 10000));

export function patchTrip(db: Db, tripId: string, fields: Record<string, unknown>) {
  const keys = Object.keys(fields);
  db.prepare(`UPDATE trips SET ${keys.map((k) => `${k} = ?`).join(', ')}, updated_at = ? WHERE id = ?`).run(...(keys.map((k) => fields[k]) as any[]), now(), tripId);
}

/**
 * Recompute ETA and progress after the chauffeur moves.
 * en_route: progress toward the pickup. in_progress: progress along the trip route.
 */
export function updateTripFromLocation(db: Db, t: Row, pos: LatLng) {
  const pickup = (JSON.parse(t.pickup) as Place).coord;
  if (t.status === 'assigned' || t.status === 'en_route') {
    patchTrip(db, t.id, { eta_min: Math.max(1, estimateRoute(pos, pickup).minutes - 4) });
    return;
  }
  if (t.status === 'in_progress' && t.dropoff) {
    const drop = (JSON.parse(t.dropoff) as Place).coord;
    const total = haversineMiles(pickup, drop) || 1;
    const left = haversineMiles(pos, drop);
    const progress = Math.min(0.99, Math.max(t.progress, 1 - left / total));
    patchTrip(db, t.id, { progress, eta_min: Math.max(1, Math.round((t.minutes ?? 20) * (1 - progress))) });
  }
  if (t.status === 'in_progress' && !t.dropoff && t.hours) {
    const progress = Math.min(1, (now() - (t.started_at ?? now())) / (t.hours * 3600000));
    patchTrip(db, t.id, { progress, eta_min: Math.round((t.hours * 60) * (1 - progress)) });
  }
}

export function pointOnTrip(t: Row, p: number): LatLng {
  const pts = t.route ? (JSON.parse(t.route) as LatLng[]) : [(JSON.parse(t.pickup) as Place).coord];
  return along(pts, p);
}

export const newId = () => id('trp');
