import { rmSync } from 'node:fs';
import { config } from './config.ts';
import { type Db, id, now, openDb, tx } from './db.ts';

/**
 * Reference data (fleet, published rates, DFW places) and demo accounts.
 * Published figures come from fast-ride.com/rates. Values marked "app formula"
 * are assumptions for Fast-Ride to confirm.
 */
export function seedReference(db: Db) {
  const has = db.prepare('SELECT COUNT(*) AS n FROM vehicles').get() as { n: number };
  if (has.n > 0) return;
  tx(db, () => {
    const v = db.prepare('INSERT INTO vehicles (id,name,model,seats,bags,hourly_rate,hourly_minimum,transfer_factor,blurb,sort) VALUES (?,?,?,?,?,?,?,?,?,?)');
    v.run('suburban', 'Premium SUV', '2025–26 Chevrolet Suburban', 6, 6, 145, 4, 1, 'Spacious, discreet, professional chauffeur', 1);
    v.run('escalade', 'Escalade', '2026 Cadillac Escalade', 6, 5, 195, 4, 195 / 145, 'Top-tier luxury SUV', 2);

    const p = db.prepare('INSERT INTO pricing_config (key,value,note) VALUES (?,?,?)');
    p.run('minimum_charge', 125, 'published');
    p.run('hourly_gratuity_rate', 0.2, 'published');
    p.run('base_fare', 55, 'app formula, Premium SUV');
    p.run('per_mile', 5.25, 'app formula, Premium SUV');
    p.run('peak_multiplier', 1, 'ops-controlled');

    const f = db.prepare('INSERT INTO flat_rates (from_zone,to_zone,price) VALUES (?,?,?)');
    f.run('downtown-dallas', 'dfw-airport', 165);
    f.run('downtown-dallas', 'love-field', 95);
    f.run('dfw-airport', 'downtown-dallas', 165);
    f.run('frisco', 'dfw-airport', 195);
    f.run('frisco', 'love-field', 195);

    const pl = db.prepare('INSERT INTO places (id,name,address,lat,lng,kind,zone,sort) VALUES (?,?,?,?,?,?,?,?)');
    PLACES.forEach((x, i) => pl.run(x[0], x[1], x[2], x[3], x[4], x[5], x[6], i));

    const pr = db.prepare('INSERT INTO promos (code,pct) VALUES (?,?)');
    pr.run('WELCOME10', 0.1);
    pr.run('DFW15', 0.15);
  });
}

const PLACES: [string, string, string, number, number, string | null, string | null][] = [
  ['dfw', 'DFW International Airport', '2400 Aviation Dr, DFW Airport, TX', 32.8998, -97.0403, 'airport', 'dfw-airport'],
  ['dal', 'Dallas Love Field', '8008 Herb Kelleher Way, Dallas, TX', 32.8471, -96.8518, 'airport', 'love-field'],
  ['addison', 'Addison Airport (FBO)', '4505 Claire Chennault St, Addison, TX', 32.9686, -96.8364, 'fbo', null],
  ['meacham', 'Fort Worth Meacham Airport', '201 American Concourse, Fort Worth, TX', 32.8198, -97.3624, 'fbo', null],
  ['downtown', 'Downtown Dallas', 'Main St & Akard St, Dallas, TX', 32.7811, -96.7988, 'area', 'downtown-dallas'],
  ['adolphus', 'The Adolphus Hotel', '1321 Commerce St, Dallas, TX', 32.7799, -96.7995, 'hotel', 'downtown-dallas'],
  ['aac', 'American Airlines Center', '2500 Victory Ave, Dallas, TX', 32.7905, -96.8103, 'venue', 'downtown-dallas'],
  ['frisco', 'Frisco Station', 'Warren Pkwy, Frisco, TX', 33.1065, -96.8238, 'area', 'frisco'],
  ['star', 'The Star in Frisco', '1 Cowboys Way, Frisco, TX', 33.1103, -96.8287, 'venue', 'frisco'],
  ['att', 'AT&T Stadium', '1 AT&T Way, Arlington, TX', 32.7473, -97.0945, 'venue', null],
  ['uptown', 'Uptown Dallas', 'McKinney Ave, Dallas, TX', 32.8007, -96.8014, 'area', null],
  ['northpark', 'NorthPark Center', '8687 N Central Expy, Dallas, TX', 32.8687, -96.7737, 'venue', null],
  ['legacy', 'Legacy West, Plano', '7800 Windrose Ave, Plano, TX', 33.0771, -96.8243, 'area', null],
  ['fw-sundance', 'Sundance Square, Fort Worth', '420 Main St, Fort Worth, TX', 32.7555, -97.3308, 'area', null],
  ['stockyards', 'Fort Worth Stockyards', '131 E Exchange Ave, Fort Worth, TX', 32.7893, -97.3473, 'venue', null],
  ['gaylord', 'Gaylord Texan Resort', '1501 Gaylord Trail, Grapevine, TX', 32.9541, -97.0626, 'hotel', null],
  ['highland', 'Highland Park Village', '47 Highland Park Village, Dallas, TX', 32.8361, -96.8059, 'venue', null],
];

/** Demo accounts for development. Never run in production. */
export function seedDemo(db: Db) {
  const has = db.prepare("SELECT COUNT(*) AS n FROM users WHERE role IN ('driver','admin')").get() as { n: number };
  if (has.n > 0) return;
  const t = now();
  tx(db, () => {
    const u = db.prepare('INSERT INTO users (id,phone,name,email,role,rating,created_at) VALUES (?,?,?,?,?,?,?)');
    const d = db.prepare('INSERT INTO drivers (user_id,vehicle_id,vehicle,color,plate,years,trips_count,online,simulated,lat,lng,heading,location_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?)');
    u.run('usr_ops', '+12145550100', 'Fast-Ride Ops', 'reservation@fast-ride.com', 'admin', 5, t);
    // Simulated chauffeurs drive themselves in dev once ops assigns them (SIMULATE_DRIVERS).
    u.run('usr_marcus', '+12145550101', 'Marcus Webb', 'marcus@example.com', 'driver', 4.98, t);
    d.run('usr_marcus', 'suburban', 'Chevrolet Suburban', 'Black', 'FRD 2214', 9, 3412, 1, 1, 32.7905, -96.8103, 90, t);
    u.run('usr_elena', '+12145550102', 'Elena Ruiz', 'elena@example.com', 'driver', 4.97, t);
    d.run('usr_elena', 'escalade', 'Cadillac Escalade', 'Black', 'FRD 7781', 6, 2087, 1, 1, 32.8007, -96.8014, 180, t);
    u.run('usr_dana', '+12145550103', 'Dana Brooks', 'dana@example.com', 'driver', 4.95, t);
    d.run('usr_dana', 'suburban', 'Chevrolet Suburban', 'Black', 'FRD 4410', 4, 1290, 0, 1, 32.8471, -96.8518, 0, t);
    // A real (non-simulated) chauffeur account for trying the driver app.
    u.run('usr_chris', '+12145550199', 'Chris Dalton', 'chris@example.com', 'driver', 4.99, t);
    d.run('usr_chris', 'suburban', 'Chevrolet Suburban', 'Black', 'FRD 9902', 11, 4630, 0, 0, null, null, null, null);
    // Demo rider with a little history.
    u.run('usr_jordan', '+12145550123', 'Jordan Ellis', 'jordan@example.com', 'rider', 5, t - 120 * 86400000);
    db.prepare('UPDATE users SET business_account = 1 WHERE id = ?').run('usr_jordan');
    const sp = db.prepare('INSERT INTO saved_places (id,user_id,name,address,lat,lng,kind,zone,created_at) VALUES (?,?,?,?,?,?,?,?,?)');
    sp.run(id('plc'), 'usr_jordan', 'Home', '4512 Lemmon Ave, Dallas, TX', 32.8168, -96.8099, 'home', null, t);
    sp.run(id('plc'), 'usr_jordan', 'Work', '2200 Ross Ave, Dallas, TX', 32.7871, -96.7978, 'work', 'downtown-dallas', t);

    const day = 86400000;
    const at = (daysAgo: number, h: number, m: number) => { const x = new Date(t - daysAgo * day); x.setHours(h, m, 0, 0); return x.getTime(); };
    const place = (pid: string) => {
      const r = db.prepare('SELECT * FROM places WHERE id = ?').get(pid) as any;
      return JSON.stringify({ id: r.id, name: r.name, address: r.address, coord: { latitude: r.lat, longitude: r.lng }, kind: r.kind ?? undefined, zone: r.zone ?? undefined });
    };
    const trip = db.prepare(`INSERT INTO trips (id,rider_id,driver_id,kind,status,pickup,dropoff,vehicle_id,passengers,hours,payment_method,total,lines,miles,minutes,pin,progress,rating,tip,created_at,requested_at,assigned_at,completed_at,updated_at)
      VALUES (?,?,?,?, 'completed', ?,?,?,?,?, 'card', ?,?,?,?, '0000', 1, 5, ?, ?,?,?,?,?)`);
    const pay = db.prepare(`INSERT INTO payments (id,trip_id,user_id,purpose,amount,status,provider,method,page_token,created_at,updated_at) VALUES (?,?,?,?,?, 'approved', 'mock', 'card', '-', ?, ?)`);
    const hist = [
      { d: at(2, 7, 40), drv: 'usr_marcus', from: 'adolphus', to: 'dfw', v: 'suburban', total: 165, tip: 25, lines: [{ label: 'Flat airport rate', amount: 165 }], miles: 20.9, min: 34 },
      { d: at(9, 16, 15), drv: 'usr_elena', from: 'star', to: 'dal', v: 'escalade', total: 262, tip: 40, lines: [{ label: 'Flat airport rate', amount: 262 }], miles: 23.4, min: 38 },
    ];
    for (const h of hist) {
      const tid = id('trp');
      trip.run(tid, 'usr_jordan', h.drv, 'transfer', place(h.from), place(h.to), h.v, 1, null, h.total, JSON.stringify(h.lines), h.miles, h.min, h.tip, h.d, h.d, h.d, h.d + h.min * 60000, h.d);
      pay.run(id('pay'), tid, 'usr_jordan', 'fare', h.total, h.d, h.d);
      pay.run(id('pay'), tid, 'usr_jordan', 'tip', h.tip, h.d, h.d);
    }
    const hid = id('trp');
    const hd = at(21, 18, 0);
    trip.run(hid, 'usr_jordan', 'usr_elena', 'hourly', place('uptown'), null, 'escalade', 4, 4, 936, JSON.stringify([{ label: '4 hr × $195/hr', amount: 780 }, { label: 'Chauffeur gratuity (20%)', amount: 156 }]), null, null, 0, hd, hd, hd, hd + 4 * 3600000, hd);
    pay.run(id('pay'), hid, 'usr_jordan', 'fare', 936, hd, hd);
  });
}

// `npm run seed` resets the dev database.
if (import.meta.url === `file://${process.argv[1]}`) {
  if (process.argv.includes('--reset')) rmSync(config.dbPath, { force: true }), rmSync(config.dbPath + '-wal', { force: true }), rmSync(config.dbPath + '-shm', { force: true });
  const db = openDb();
  seedReference(db);
  seedDemo(db);
  console.log('Seeded', config.dbPath);
}
