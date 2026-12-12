export const fmtDate = (ts: number) => new Date(ts).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
export const fmtTime = (ts: number) => new Date(ts).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
export const initialsOf = (name: string) => name.split(' ').filter(Boolean).map((s) => s[0]).join('').slice(0, 2).toUpperCase() || '?';
export const paymentIcon = (kind: string) => (kind === 'apple_pay' ? 'logo-apple' : kind === 'corporate' ? 'briefcase' : kind === 'cash' ? 'cash' : 'card') as 'card';
