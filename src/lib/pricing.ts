// Prices are computed by the backend (backend/src/pricing.ts). The app only formats them.
export type VehicleId = 'suburban' | 'escalade';
export type Vehicle = { id: VehicleId; name: string; model: string; seats: number; bags: number; hourlyRate: number; hourlyMinimum: number; transferFactor: number; blurb: string };
export type FareLine = { label: string; amount: number };

export const money = (n: number, cents = false) =>
  (n < 0 ? '-' : '') + '$' + Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 });
