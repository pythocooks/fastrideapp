import express, { type NextFunction, type Request, type Response, Router } from 'express';
import { randomBytes } from 'node:crypto';
import { readFileSync } from 'node:fs';
import {
  HttpError, type User, checkOtp, createSession, normalizePhone, publicUser, requireRole, requireUser, startOtp, verifyAppleToken,
} from './auth.ts';
import { config } from './config.ts';
import { type Db, type Row, id, now, tx } from './db.ts';
import { type Place, cleanPlace, estimateRoute, isPlace, route } from './geo.ts';
import { chargeCardToken, mockCharge, payanywhereEnabled } from './payments/payanywhere.ts';
import { paymentPage, resultPage } from './payments/page.ts';
import { pricingConfig, quoteHourly, quoteTransfer, vehicles, zoneFor } from './pricing.ts';
import type { Hub } from './realtime.ts';
import {
  ACTIVE, ON_TRIP, canSee, driverInfo, logEvent, newId, newPin, patchTrip, publishTrip, tripRow, updateTripFromLocation, viewTrip,
} from './trips.ts';

type H = (req: Request, res: Response) => unknown;
const wrap = (fn: H) => (req: Request, res: Response, next: NextFunction) => Promise.resolve(fn(req, res)).catch(next);
const str = (v: unknown, max = 500) => (typeof v === 'string' ? v.trim().slice(0, max) : '');
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : Number.NaN);

export function api(db: Db, hub: Hub) {
  const r = Router();
  r.use(express.json({ limit: '64kb' }));
  const auth = requireUser(db);
  const userById = (uid: string) => db.prepare('SELECT * FROM users WHERE id = ?').get(uid) as User;
  const view = (t: Row, u: User) => viewTrip(db, t, u);

  r.get('/health', (_req, res) => res.json({ ok: true, payments: config.payanywhere.mode, devAuth: config.devAuth, simulateDrivers: config.simulateDrivers }));

  // ---------- Auth ----------
  const lastSend = new Map<string, number>();
  r.post('/auth/start', wrap(async (req, res) => {
    const phone = normalizePhone(req.body.phone);
    if (Date.now() - (lastSend.get(phone) ?? 0) < 20000) throw new HttpError(429, 'Please wait a few seconds before requesting another code');
    lastSend.set(phone, Date.now());
    await startOtp(db, phone);
    res.json({ ok: true, devAuth: config.devAuth });
  }));

  r.post('/auth/verify', wrap(async (req, res) => {
    const phone = normalizePhone(req.body.phone);
    if (!(await checkOtp(db, phone, req.body.code))) throw new HttpError(401, 'That code is not right. Try again.');
    let user = db.prepare('SELECT * FROM users WHERE phone = ?').get(phone) as User | undefined;
    const isNew = !user;
    if (!user) {
      const uid = id('usr');
      db.prepare('INSERT INTO users (id, phone, created_at) VALUES (?,?,?)').run(uid, phone, now());
      user = userById(uid);
    }
    res.json({ token: createSession(db, user.id), user: publicUser(user), isNew: isNew || !user.name });
  }));

  r.post('/auth/apple', wrap(async (req, res) => {
    let claims;
    try { claims = await verifyAppleToken(str(req.body.identityToken, 4000)); } catch { throw new HttpError(401, 'Apple sign-in could not be verified'); }
    let user = db.prepare('SELECT * FROM users WHERE apple_sub = ?').get(claims.sub) as User | undefined;
    if (!user) {
      const uid = id('usr');
      db.prepare('INSERT INTO users (id, apple_sub, name, email, created_at) VALUES (?,?,?,?,?)').run(uid, claims.sub, str(req.body.fullName, 80), claims.email || str(req.body.email, 120), now());
      user = userById(uid);
    }
    res.json({ token: createSession(db, user.id), user: publicUser(user), isNew: !user.name || !user.phone });
  }));

  r.post('/auth/logout', auth, (req, res) => {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(req.headers.authorization!.slice(7));
    db.prepare('UPDATE users SET push_token = NULL WHERE id = ?').run(req.user!.id);
    res.json({ ok: true });
  });

  // ---------- Me ----------
  r.get('/me', auth, (req, res) => {
    const u = req.user!;
    const d = u.role === 'driver' ? driverInfo(db, u.id) : undefined;
    res.json({
      user: publicUser(u),
      driver: d ? { vehicleId: d.vehicle_id, vehicle: d.vehicle, color: d.color, plate: d.plate, years: d.years, trips: d.trips_count, online: !!d.online } : undefined,
    });
  });

  r.patch('/me', auth, (req, res) => {
    const u = req.user!;
    const name = str(req.body.name, 80) || u.name;
    const email = str(req.body.email, 120) || u.email;
    if (email && !/^\S+@\S+\.\S+$/.test(email)) throw new HttpError(400, 'Enter a valid email');
    let phone = u.phone;
    if (!phone && req.body.phone) {
      phone = normalizePhone(req.body.phone);
      if (db.prepare('SELECT 1 FROM users WHERE phone = ? AND id != ?').get(phone, u.id)) throw new HttpError(409, 'That number is already linked to another account');
    }
    db.prepare('UPDATE users SET name = ?, email = ?, phone = ? WHERE id = ?').run(name, email, phone, u.id);
    res.json({ user: publicUser(userById(u.id)) });
  });

  r.post('/me/push-token', auth, (req, res) => {
    const token = str(req.body.token, 200);
    if (token && !/^Expo(nent)?PushToken\[.+\]$/.test(token)) throw new HttpError(400, 'Invalid push token');
    db.prepare('UPDATE users SET push_token = ? WHERE id = ?').run(token || null, req.user!.id);
    res.json({ ok: true });
  });

  // ---------- Catalog ----------
  r.get('/catalog', auth, (_req, res) => {
    const cfg = pricingConfig(db);
    res.json({
      vehicles: vehicles(db),
      pricing: { minimumCharge: cfg.minimumCharge, hourlyGratuityRate: cfg.hourlyGratuityRate, notes: 'Tolls, parking, airport fees and other charges may apply.' },
      payments: { mode: config.payanywhere.mode },
    });
  });

  r.get('/places', auth, (req, res) => {
    const q = `%${str(req.query.q, 80).toLowerCase()}%`;
    const rows = db.prepare('SELECT * FROM places WHERE lower(name) LIKE ? OR lower(address) LIKE ? ORDER BY sort LIMIT 30').all(q, q) as Row[];
    res.json({ places: rows.map(placeFromRow) });
  });

  // ---------- Saved places & contacts & promos ----------
  r.get('/me/places', auth, (req, res) => {
    res.json({ places: (db.prepare('SELECT * FROM saved_places WHERE user_id = ? ORDER BY created_at').all(req.user!.id) as Row[]).map(placeFromRow) });
  });
  r.post('/me/places', auth, (req, res) => {
    if (!isPlace(req.body)) throw new HttpError(400, 'Invalid place');
    const p = cleanPlace(req.body);
    const pid = id('plc');
    db.prepare('INSERT INTO saved_places (id,user_id,name,address,lat,lng,kind,zone,created_at) VALUES (?,?,?,?,?,?,?,?,?)').run(pid, req.user!.id, p.name, p.address, p.coord.latitude, p.coord.longitude, p.kind ?? 'saved', null, now());
    res.json({ place: placeFromRow(db.prepare('SELECT * FROM saved_places WHERE id = ?').get(pid) as Row) });
  });
  r.delete('/me/places/:id', auth, (req, res) => {
    db.prepare('DELETE FROM saved_places WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    res.json({ ok: true });
  });

  r.get('/me/contacts', auth, (req, res) => {
    res.json({ contacts: db.prepare('SELECT id, name, phone FROM trusted_contacts WHERE user_id = ? ORDER BY created_at').all(req.user!.id) });
  });
  r.post('/me/contacts', auth, (req, res) => {
    const name = str(req.body.name, 80);
    const phone = normalizePhone(req.body.phone);
    if (!name) throw new HttpError(400, 'Enter a name');
    const cid = id('ctc');
    db.prepare('INSERT INTO trusted_contacts (id,user_id,name,phone,created_at) VALUES (?,?,?,?,?)').run(cid, req.user!.id, name, phone, now());
    res.json({ contact: { id: cid, name, phone } });
  });
  r.delete('/me/contacts/:id', auth, (req, res) => {
    db.prepare('DELETE FROM trusted_contacts WHERE id = ? AND user_id = ?').run(req.params.id, req.user!.id);
    res.json({ ok: true });
  });

  const activePromo = (uid: string) =>
    db.prepare('SELECT p.code, p.pct FROM user_promos up JOIN promos p ON p.code = up.code WHERE up.user_id = ? AND up.used_trip_id IS NULL AND p.active = 1 ORDER BY up.applied_at DESC LIMIT 1').get(uid) as { code: string; pct: number } | undefined;
  r.get('/me/promo', auth, (req, res) => res.json({ promo: activePromo(req.user!.id) ?? null }));
  r.post('/me/promo', auth, (req, res) => {
    const code = str(req.body.code, 40).toUpperCase();
    const promo = db.prepare('SELECT * FROM promos WHERE code = ? AND active = 1').get(code) as Row | undefined;
    if (!promo) throw new HttpError(404, 'That code is not valid');
    const used = db.prepare('SELECT used_trip_id FROM user_promos WHERE user_id = ? AND code = ?').get(req.user!.id, code) as Row | undefined;
    if (used?.used_trip_id) throw new HttpError(409, 'You have already used this code');
    db.prepare('INSERT INTO user_promos (user_id, code, applied_at) VALUES (?,?,?) ON CONFLICT DO UPDATE SET applied_at = excluded.applied_at').run(req.user!.id, code, now());
    res.json({ promo: { code, pct: promo.pct } });
  });

  // ---------- Quotes ----------
  const parsePlace = (p: unknown, field: string): Place => {
    if (!isPlace(p)) throw new HttpError(400, `Invalid ${field}`);
    const c = cleanPlace(p);
    return { ...c, zone: zoneFor(db, c) };
  };
  const vehicle = (vid: unknown) => {
    const v = vehicles(db).find((x) => x.id === vid);
    if (!v) throw new HttpError(400, 'Unknown vehicle');
    return v;
  };

  r.post('/quotes', auth, wrap(async (req, res) => {
    const from = parsePlace(req.body.pickup, 'pickup');
    const to = parsePlace(req.body.dropoff, 'dropoff');
    const rt = await route(from.coord, to.coord);
    const promo = activePromo(req.user!.id);
    res.json({ route: rt, promo: promo ?? null, quotes: vehicles(db).map((v) => quoteTransfer(db, v, from, to, rt, promo?.pct ?? 0)) });
  }));
  r.post('/quotes/hourly', auth, (req, res) => {
    const promo = activePromo(req.user!.id);
    res.json({ quote: quoteHourly(db, vehicle(req.body.vehicleId), Number(req.body.hours) || 0, promo?.pct ?? 0), promo: promo ?? null });
  });

  // ---------- Trips (rider) ----------
  const allowedReturn = (u: unknown) => {
    const s = str(u, 300);
    const ok = s.startsWith('fastride://') || s.startsWith('exp://') || config.corsOrigins.some((o) => s.startsWith(o + '/'));
    return ok ? s : 'fastride://payment-complete';
  };
  const createPayment = (t: Row, purpose: 'fare' | 'tip', amount: number, returnUrl: string) => {
    const pid = id('pay');
    const token = randomBytes(24).toString('base64url');
    db.prepare('INSERT INTO payments (id,trip_id,user_id,purpose,amount,status,provider,page_token,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)')
      .run(pid, t.id, t.rider_id, purpose, amount, 'pending', payanywhereEnabled() ? 'payanywhere' : 'mock', token, now(), now());
    return `${config.publicUrl}/pay/${pid}?t=${token}&return=${encodeURIComponent(returnUrl)}`;
  };

  r.post('/trips', auth, wrap(async (req, res) => {
    const u = req.user!;
    if (u.role !== 'rider') throw new HttpError(403, 'Only rider accounts can book rides');
    if (!u.name || !u.phone) throw new HttpError(400, 'Add your name and phone number first');
    const kind = req.body.kind === 'hourly' ? 'hourly' : 'transfer';
    const v = vehicle(req.body.vehicleId);
    const pickup = parsePlace(req.body.pickup, 'pickup');
    const dropoff = kind === 'transfer' ? parsePlace(req.body.dropoff, 'dropoff') : null;
    const paymentMethod = req.body.paymentMethod === 'business' ? 'business' : 'card';
    if (paymentMethod === 'business' && !u.business_account) throw new HttpError(400, 'Your account is not set up for business billing');
    const scheduledAt = req.body.scheduledAt ? num(req.body.scheduledAt) : null;
    if (scheduledAt !== null && (!Number.isFinite(scheduledAt) || scheduledAt < now() + 55 * 60000)) throw new HttpError(400, 'Reservations need at least 1 hour notice');
    if (kind === 'hourly' && !scheduledAt) throw new HttpError(400, 'Choose a start time');
    const passengers = Math.min(Math.max(1, Math.round(num(req.body.passengers) || 1)), v.seats);
    const promo = activePromo(u.id);

    let total: number, lines: unknown, miles: number | null = null, minutes: number | null = null, rt = null, hours: number | null = null;
    if (kind === 'transfer') {
      rt = await route(pickup.coord, dropoff!.coord);
      const q = quoteTransfer(db, v, pickup, dropoff!, rt, promo?.pct ?? 0);
      ({ total, lines, miles, minutes } = q);
    } else {
      const q = quoteHourly(db, v, Number(req.body.hours) || 0, promo?.pct ?? 0);
      ({ total, lines, hours } = q);
    }
    const tid = newId();
    const status = paymentMethod === 'card' ? 'awaiting_payment' : 'pending';
    const t = now();
    tx(db, () => {
      db.prepare(`INSERT INTO trips (id,rider_id,kind,status,pickup,dropoff,vehicle_id,passengers,hours,flight_number,notes,payment_method,total,lines,miles,minutes,route,promo_code,pin,scheduled_at,created_at,requested_at,updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`).run(
        tid, u.id, kind, status, JSON.stringify(pickup), dropoff ? JSON.stringify(dropoff) : null, v.id, passengers, hours,
        str(req.body.flightNumber, 12).toUpperCase() || null, str(req.body.notes, 500) || null, paymentMethod, total, JSON.stringify(lines),
        miles, minutes, rt ? JSON.stringify(rt.points) : null, promo?.code ?? null, newPin(), scheduledAt, t, status === 'pending' ? t : null, t);
      if (promo) db.prepare('UPDATE user_promos SET used_trip_id = ? WHERE user_id = ? AND code = ?').run(tid, u.id, promo.code);
      logEvent(db, tid, u.id, 'created', { status, total });
    });
    const row = tripRow(db, tid);
    const payUrl = paymentMethod === 'card' ? createPayment(row, 'fare', total, allowedReturn(req.body.returnUrl)) : undefined;
    if (status === 'pending') announcePending(row);
    publishTrip(db, hub, tid);
    res.status(201).json({ trip: view(row, u), payUrl });
  }));

  /** Ops are told about every ride that needs a chauffeur. */
  const announcePending = (t: Row) => {
    const p = JSON.parse(t.pickup) as Place;
    const d = t.dropoff ? (JSON.parse(t.dropoff) as Place) : null;
    const when = t.scheduled_at ? new Date(t.scheduled_at).toLocaleString('en-US', { timeZone: 'America/Chicago', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'ASAP';
    hub.notify(hub.adminIds(), 'New ride needs a chauffeur', `${when} · ${p.name}${d ? ' → ' + d.name : ` · ${t.hours} hr`}`, { tripId: t.id, kind: 'pending' });
  };

  r.get('/trips', auth, (req, res) => {
    const u = req.user!;
    let rows: Row[];
    if (u.role === 'admin') {
      const status = str(req.query.status, 20);
      rows = status
        ? (db.prepare('SELECT * FROM trips WHERE status = ? ORDER BY COALESCE(scheduled_at, created_at) DESC LIMIT 200').all(status) as Row[])
        : (db.prepare('SELECT * FROM trips ORDER BY created_at DESC LIMIT 200').all() as Row[]);
    } else if (u.role === 'driver') {
      rows = db.prepare('SELECT * FROM trips WHERE driver_id = ? ORDER BY COALESCE(scheduled_at, created_at) DESC LIMIT 200').all(u.id) as Row[];
    } else {
      rows = db.prepare("SELECT * FROM trips WHERE rider_id = ? AND status != 'awaiting_payment' ORDER BY created_at DESC LIMIT 200").all(u.id) as Row[];
    }
    res.json({ trips: rows.map((t) => view(t, u)) });
  });

  r.get('/trips/:id', auth, (req, res) => {
    const t = tripRow(db, String(req.params.id));
    if (!canSee(t, req.user!)) throw new HttpError(404, 'Trip not found');
    res.json({ trip: view(t, req.user!) });
  });

  r.post('/trips/:id/pay', auth, (req, res) => {
    const t = tripRow(db, String(req.params.id));
    if (t.rider_id !== req.user!.id) throw new HttpError(404, 'Trip not found');
    if (t.status !== 'awaiting_payment') throw new HttpError(409, 'This ride is already paid');
    res.json({ payUrl: createPayment(t, 'fare', t.total, allowedReturn(req.body.returnUrl)) });
  });

  r.post('/trips/:id/cancel', auth, (req, res) => {
    const u = req.user!;
    const t = tripRow(db, String(req.params.id));
    if (!(t.rider_id === u.id || u.role === 'admin')) throw new HttpError(404, 'Trip not found');
    if (!['awaiting_payment', 'pending', 'assigned', 'en_route', 'arrived'].includes(t.status)) throw new HttpError(409, 'This ride can no longer be canceled');
    tx(db, () => {
      patchTrip(db, t.id, { status: 'canceled', canceled_at: now(), canceled_by: u.role === 'admin' ? 'ops' : 'rider' });
      // Refunds are issued by ops in PayAnywhere Payments Hub; test-mode payments are marked refunded.
      db.prepare("UPDATE payments SET status = CASE provider WHEN 'mock' THEN 'refunded' ELSE 'refund_due' END, updated_at = ? WHERE trip_id = ? AND status = 'approved'").run(now(), t.id);
      db.prepare("UPDATE payments SET status = 'declined', error = 'canceled', updated_at = ? WHERE trip_id = ? AND status = 'pending'").run(now(), t.id);
      if (t.promo_code) db.prepare('UPDATE user_promos SET used_trip_id = NULL WHERE user_id = ? AND code = ?').run(t.rider_id, t.promo_code);
      logEvent(db, t.id, u.id, 'canceled', { by: u.role });
    });
    const who = u.role === 'admin' ? 'Fast-Ride ops' : 'The rider';
    if (t.driver_id) hub.notify([t.driver_id], 'Ride canceled', `${who} canceled the ride from ${(JSON.parse(t.pickup) as Place).name}.`, { tripId: t.id });
    if (u.role === 'admin') hub.notify([t.rider_id], 'Your ride was canceled', 'Fast-Ride canceled this ride. Contact us with any questions.', { tripId: t.id });
    else if (t.status !== 'awaiting_payment') hub.notify(hub.adminIds(), 'Ride canceled by rider', (JSON.parse(t.pickup) as Place).name, { tripId: t.id });
    publishTrip(db, hub, t.id);
    res.json({ trip: view(tripRow(db, t.id), u) });
  });

  r.post('/trips/:id/rate', auth, (req, res) => {
    const u = req.user!;
    const t = tripRow(db, String(req.params.id));
    if (t.rider_id !== u.id) throw new HttpError(404, 'Trip not found');
    if (t.status !== 'completed') throw new HttpError(409, 'You can rate a ride once it is complete');
    const rating = Math.round(num(req.body.rating));
    if (!(rating >= 1 && rating <= 5)) throw new HttpError(400, 'Rating must be 1 to 5');
    const tip = Math.round((num(req.body.tip) || 0) * 100) / 100;
    if (tip < 0 || tip > 1000) throw new HttpError(400, 'Invalid tip');
    patchTrip(db, t.id, { rating });
    logEvent(db, t.id, u.id, 'rated', { rating, tags: Array.isArray(req.body.tags) ? req.body.tags.slice(0, 8).map((x: unknown) => str(x, 40)) : [] });
    if (t.driver_id) {
      const avg = db.prepare('SELECT AVG(rating) AS a FROM trips WHERE driver_id = ? AND rating IS NOT NULL').get(t.driver_id) as { a: number };
      db.prepare('UPDATE users SET rating = ? WHERE id = ?').run(Math.round(avg.a * 100) / 100, t.driver_id);
    }
    let payUrl: string | undefined;
    if (tip > 0) {
      if (t.payment_method === 'business') {
        db.prepare("INSERT INTO payments (id,trip_id,user_id,purpose,amount,status,provider,method,page_token,created_at,updated_at) VALUES (?,?,?,'tip',?,'approved','invoice','business','-',?,?)").run(id('pay'), t.id, u.id, tip, now(), now());
        patchTrip(db, t.id, { tip: t.tip + tip });
      } else payUrl = createPayment(t, 'tip', tip, allowedReturn(req.body.returnUrl));
    }
    publishTrip(db, hub, t.id);
    res.json({ trip: view(tripRow(db, t.id), u), payUrl });
  });

  // ---------- Chauffeur ----------
  const driverOnly = [auth, requireRole('driver')];
  const myTrip = (req: Request) => {
    const t = tripRow(db, String(req.params.id));
    if (t.driver_id !== req.user!.id) throw new HttpError(404, 'Trip not found');
    return t;
  };

  r.post('/driver/status', ...driverOnly, (req, res) => {
    const online = !!req.body.online;
    const busy = db.prepare(`SELECT 1 FROM trips WHERE driver_id = ? AND status IN (${ON_TRIP.map(() => '?').join(',')})`).get(req.user!.id, ...ON_TRIP);
    if (!online && busy) throw new HttpError(409, 'Finish your current ride before going offline');
    db.prepare('UPDATE drivers SET online = ? WHERE user_id = ?').run(online ? 1 : 0, req.user!.id);
    publishDriver(req.user!.id);
    res.json({ online });
  });

  r.post('/driver/location', ...driverOnly, (req, res) => {
    const lat = num(req.body.latitude), lng = num(req.body.longitude);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) throw new HttpError(400, 'Invalid location');
    const heading = Number.isFinite(num(req.body.heading)) ? num(req.body.heading) : null;
    db.prepare('UPDATE drivers SET lat = ?, lng = ?, heading = ?, location_at = ? WHERE user_id = ?').run(lat, lng, heading, now(), req.user!.id);
    const active = db.prepare(`SELECT * FROM trips WHERE driver_id = ? AND status IN (${ON_TRIP.map(() => '?').join(',')})`).all(req.user!.id, ...ON_TRIP) as Row[];
    for (const t of active) { updateTripFromLocation(db, t, { latitude: lat, longitude: lng }); publishTrip(db, hub, t.id); }
    publishDriver(req.user!.id);
    res.json({ ok: true });
  });

  const step = (from: string[], to: string, stamp: string, event: string, notifyRider?: (t: Row, d: Row) => [string, string]) =>
    wrap((req, res) => {
      const t = myTrip(req);
      if (!from.includes(t.status)) throw new HttpError(409, `Can't do that while the ride is ${t.status.replace('_', ' ')}`);
      if (to === 'en_route') {
        const other = db.prepare(`SELECT 1 FROM trips WHERE driver_id = ? AND id != ? AND status IN (${ON_TRIP.map(() => '?').join(',')})`).get(req.user!.id, t.id, ...ON_TRIP);
        if (other) throw new HttpError(409, 'Finish your current ride first');
      }
      if (to === 'in_progress') {
        if (String(req.body.pin ?? '') !== t.pin) throw new HttpError(400, "That PIN doesn't match. Ask the rider for the 4-digit PIN shown in their app.");
      }
      const fields: Record<string, unknown> = { status: to, [stamp]: now() };
      if (to === 'in_progress') Object.assign(fields, { progress: 0, eta_min: t.minutes ?? (t.hours ? t.hours * 60 : null) });
      if (to === 'arrived') Object.assign(fields, { eta_min: 0 });
      if (to === 'completed') Object.assign(fields, { progress: 1, eta_min: 0 });
      tx(db, () => {
        patchTrip(db, t.id, fields);
        if (to === 'completed') db.prepare('UPDATE drivers SET trips_count = trips_count + 1 WHERE user_id = ?').run(req.user!.id);
        logEvent(db, t.id, req.user!.id, event);
      });
      const d = driverInfo(db, req.user!.id)!;
      if (notifyRider) { const [title, body] = notifyRider(t, d); hub.notify([t.rider_id], title, body, { tripId: t.id }); }
      if (to === 'en_route') { const me = db.prepare('SELECT lat, lng FROM drivers WHERE user_id = ?').get(req.user!.id) as Row; if (me.lat != null) updateTripFromLocation(db, tripRow(db, t.id), { latitude: me.lat, longitude: me.lng }); }
      publishTrip(db, hub, t.id);
      publishDriver(req.user!.id);
      res.json({ trip: view(tripRow(db, t.id), req.user!) });
    });

  const first = (n: string) => n.split(' ')[0];
  r.post('/trips/:id/en-route', ...driverOnly, step(['assigned'], 'en_route', 'en_route_at', 'en_route', (_t, d) => ['Your chauffeur is on the way', `${first(d.name)} is heading to you in a ${d.color.toLowerCase()} ${d.vehicle} (${d.plate}).`]));
  r.post('/trips/:id/arrived', ...driverOnly, step(['en_route'], 'arrived', 'arrived_at', 'arrived', (t, d) => ['Your chauffeur has arrived', `${first(d.name)} is waiting at ${(JSON.parse(t.pickup) as Place).name}. Your PIN is ${t.pin}.`]));
  r.post('/trips/:id/start', ...driverOnly, step(['arrived'], 'in_progress', 'started_at', 'started'));
  r.post('/trips/:id/complete', ...driverOnly, step(['in_progress'], 'completed', 'completed_at', 'completed', (t) => ['You have arrived', `Thanks for riding with Fast-Ride. Rate your chauffeur and view your receipt.`]));

  r.post('/trips/:id/decline', ...driverOnly, (req, res) => {
    const t = myTrip(req);
    if (t.status !== 'assigned') throw new HttpError(409, 'You can only hand back a ride before you start driving to it');
    patchTrip(db, t.id, { status: 'pending', driver_id: null, assigned_at: null });
    logEvent(db, t.id, req.user!.id, 'declined', { reason: str(req.body.reason, 200) });
    hub.notify(hub.adminIds(), 'Chauffeur handed back a ride', `${req.user!.name} can't take the ride from ${(JSON.parse(t.pickup) as Place).name}. It needs a new chauffeur.`, { tripId: t.id, kind: 'pending' });
    publishTrip(db, hub, t.id);
    hub.send(req.user!.id, { type: 'trip', trip: { id: t.id, removed: true } });
    publishDriver(req.user!.id);
    res.json({ ok: true });
  });

  r.get('/driver/earnings', ...driverOnly, (req, res) => {
    const rows = db.prepare("SELECT * FROM trips WHERE driver_id = ? AND status = 'completed' ORDER BY completed_at DESC LIMIT 200").all(req.user!.id) as Row[];
    const startOf = (daysBack: number) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - daysBack); return d.getTime(); };
    const sum = (since: number) => {
      const xs = rows.filter((t) => (t.completed_at ?? 0) >= since);
      return { trips: xs.length, fares: xs.reduce((a, t) => a + t.total, 0), tips: xs.reduce((a, t) => a + t.tip, 0) };
    };
    res.json({ today: sum(startOf(0)), week: sum(startOf(new Date().getDay())), trips: rows.slice(0, 50).map((t) => view(t, req.user!)) });
  });

  // ---------- Ops (admin) ----------
  const adminOnly = [auth, requireRole('admin')];
  const driversList = () => {
    const rows = db.prepare("SELECT u.id, u.name, u.phone, u.rating, d.* FROM drivers d JOIN users u ON u.id = d.user_id ORDER BY d.online DESC, u.name").all() as Row[];
    return rows.map((d) => {
      const cur = db.prepare(`SELECT id, status FROM trips WHERE driver_id = ? AND status IN (${ON_TRIP.map(() => '?').join(',')}) LIMIT 1`).get(d.id, ...ON_TRIP) as Row | undefined;
      const upcoming = (db.prepare("SELECT COUNT(*) AS n FROM trips WHERE driver_id = ? AND status = 'assigned'").get(d.id) as Row).n;
      return {
        id: d.id, name: d.name, phone: d.phone, rating: d.rating, vehicleId: d.vehicle_id, vehicle: d.vehicle, color: d.color, plate: d.plate,
        online: !!d.online, simulated: !!d.simulated, connected: hub.isConnected(d.id),
        location: d.lat != null ? { latitude: d.lat, longitude: d.lng, heading: d.heading } : null, locationAt: d.location_at,
        state: !d.online ? 'offline' : cur ? 'on_trip' : 'available', currentTripId: cur?.id ?? null, assignedCount: upcoming,
      };
    });
  };
  const publishDriver = (driverId: string) => {
    const d = driversList().find((x) => x.id === driverId);
    if (d) hub.toAdmins({ type: 'driver', driver: d });
  };

  r.get('/admin/board', ...adminOnly, (req, res) => {
    const u = req.user!;
    const soon = now() + 2 * 3600000;
    const all = db.prepare(`SELECT * FROM trips WHERE status IN (${ACTIVE.map(() => '?').join(',')}) ORDER BY COALESCE(scheduled_at, requested_at, created_at)`).all(...ACTIVE) as Row[];
    const recent = db.prepare("SELECT * FROM trips WHERE status IN ('completed','canceled') ORDER BY updated_at DESC LIMIT 50").all() as Row[];
    const awaitingPayment = (db.prepare("SELECT COUNT(*) AS n FROM trips WHERE status = 'awaiting_payment'").get() as Row).n;
    const isScheduled = (t: Row) => t.scheduled_at && t.scheduled_at > soon;
    res.json({
      pending: all.filter((t) => t.status === 'pending').map((t) => view(t, u)),
      active: all.filter((t) => ON_TRIP.includes(t.status) || (t.status === 'assigned' && !isScheduled(t))).map((t) => view(t, u)),
      scheduled: all.filter((t) => t.status === 'assigned' && isScheduled(t)).map((t) => view(t, u)),
      recent: recent.map((t) => view(t, u)),
      drivers: driversList(),
      counts: { awaitingPayment, refundsDue: (db.prepare("SELECT COUNT(*) AS n FROM payments WHERE status = 'refund_due'").get() as Row).n },
    });
  });

  r.get('/admin/drivers', ...adminOnly, (_req, res) => res.json({ drivers: driversList() }));

  r.post('/trips/:id/assign', ...adminOnly, (req, res) => {
    const t = tripRow(db, String(req.params.id));
    if (!['pending', 'assigned'].includes(t.status)) throw new HttpError(409, 'Only rides that have not started can be assigned');
    const driverId = str(req.body.driverId, 64);
    const d = driverInfo(db, driverId);
    if (!d) throw new HttpError(404, 'Chauffeur not found');
    const force = !!req.body.force;
    const warnings: string[] = [];
    if (!d.online) warnings.push(`${d.name} is offline`);
    if (d.vehicle_id !== t.vehicle_id) warnings.push(`Rider booked ${vehicles(db).find((v) => v.id === t.vehicle_id)?.name}; ${d.name.split(' ')[0]} drives a ${d.vehicle}`);
    const busy = db.prepare(`SELECT 1 FROM trips WHERE driver_id = ? AND status IN (${ON_TRIP.map(() => '?').join(',')})`).get(driverId, ...ON_TRIP);
    if (busy && !t.scheduled_at) warnings.push(`${d.name.split(' ')[0]} is on another ride`);
    if (warnings.length && !force) return res.status(409).json({ error: warnings.join('. '), warnings, needsConfirm: true });
    const previous = t.driver_id;
    patchTrip(db, t.id, { status: 'assigned', driver_id: driverId, assigned_at: now() });
    logEvent(db, t.id, req.user!.id, 'assigned', { driverId, previous, warnings });
    const p = JSON.parse(t.pickup) as Place;
    const dd = t.dropoff ? (JSON.parse(t.dropoff) as Place) : null;
    const when = t.scheduled_at ? new Date(t.scheduled_at).toLocaleString('en-US', { timeZone: 'America/Chicago', weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : 'Now';
    hub.notify([driverId], 'New ride assigned', `${when} · ${p.name}${dd ? ' → ' + dd.name : ` · ${t.hours} hr`}`, { tripId: t.id, kind: 'assigned' });
    if (previous && previous !== driverId) {
      hub.notify([previous], 'Ride reassigned', `Ops moved the ride from ${p.name} to another chauffeur.`, { tripId: t.id });
      hub.send(previous, { type: 'trip', trip: { id: t.id, removed: true } });
    }
    hub.notify([t.rider_id], 'Chauffeur assigned', `${d.name.split(' ')[0]} will be your chauffeur in a ${d.color.toLowerCase()} ${d.vehicle}.`, { tripId: t.id });
    publishTrip(db, hub, t.id);
    publishDriver(driverId);
    res.json({ trip: view(tripRow(db, t.id), req.user!) });
  });

  r.post('/trips/:id/unassign', ...adminOnly, (req, res) => {
    const t = tripRow(db, String(req.params.id));
    if (t.status !== 'assigned') throw new HttpError(409, 'Only rides the chauffeur has not started can be unassigned');
    patchTrip(db, t.id, { status: 'pending', driver_id: null, assigned_at: null });
    logEvent(db, t.id, req.user!.id, 'unassigned', { previous: t.driver_id });
    hub.notify([t.driver_id], 'Ride removed', `Ops removed the ride from ${(JSON.parse(t.pickup) as Place).name} from your list.`, { tripId: t.id });
    hub.send(t.driver_id, { type: 'trip', trip: { id: t.id, removed: true } });
    publishTrip(db, hub, t.id);
    publishDriver(t.driver_id);
    res.json({ trip: view(tripRow(db, t.id), req.user!) });
  });

  r.get('/trips/:id/events', ...adminOnly, (req, res) => {
    res.json({ events: db.prepare('SELECT e.event, e.detail, e.created_at AS at, u.name AS actor FROM trip_events e LEFT JOIN users u ON u.id = e.actor_id WHERE trip_id = ? ORDER BY e.id').all(String(req.params.id)) });
  });

  // ---------- Messages ----------
  // Threads: trip:<tripId> (rider <-> chauffeur, ops can read and write) and ops:<driverId> (ops <-> one chauffeur).
  const threadMembers = (thread: string, u: User): string[] => {
    const [kind, ref] = thread.split(':');
    if (kind === 'trip') {
      const t = tripRow(db, ref);
      if (!canSee(t, u)) throw new HttpError(404, 'Conversation not found');
      return [t.rider_id, ...(t.driver_id ? [t.driver_id] : []), ...hub.adminIds()];
    }
    if (kind === 'ops') {
      if (!(u.role === 'admin' || u.id === ref)) throw new HttpError(404, 'Conversation not found');
      if (!driverInfo(db, ref)) throw new HttpError(404, 'Conversation not found');
      return [ref, ...hub.adminIds()];
    }
    throw new HttpError(404, 'Conversation not found');
  };
  const msgView = (m: Row) => ({ id: m.id, thread: m.thread, senderId: m.sender_id, senderName: m.sender_name, senderRole: m.sender_role, text: m.text, at: m.created_at });

  r.get('/threads/:thread/messages', auth, (req, res) => {
    const thread = String(req.params.thread);
    threadMembers(thread, req.user!);
    const rows = db.prepare('SELECT m.*, u.name AS sender_name, u.role AS sender_role FROM messages m JOIN users u ON u.id = m.sender_id WHERE thread = ? ORDER BY created_at LIMIT 500').all(thread) as Row[];
    db.prepare('INSERT INTO thread_reads (user_id, thread, read_at) VALUES (?,?,?) ON CONFLICT DO UPDATE SET read_at = excluded.read_at').run(req.user!.id, thread, now());
    res.json({ messages: rows.map(msgView) });
  });

  r.post('/threads/:thread/messages', auth, (req, res) => {
    const thread = String(req.params.thread);
    const u = req.user!;
    const members = threadMembers(thread, u);
    const text = str(req.body.text, 1000);
    if (!text) throw new HttpError(400, 'Message is empty');
    const mid = id('msg');
    db.prepare('INSERT INTO messages (id, thread, sender_id, text, created_at) VALUES (?,?,?,?,?)').run(mid, thread, u.id, text, now());
    db.prepare('INSERT INTO thread_reads (user_id, thread, read_at) VALUES (?,?,?) ON CONFLICT DO UPDATE SET read_at = excluded.read_at').run(u.id, thread, now());
    const message = msgView({ ...(db.prepare('SELECT * FROM messages WHERE id = ?').get(mid) as Row), sender_name: u.name, sender_role: u.role });
    for (const m of new Set(members)) hub.send(m, { type: 'message', thread, message });
    const others = [...new Set(members)].filter((m) => m !== u.id && !(u.role !== 'admin' && thread.startsWith('trip:') && hub.adminIds().includes(m)));
    const title = u.role === 'admin' ? 'Fast-Ride ops' : u.name.split(' ')[0];
    hub.notify(others.filter((m) => !hub.isConnected(m)), title, text, { thread });
    res.status(201).json({ message });
  });

  r.post('/threads/:thread/read', auth, (req, res) => {
    const thread = String(req.params.thread);
    threadMembers(thread, req.user!);
    db.prepare('INSERT INTO thread_reads (user_id, thread, read_at) VALUES (?,?,?) ON CONFLICT DO UPDATE SET read_at = excluded.read_at').run(req.user!.id, thread, now());
    res.json({ ok: true });
  });

  /** Ops inbox: one thread per chauffeur. Chauffeurs get just their own. */
  r.get('/threads', auth, (req, res) => {
    const u = req.user!;
    const ids = u.role === 'admin' ? (db.prepare('SELECT user_id FROM drivers').all() as Row[]).map((r) => r.user_id) : u.role === 'driver' ? [u.id] : [];
    const threads = ids.map((did) => {
      const thread = `ops:${did}`;
      const last = db.prepare('SELECT m.*, u.name AS sender_name, u.role AS sender_role FROM messages m JOIN users u ON u.id = m.sender_id WHERE thread = ? ORDER BY created_at DESC LIMIT 1').get(thread) as Row | undefined;
      const read = (db.prepare('SELECT read_at FROM thread_reads WHERE user_id = ? AND thread = ?').get(u.id, thread) as Row | undefined)?.read_at ?? 0;
      const unread = (db.prepare('SELECT COUNT(*) AS n FROM messages WHERE thread = ? AND created_at > ? AND sender_id != ?').get(thread, read, u.id) as Row).n;
      const d = driverInfo(db, did)!;
      return { thread, driverId: did, driverName: d.name, online: !!d.online, last: last ? msgView(last) : null, unread };
    });
    threads.sort((a, b) => (b.last?.at ?? 0) - (a.last?.at ?? 0));
    res.json({ threads });
  });

  r.use((err: any, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof HttpError) return res.status(err.status).json({ error: err.message });
    if (err?.type === 'entity.parse.failed') return res.status(400).json({ error: 'Invalid JSON' });
    console.error(err);
    res.status(500).json({ error: 'Something went wrong' });
  });
  return { router: r, announcePending, publishDriver };
}

export function placeFromRow(r: Row): Place & { id: string } {
  return { id: r.id, name: r.name, address: r.address, coord: { latitude: r.lat, longitude: r.lng }, kind: r.kind ?? undefined, zone: r.zone ?? undefined };
}

/** Hosted payment pages (PayAnywhere card fields + Apple Pay). */
export function paymentPages(db: Db, hub: Hub, announcePending: (t: Row) => void) {
  const r = Router();
  const load = (req: Request) => {
    const p = db.prepare('SELECT * FROM payments WHERE id = ?').get(String(req.params.id)) as Row | undefined;
    const t = String(req.query.t ?? '');
    if (!p || p.page_token !== t || t.length < 20) throw new HttpError(404, 'This payment link is not valid');
    return { payment: p, trip: tripRow(db, p.trip_id) };
  };
  const returnUrl = (req: Request, p: Row, status: string) => {
    const base = String(req.query.return ?? 'fastride://payment-complete');
    const ok = base.startsWith('fastride://') || base.startsWith('exp://') || config.corsOrigins.some((o) => base.startsWith(o + '/'));
    const u = ok ? base : 'fastride://payment-complete';
    return `${u}${u.includes('?') ? '&' : '?'}payment=${p.id}&trip=${p.trip_id}&status=${status}`;
  };
  const selfUrl = (req: Request, suffix = '') => `${config.publicUrl}/pay/${req.params.id}${suffix}?t=${encodeURIComponent(String(req.query.t))}&return=${encodeURIComponent(String(req.query.return ?? ''))}`;
  const page = (fn: (req: Request, res: Response) => unknown) => wrap(async (req, res) => {
    try { await fn(req, res); } catch (e) {
      const msg = e instanceof HttpError ? e.message : 'Something went wrong';
      if (!(e instanceof HttpError)) console.error(e);
      res.status(e instanceof HttpError ? e.status : 500).type('html').send(resultPage({ approved: false, amount: 0, message: msg, returnUrl: 'fastride://payment-complete' }));
    }
  });

  const finish = (req: Request, res: Response, p: Row, trip: Row, result: { approved: boolean; reference?: string; message?: string; raw?: unknown }, method: string, needsReview = false) => {
    tx(db, () => {
      db.prepare('UPDATE payments SET status = ?, method = ?, provider_ref = ?, needs_review = ?, error = ?, raw = ?, updated_at = ? WHERE id = ?')
        .run(result.approved ? 'approved' : 'declined', method, result.reference ?? null, needsReview ? 1 : 0, result.approved ? null : result.message ?? 'declined', JSON.stringify(result.raw ?? null), now(), p.id);
      if (result.approved && p.purpose === 'fare' && trip.status === 'awaiting_payment') {
        patchTrip(db, trip.id, { status: 'pending', requested_at: now() });
        logEvent(db, trip.id, p.user_id, 'paid', { amount: p.amount, method });
      }
      if (result.approved && p.purpose === 'tip') {
        patchTrip(db, trip.id, { tip: trip.tip + p.amount });
        logEvent(db, trip.id, p.user_id, 'tipped', { amount: p.amount, method });
      }
    });
    if (result.approved && p.purpose === 'fare' && trip.status === 'awaiting_payment') announcePending(tripRow(db, trip.id));
    if (result.approved && p.purpose === 'tip' && trip.driver_id) hub.notify([trip.driver_id], 'You received a tip', `$${p.amount.toFixed(2)} from your rider. Thank you!`, { tripId: trip.id });
    publishTrip(db, hub, trip.id);
    // A declined attempt gets a fresh link so the rider can try another card.
    let retryUrl: string | undefined;
    if (!result.approved) {
      const token = randomBytes(24).toString('base64url');
      const pid = id('pay');
      db.prepare('INSERT INTO payments (id,trip_id,user_id,purpose,amount,status,provider,page_token,created_at,updated_at) VALUES (?,?,?,?,?,?,?,?,?,?)').run(pid, p.trip_id, p.user_id, p.purpose, p.amount, 'pending', p.provider, token, now(), now());
      retryUrl = `${config.publicUrl}/pay/${pid}?t=${token}&return=${encodeURIComponent(String(req.query.return ?? ''))}`;
    }
    res.type('html').send(resultPage({ approved: result.approved, amount: p.amount, message: result.message, returnUrl: returnUrl(req, p, result.approved ? 'approved' : 'declined'), retryUrl }));
  };

  const assertPending = (p: Row, trip: Row) => {
    if (p.status !== 'pending') throw new HttpError(409, p.status === 'approved' ? 'This payment is already complete' : 'This payment link has expired');
    if (trip.status === 'canceled') throw new HttpError(409, 'This ride was canceled');
    if (now() - p.created_at > 60 * 60000) throw new HttpError(410, 'This payment link has expired. Go back to the app to try again.');
  };

  r.get('/pay/:id', page((req, res) => {
    const { payment, trip } = load(req);
    if (payment.status === 'approved') return res.type('html').send(resultPage({ approved: true, amount: payment.amount, returnUrl: returnUrl(req, payment, 'approved') }));
    assertPending(payment, trip);
    res.set('Cache-Control', 'no-store').type('html').send(paymentPage({ payment, trip, postUrl: selfUrl(req), applePayUrl: selfUrl(req, '/apple-pay') }));
  }));

  r.post('/pay/:id', express.urlencoded({ extended: false, limit: '16kb' }), page(async (req, res) => {
    const { payment, trip } = load(req);
    assertPending(payment, trip);
    db.prepare("UPDATE payments SET status = 'pending', updated_at = ? WHERE id = ?").run(now(), payment.id);
    const desc = `Fast-Ride ${payment.purpose} ${trip.id}`;
    const result = payanywhereEnabled()
      ? await chargeCardToken({ amount: payment.amount, cardToken: String(req.body['card-token'] ?? ''), avs: safeJson(req.body['avs-fields-data']), invoice: payment.id, description: desc }).catch((e) => ({ approved: false, message: (e as Error).message }))
      : mockCharge(payment.amount, String(req.body['test-last4'] ?? ''));
    finish(req, res, payment, trip, result, 'card');
  }));

  r.post('/pay/:id/apple-pay', express.json({ limit: '32kb' }), page((req, res) => {
    const { payment, trip } = load(req);
    assertPending(payment, trip);
    const body = req.body ?? {};
    if (!payanywhereEnabled()) return finish(req, res, payment, trip, mockCharge(payment.amount, undefined), 'apple_pay');
    // North's SDK runs the Apple Pay charge and reports the result to the page. The response format is not
    // in the public guide, so approvals are recorded with needs_review until they are confirmed against
    // Payments Hub (or a server-side transaction lookup once North provides one).
    const reference = body.uniq_id ?? body.data?.uniq_id ?? body.transactionId;
    const approved = body.status === 'success';
    finish(req, res, payment, trip, { approved, reference, message: approved ? undefined : 'Apple Pay was not completed', raw: body }, 'apple_pay', approved);
  }));

  r.get('/.well-known/apple-developer-merchantid-domain-association', (_req, res) => {
    if (!config.apple.merchantDomainFile) return res.status(404).end();
    res.type('text/plain').send(readFileSync(config.apple.merchantDomainFile));
  });
  return r;
}

function safeJson(s: unknown) {
  try { return typeof s === 'string' && s ? JSON.parse(s) : undefined; } catch { return undefined; }
}

export { estimateRoute };
