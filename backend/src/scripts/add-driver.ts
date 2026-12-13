// Usage: npm run add-driver -- --name "Marcus Webb" --phone 2145550101 --vehicle suburban --plate "FRD 2214" [--color Black] [--years 9] [--admin]
import { normalizePhone } from '../auth.ts';
import { id, now, openDb } from '../db.ts';
import { seedReference } from '../seed.ts';

const args = Object.fromEntries(process.argv.slice(2).join(' ').split('--').filter(Boolean).map((p) => { const [k, ...v] = p.trim().split(' '); return [k, v.join(' ').replace(/^"|"$/g, '')]; }));
const db = openDb();
seedReference(db);
const phone = normalizePhone(args.phone);
if (!args.name) throw new Error('--name is required');
const existing = db.prepare('SELECT id FROM users WHERE phone = ?').get(phone) as { id: string } | undefined;
const uid = existing?.id ?? id('usr');
if (existing) db.prepare('UPDATE users SET name = ?, role = ? WHERE id = ?').run(args.name, 'admin' in args ? 'admin' : 'driver', uid);
else db.prepare('INSERT INTO users (id, phone, name, role, created_at) VALUES (?,?,?,?,?)').run(uid, phone, args.name, 'admin' in args ? 'admin' : 'driver', now());
if (!('admin' in args)) {
  const v = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(args.vehicle ?? 'suburban') as any;
  if (!v) throw new Error('--vehicle must be suburban or escalade');
  if (!args.plate) throw new Error('--plate is required');
  db.prepare(`INSERT INTO drivers (user_id, vehicle_id, vehicle, color, plate, years) VALUES (?,?,?,?,?,?)
    ON CONFLICT(user_id) DO UPDATE SET vehicle_id = excluded.vehicle_id, vehicle = excluded.vehicle, color = excluded.color, plate = excluded.plate, years = excluded.years`)
    .run(uid, v.id, v.model.replace(/^[\d–-]+\s*/, ''), args.color || 'Black', args.plate, Number(args.years) || 0);
}
console.log(`${'admin' in args ? 'Ops user' : 'Chauffeur'} ready: ${args.name} (${phone}). They sign in to the Fast-Ride app with this number.`);
