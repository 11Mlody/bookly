// Database layer. Uses a real PostgreSQL pool when DATABASE_URL is set,
// otherwise an in-memory PostgreSQL-compatible store (pg-mem) so the app
// runs standalone for local demos and tests.

import pg from 'pg';
import { newDb } from 'pg-mem';

export interface Queryable {
  query(text: string, params?: unknown[]): Promise<{ rows: any[] }>;
}

let pool: Queryable;
let usingMem = false;

if (process.env.DATABASE_URL) {
  pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
} else {
  const mem = newDb();
  const adapter = mem.adapters.createPg();
  pool = new adapter.Pool() as unknown as Queryable;
  usingMem = true;
}

export function isInMemory(): boolean {
  return usingMem;
}

export async function q(text: string, params: unknown[] = []): Promise<any[]> {
  const res = await pool.query(text, params);
  return res.rows;
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS services (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  duration_min INTEGER NOT NULL,
  price_cents INTEGER NOT NULL,
  deposit_cents INTEGER NOT NULL DEFAULT 0,
  active BOOLEAN NOT NULL DEFAULT TRUE
);

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  service_id INTEGER NOT NULL REFERENCES services(id),
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending_payment',
  payment_status TEXT NOT NULL DEFAULT 'unpaid',
  stripe_session_id TEXT,
  stripe_payment_intent TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bookings_start_idx ON bookings (start_at);
CREATE INDEX IF NOT EXISTS bookings_status_idx ON bookings (status);
`;

const SEED_SERVICES: Array<[string, string, number, number, number]> = [
  ['Strzyżenie klasyczne', 'Klasyczne strzyżenie nożyczkami i maszynką, mycie głowy, stylizacja.', 45, 8000, 3000],
  ['Strzyżenie + broda', 'Strzyżenie klasyczne plus pielęgnacja i stylizacja brody.', 60, 11000, 4000],
  ['Golenie brzytwą', 'Tradycyjne golenie brzytwą z gorącym ręcznikiem i olejkiem.', 30, 6000, 2000],
];

export async function initDb(): Promise<void> {
  await q(SCHEMA);
  const rows = await q('SELECT COUNT(*)::int AS c FROM services');
  if (rows[0].c === 0) {
    for (const [name, description, durationMin, priceCents, depositCents] of SEED_SERVICES) {
      await q(
        'INSERT INTO services (name, description, duration_min, price_cents, deposit_cents) VALUES ($1, $2, $3, $4, $5)',
        [name, description, durationMin, priceCents, depositCents]
      );
    }
  }
}
