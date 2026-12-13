import type { Db } from './db.ts';
import { type Place, type Route, haversineMiles } from './geo.ts';

export type Vehicle = { id: string; name: string; model: string; seats: number; bags: number; hourlyRate: number; hourlyMinimum: number; transferFactor: number; blurb: string };
export type FareLine = { label: string; amount: number };

export function vehicles(db: Db): Vehicle[] {
  return (db.prepare('SELECT * FROM vehicles WHERE active = 1 ORDER BY sort').all() as any[]).map((v) => ({
    id: v.id, name: v.name, model: v.model, seats: v.seats, bags: v.bags, hourlyRate: v.hourly_rate,
    hourlyMinimum: v.hourly_minimum, transferFactor: v.transfer_factor, blurb: v.blurb,
  }));
}

export function pricingConfig(db: Db) {
  const rows = db.prepare('SELECT key, value FROM pricing_config').all() as { key: string; value: number }[];
  const m = Object.fromEntries(rows.map((r) => [r.key, r.value]));
  return {
    minimumCharge: m.minimum_charge ?? 125, hourlyGratuityRate: m.hourly_gratuity_rate ?? 0.2,
    baseFare: m.base_fare ?? 55, perMile: m.per_mile ?? 5.25, peakMultiplier: m.peak_multiplier ?? 1,
  };
}

/** Zones come from the server's own place list (within ~0.6 mi), never from the client. */
export function zoneFor(db: Db, p: Place): string | undefined {
  const zoned = db.prepare('SELECT lat, lng, zone FROM places WHERE zone IS NOT NULL').all() as any[];
  let best: { d: number; zone: string } | null = null;
  for (const z of zoned) {
    const d = haversineMiles(p.coord, { latitude: z.lat, longitude: z.lng });
    if (d < 0.6 && (!best || d < best.d)) best = { d, zone: z.zone };
  }
  if (best) return best.zone;
  // Broader downtown Dallas area.
  if (haversineMiles(p.coord, { latitude: 32.7811, longitude: -96.7988 }) < 1.5) return 'downtown-dallas';
  return undefined;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

export function quoteTransfer(db: Db, v: Vehicle, from: Place, to: Place, r: Route, promoPct = 0) {
  const cfg = pricingConfig(db);
  const fz = zoneFor(db, from), tz = zoneFor(db, to);
  const flat = fz && tz ? (db.prepare('SELECT price FROM flat_rates WHERE from_zone = ? AND to_zone = ?').get(fz, tz) as { price: number } | undefined)?.price : undefined;
  const lines: FareLine[] = [];
  let subtotal: number;
  if (flat !== undefined) {
    subtotal = Math.round(flat * v.transferFactor);
    lines.push({ label: 'Flat airport rate', amount: subtotal });
  } else {
    const base = cfg.baseFare * v.transferFactor;
    const dist = cfg.perMile * r.miles * v.transferFactor;
    lines.push({ label: 'Base fare', amount: round2(base) }, { label: `Distance (${r.miles} mi)`, amount: round2(dist) });
    subtotal = base + dist;
    const min = cfg.minimumCharge * v.transferFactor;
    if (subtotal < min) { lines.push({ label: 'Minimum charge adjustment', amount: round2(min - subtotal) }); subtotal = min; }
    subtotal = Math.round(subtotal);
  }
  if (cfg.peakMultiplier !== 1) {
    const extra = Math.round(subtotal * (cfg.peakMultiplier - 1));
    lines.push({ label: 'High-demand pricing', amount: extra });
    subtotal += extra;
  }
  if (promoPct > 0) {
    const off = Math.round(subtotal * promoPct);
    lines.push({ label: 'Promotion', amount: -off });
    subtotal -= off;
  }
  return { vehicleId: v.id, total: subtotal, lines, flatRate: flat !== undefined, miles: r.miles, minutes: r.minutes };
}

export function quoteHourly(db: Db, v: Vehicle, hours: number, promoPct = 0) {
  const cfg = pricingConfig(db);
  const billed = Math.max(Math.min(Math.round(hours), 24), v.hourlyMinimum);
  const base = billed * v.hourlyRate;
  const lines: FareLine[] = [{ label: `${billed} hr × $${v.hourlyRate}/hr`, amount: base }];
  let total = base;
  if (promoPct > 0) { const off = Math.round(base * promoPct); lines.push({ label: 'Promotion', amount: -off }); total -= off; }
  const gratuity = round2(base * cfg.hourlyGratuityRate);
  lines.push({ label: `Chauffeur gratuity (${Math.round(cfg.hourlyGratuityRate * 100)}%)`, amount: gratuity });
  total += gratuity;
  return { vehicleId: v.id, hours: billed, total: Math.round(total), lines };
}
