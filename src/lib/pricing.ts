import { Place, estimateRoute } from './places';

/**
 * Fast-Ride pricing. Published figures come from fast-ride.com/rates.
 * Distance pricing for routes without a published flat rate is an app-side
 * formula calibrated so it lands near the published airport rates. The
 * operator can change it here or serve it from a backend.
 */

export type VehicleId = 'suburban' | 'escalade' | 'sprinter' | 'minibus' | 'partybus' | 'coach';

export type Vehicle = {
  id: VehicleId;
  name: string;
  model: string;
  seats: number;
  bags: number;
  hourlyRate: number; // USD per hour (published)
  hourlyMinimum: number; // hours (published)
  /** Multiplier on Premium SUV transfer pricing. Derived from published hourly ratios. */
  transferFactor: number | null; // null = hourly/charter only
  blurb: string;
};

export const VEHICLES: Vehicle[] = [
  { id: 'suburban', name: 'Premium SUV', model: '2025–26 Chevrolet Suburban', seats: 6, bags: 6, hourlyRate: 145, hourlyMinimum: 4, transferFactor: 1, blurb: 'Spacious, discreet, professional chauffeur' },
  { id: 'escalade', name: 'Escalade', model: '2026 Cadillac Escalade', seats: 6, bags: 5, hourlyRate: 195, hourlyMinimum: 4, transferFactor: 195 / 145, blurb: 'Top-tier luxury SUV' },
  { id: 'sprinter', name: 'Sprinter', model: '2026 Mercedes-Benz Sprinter', seats: 14, bags: 12, hourlyRate: 165, hourlyMinimum: 6, transferFactor: 1.6, blurb: 'Executive van for teams and families' },
  { id: 'minibus', name: 'Mini Party Bus', model: 'Mini party bus', seats: 20, bags: 10, hourlyRate: 195, hourlyMinimum: 6, transferFactor: null, blurb: 'Birthdays, proms, nights out' },
  { id: 'partybus', name: 'Party Bus', model: 'Party bus · up to 32', seats: 32, bags: 16, hourlyRate: 250, hourlyMinimum: 6, transferFactor: null, blurb: 'Weddings, concerts, big groups' },
  { id: 'coach', name: 'Motor Coach', model: 'Motor coach · up to 55', seats: 55, bags: 55, hourlyRate: 285, hourlyMinimum: 8, transferFactor: null, blurb: 'Corporate events and tours' },
];

export const TRANSFER_VEHICLES = VEHICLES.filter((v) => v.transferFactor !== null);
export const vehicleById = (id: VehicleId) => VEHICLES.find((v) => v.id === id)!;

export const PRICING = {
  minimumCharge: 125, // published minimum transportation charge
  hourlyGratuityRate: 0.2, // published: 20% gratuity on hourly service
  baseFare: 55, // app formula (Premium SUV)
  perMile: 5.25, // app formula (Premium SUV)
  peakMultiplier: 1, // operator-controlled; published rates "may vary by demand"
  notes: 'Tolls, parking, airport fees and other charges may apply.',
};

type Zone = NonNullable<Place['zone']>;
// Published Premium SUV flat rates (fast-ride.com/rates).
const FLAT_RATES: { from: Zone; to: Zone; price: number }[] = [
  { from: 'downtown-dallas', to: 'dfw-airport', price: 165 },
  { from: 'downtown-dallas', to: 'love-field', price: 95 },
  { from: 'dfw-airport', to: 'downtown-dallas', price: 165 },
  { from: 'frisco', to: 'dfw-airport', price: 195 },
  { from: 'frisco', to: 'love-field', price: 195 },
];

export function flatRateFor(from: Place, to: Place): number | null {
  if (!from.zone || !to.zone) return null;
  return FLAT_RATES.find((r) => r.from === from.zone && r.to === to.zone)?.price ?? null;
}

export type FareLine = { label: string; amount: number };
export type FareQuote = {
  vehicle: Vehicle;
  total: number;
  lines: FareLine[];
  flatRate: boolean;
  miles: number;
  minutes: number;
};

const round = (n: number) => Math.round(n * 100) / 100;

export function quoteTransfer(vehicle: Vehicle, from: Place, to: Place, promoPct = 0): FareQuote {
  const { miles, minutes } = estimateRoute(from.coord, to.coord);
  const factor = vehicle.transferFactor ?? 1;
  const flat = flatRateFor(from, to);
  const lines: FareLine[] = [];
  let subtotal: number;
  if (flat !== null) {
    subtotal = Math.round(flat * factor);
    lines.push({ label: 'Flat airport rate', amount: subtotal });
  } else {
    const base = PRICING.baseFare * factor;
    const dist = PRICING.perMile * miles * factor;
    lines.push({ label: 'Base fare', amount: round(base) });
    lines.push({ label: `Distance (${miles} mi)`, amount: round(dist) });
    subtotal = base + dist;
    const min = PRICING.minimumCharge * factor;
    if (subtotal < min) {
      lines.push({ label: 'Minimum charge adjustment', amount: round(min - subtotal) });
      subtotal = min;
    }
    subtotal = Math.round(subtotal);
  }
  if (PRICING.peakMultiplier !== 1) {
    const extra = subtotal * (PRICING.peakMultiplier - 1);
    lines.push({ label: 'High-demand pricing', amount: round(extra) });
    subtotal += extra;
  }
  if (promoPct > 0) {
    const off = Math.round(subtotal * promoPct);
    lines.push({ label: 'Promotion', amount: -off });
    subtotal -= off;
  }
  return { vehicle, total: Math.round(subtotal), lines, flatRate: flat !== null, miles, minutes };
}

export function quoteHourly(vehicle: Vehicle, hours: number) {
  const billed = Math.max(hours, vehicle.hourlyMinimum);
  const base = billed * vehicle.hourlyRate;
  const gratuity = base * PRICING.hourlyGratuityRate;
  return {
    vehicle,
    hours: billed,
    lines: [
      { label: `${billed} hr × $${vehicle.hourlyRate}/hr`, amount: base },
      { label: 'Chauffeur gratuity (20%)', amount: gratuity },
    ] as FareLine[],
    total: Math.round(base + gratuity),
  };
}

export const money = (n: number, cents = false) =>
  (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
