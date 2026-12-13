import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { randomBytes } from 'node:crypto';
import { config } from './config.ts';

export type Row = Record<string, any>;

export function openDb(path = config.dbPath) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec(SCHEMA);
  return db;
}

export type Db = ReturnType<typeof openDb>;

export const id = (prefix: string) => `${prefix}_${randomBytes(8).toString('hex')}`;
export const now = () => Date.now();

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  phone TEXT UNIQUE,
  apple_sub TEXT UNIQUE,
  name TEXT NOT NULL DEFAULT '',
  email TEXT NOT NULL DEFAULT '',
  role TEXT NOT NULL DEFAULT 'rider' CHECK (role IN ('rider','driver','admin')),
  rating REAL NOT NULL DEFAULT 5.0,
  business_account INTEGER NOT NULL DEFAULT 0,
  push_token TEXT,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS otp_codes (
  phone TEXT PRIMARY KEY,
  code TEXT,
  expires_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS drivers (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id),
  vehicle TEXT NOT NULL,
  color TEXT NOT NULL DEFAULT 'Black',
  plate TEXT NOT NULL,
  years INTEGER NOT NULL DEFAULT 0,
  trips_count INTEGER NOT NULL DEFAULT 0,
  online INTEGER NOT NULL DEFAULT 0,
  simulated INTEGER NOT NULL DEFAULT 0,
  lat REAL, lng REAL, heading REAL,
  location_at INTEGER
);
CREATE TABLE IF NOT EXISTS vehicles (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL,
  model TEXT NOT NULL,
  seats INTEGER NOT NULL,
  bags INTEGER NOT NULL,
  hourly_rate REAL NOT NULL,
  hourly_minimum INTEGER NOT NULL,
  transfer_factor REAL NOT NULL,
  blurb TEXT NOT NULL,
  sort INTEGER NOT NULL DEFAULT 0,
  active INTEGER NOT NULL DEFAULT 1
);
CREATE TABLE IF NOT EXISTS pricing_config (key TEXT PRIMARY KEY, value REAL NOT NULL, note TEXT);
CREATE TABLE IF NOT EXISTS flat_rates (
  from_zone TEXT NOT NULL, to_zone TEXT NOT NULL, price REAL NOT NULL,
  PRIMARY KEY (from_zone, to_zone)
);
CREATE TABLE IF NOT EXISTS places (
  id TEXT PRIMARY KEY, name TEXT NOT NULL, address TEXT NOT NULL,
  lat REAL NOT NULL, lng REAL NOT NULL, kind TEXT, zone TEXT, sort INTEGER NOT NULL DEFAULT 0
);
CREATE TABLE IF NOT EXISTS saved_places (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, address TEXT NOT NULL, lat REAL NOT NULL, lng REAL NOT NULL,
  kind TEXT, zone TEXT, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS promos (code TEXT PRIMARY KEY, pct REAL NOT NULL, active INTEGER NOT NULL DEFAULT 1);
CREATE TABLE IF NOT EXISTS user_promos (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code TEXT NOT NULL REFERENCES promos(code),
  applied_at INTEGER NOT NULL,
  used_trip_id TEXT,
  PRIMARY KEY (user_id, code)
);
CREATE TABLE IF NOT EXISTS trips (
  id TEXT PRIMARY KEY,
  rider_id TEXT NOT NULL REFERENCES users(id),
  driver_id TEXT REFERENCES users(id),
  kind TEXT NOT NULL CHECK (kind IN ('transfer','hourly')),
  status TEXT NOT NULL,
  pickup TEXT NOT NULL,
  dropoff TEXT,
  vehicle_id TEXT NOT NULL REFERENCES vehicles(id),
  passengers INTEGER NOT NULL DEFAULT 1,
  hours INTEGER,
  flight_number TEXT,
  notes TEXT,
  payment_method TEXT NOT NULL CHECK (payment_method IN ('card','business')),
  total REAL NOT NULL,
  lines TEXT NOT NULL,
  miles REAL, minutes INTEGER,
  route TEXT,
  promo_code TEXT,
  pin TEXT NOT NULL,
  progress REAL NOT NULL DEFAULT 0,
  eta_min INTEGER,
  rating INTEGER,
  tip REAL NOT NULL DEFAULT 0,
  scheduled_at INTEGER,
  created_at INTEGER NOT NULL,
  requested_at INTEGER,
  assigned_at INTEGER, en_route_at INTEGER, arrived_at INTEGER, started_at INTEGER, completed_at INTEGER,
  canceled_at INTEGER, canceled_by TEXT,
  updated_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS trips_rider ON trips(rider_id, created_at DESC);
CREATE INDEX IF NOT EXISTS trips_driver ON trips(driver_id, created_at DESC);
CREATE INDEX IF NOT EXISTS trips_status ON trips(status);
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  trip_id TEXT NOT NULL REFERENCES trips(id),
  user_id TEXT NOT NULL REFERENCES users(id),
  purpose TEXT NOT NULL CHECK (purpose IN ('fare','tip')),
  amount REAL NOT NULL,
  status TEXT NOT NULL CHECK (status IN ('pending','approved','declined','refund_due','refunded')),
  provider TEXT NOT NULL,
  method TEXT,
  provider_ref TEXT,
  needs_review INTEGER NOT NULL DEFAULT 0,
  page_token TEXT NOT NULL,
  error TEXT,
  raw TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  thread TEXT NOT NULL,           -- 'trip:<tripId>' (rider<->chauffeur) or 'ops:<driverId>' (ops<->chauffeur)
  sender_id TEXT NOT NULL REFERENCES users(id),
  text TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
CREATE INDEX IF NOT EXISTS messages_thread ON messages(thread, created_at);
CREATE TABLE IF NOT EXISTS thread_reads (
  user_id TEXT NOT NULL, thread TEXT NOT NULL, read_at INTEGER NOT NULL,
  PRIMARY KEY (user_id, thread)
);
CREATE TABLE IF NOT EXISTS trusted_contacts (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name TEXT NOT NULL, phone TEXT NOT NULL, created_at INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS trip_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  trip_id TEXT NOT NULL REFERENCES trips(id),
  actor_id TEXT,
  event TEXT NOT NULL,
  detail TEXT,
  created_at INTEGER NOT NULL
);
`;

export function tx<T>(db: Db, fn: () => T): T {
  db.exec('BEGIN');
  try {
    const r = fn();
    db.exec('COMMIT');
    return r;
  } catch (e) {
    db.exec('ROLLBACK');
    throw e;
  }
}
