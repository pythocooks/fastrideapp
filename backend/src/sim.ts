import { config } from './config.ts';
import { type Db, type Row, now } from './db.ts';
import { type LatLng, type Place, bearing, curve } from './geo.ts';
import type { Hub } from './realtime.ts';
import { logEvent, patchTrip, publishTrip, updateTripFromLocation } from './trips.ts';

/**
 * Background jobs:
 *  - expire rides that were never paid (after 1 hour)
 *  - (dev, SIMULATE_DRIVERS) seeded "simulated" chauffeurs drive their assigned rides
 *    on their own so the rider and ops apps can be tried without a second phone.
 */
export function startJobs(db: Db, hub: Hub, publishDriver: (id: string) => void) {
  const tickMs = Math.max(100, 1000 / (config.simSpeed || 1));
  const state = new Map<string, { phase: string; ticks: number; path?: LatLng[] }>();

  const timer = setInterval(() => {
    try {
      const stale = db.prepare("SELECT id FROM trips WHERE status = 'awaiting_payment' AND created_at < ?").all(now() - 3600000) as Row[];
      for (const s of stale) {
        patchTrip(db, s.id, { status: 'canceled', canceled_at: now(), canceled_by: 'system' });
        db.prepare("UPDATE payments SET status = 'declined', error = 'expired', updated_at = ? WHERE trip_id = ? AND status = 'pending'").run(now(), s.id);
        logEvent(db, s.id, null, 'expired_unpaid');
      }
      if (config.simulateDrivers) simulate();
    } catch (e) {
      console.error('[jobs]', e);
    }
  }, tickMs);
  timer.unref();

  function moveDriver(driverId: string, pos: LatLng, next: LatLng) {
    db.prepare('UPDATE drivers SET lat = ?, lng = ?, heading = ?, location_at = ? WHERE user_id = ?').run(pos.latitude, pos.longitude, bearing(pos, next), now(), driverId);
  }

  function simulate() {
    const trips = db.prepare(`SELECT t.* FROM trips t JOIN drivers d ON d.user_id = t.driver_id
      WHERE d.simulated = 1 AND t.status IN ('assigned','en_route','arrived','in_progress')`).all() as Row[];
    for (const t of trips) {
      // Scheduled rides wait until 20 minutes before pickup.
      if (t.status === 'assigned' && t.scheduled_at && t.scheduled_at - now() > 20 * 60000) continue;
      const s = state.get(t.id) ?? { phase: '', ticks: 0 };
      if (s.phase !== t.status) { s.phase = t.status; s.ticks = 0; s.path = undefined; }
      s.ticks++;
      state.set(t.id, s);
      const pickup = (JSON.parse(t.pickup) as Place).coord;
      const d = db.prepare('SELECT * FROM drivers WHERE user_id = ?').get(t.driver_id) as Row;
      const here = d.lat != null ? { latitude: d.lat, longitude: d.lng } : { latitude: pickup.latitude + 0.018, longitude: pickup.longitude - 0.022 };

      if (t.status === 'assigned' && s.ticks >= 3) {
        patchTrip(db, t.id, { status: 'en_route', en_route_at: now() });
        logEvent(db, t.id, t.driver_id, 'en_route', { simulated: true });
        hub.notify([t.rider_id], 'Your chauffeur is on the way', `${d.vehicle} · ${d.plate}`, { tripId: t.id });
      } else if (t.status === 'en_route') {
        if (!s.path) {
          // Start a short drive away so the approach is visible.
          const start = Math.abs(here.latitude - pickup.latitude) + Math.abs(here.longitude - pickup.longitude) > 0.003 ? here : { latitude: pickup.latitude + 0.018, longitude: pickup.longitude - 0.022 };
          s.path = curve(start, pickup, 40);
        }
        const i = Math.min(s.ticks, s.path.length - 1);
        moveDriver(t.driver_id, s.path[i], s.path[Math.min(i + 1, s.path.length - 1)]);
        if (i >= s.path.length - 1) {
          patchTrip(db, t.id, { status: 'arrived', arrived_at: now(), eta_min: 0 });
          logEvent(db, t.id, t.driver_id, 'arrived', { simulated: true });
          hub.notify([t.rider_id], 'Your chauffeur has arrived', `Your PIN is ${t.pin}.`, { tripId: t.id });
        } else {
          patchTrip(db, t.id, { eta_min: Math.max(1, Math.ceil(((s.path.length - 1 - i) / (s.path.length - 1)) * 6)) });
        }
      } else if (t.status === 'arrived' && s.ticks >= 10) {
        patchTrip(db, t.id, { status: 'in_progress', started_at: now(), progress: 0, eta_min: t.minutes ?? (t.hours ?? 1) * 60 });
        logEvent(db, t.id, t.driver_id, 'started', { simulated: true });
      } else if (t.status === 'in_progress') {
        const path = t.route ? (JSON.parse(t.route) as LatLng[]) : null;
        const steps = 50;
        const p = Math.min(1, s.ticks / steps);
        if (path) {
          const idx = Math.min(path.length - 1, Math.round(p * (path.length - 1)));
          moveDriver(t.driver_id, path[idx], path[Math.min(idx + 1, path.length - 1)]);
          updateTripFromLocation(db, { ...t }, path[idx]);
          patchTrip(db, t.id, { progress: p, eta_min: Math.max(1, Math.ceil((t.minutes ?? 20) * (1 - p))) });
        } else {
          patchTrip(db, t.id, { progress: p, eta_min: Math.round((t.hours ?? 1) * 60 * (1 - p)) });
        }
        if (p >= 1) {
          patchTrip(db, t.id, { status: 'completed', completed_at: now(), progress: 1, eta_min: 0 });
          db.prepare('UPDATE drivers SET trips_count = trips_count + 1 WHERE user_id = ?').run(t.driver_id);
          logEvent(db, t.id, t.driver_id, 'completed', { simulated: true });
          hub.notify([t.rider_id], 'You have arrived', 'Thanks for riding with Fast-Ride. Rate your chauffeur and view your receipt.', { tripId: t.id });
          state.delete(t.id);
        }
      }
      publishTrip(db, hub, t.id);
      publishDriver(t.driver_id);
    }
  }

  return () => clearInterval(timer);
}
