import { useEffect, useState } from 'react';
export const fmtDate = (ts: number) => new Date(ts).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
export const fmtTime = (ts: number) => new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const initialsOf = (name: string) => name.split(' ').filter(Boolean).map((s) => s[0]).join('').slice(0, 2).toUpperCase() || '?';
export const paymentIcon = (kind: string) => (kind === 'apple_pay' ? 'logo-apple' : kind === 'corporate' ? 'briefcase' : kind === 'cash' ? 'cash' : 'card') as 'card';
export const homeFor = (role: string) => (role === 'driver' ? '/driver' : role === 'admin' ? '/ops' : '/home') as '/home';
export const statusLabel: Record<string, string> = {
  awaiting_payment: 'Awaiting payment', pending: 'Needs chauffeur', assigned: 'Assigned', en_route: 'Chauffeur en route',
  arrived: 'Chauffeur arrived', in_progress: 'On trip', completed: 'Completed', canceled: 'Canceled',
};
export const whenLabel = (ts?: number) => (ts ? `${fmtDate(ts)}, ${fmtTime(ts)}` : 'ASAP');

/** Current time that re-renders every `ms` (keeps render pure for countdowns and "ASAP" times). */
export function useNow(ms = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), ms); return () => clearInterval(t); }, [ms]);
  return now;
}
