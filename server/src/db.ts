// Database layer. Uses a real PostgreSQL pool when DATABASE_URL is set,
// otherwise an in-memory PostgreSQL-compatible store (pg-mem) so the app
// runs standalone for local demos and tests.

import pg from 'pg';
import { newDb } from 'pg-mem';
import { addDays, isBusinessDay, todayStr, warsawToUtc } from './time.js';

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
  code TEXT,
  service_id INTEGER NOT NULL REFERENCES services(id),
  start_at TIMESTAMPTZ NOT NULL,
  end_at TIMESTAMPTZ NOT NULL,
  customer_name TEXT NOT NULL,
  customer_phone TEXT NOT NULL,
  customer_email TEXT NOT NULL,
  notes TEXT,
  status TEXT NOT NULL DEFAULT 'pending_payment',
  payment_status TEXT NOT NULL DEFAULT 'unpaid',
  stripe_session_id TEXT,
  stripe_payment_intent TEXT,
  cancel_reason TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS bookings_start_idx ON bookings (start_at);
CREATE INDEX IF NOT EXISTS bookings_status_idx ON bookings (status);
`;

// Keep older databases working after schema additions.
const MIGRATIONS = [
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS code TEXT',
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS notes TEXT',
  'ALTER TABLE bookings ADD COLUMN IF NOT EXISTS cancel_reason TEXT',
];

// demo data — fictional services and prices for the portfolio project.
const SEED_SERVICES: Array<[string, string, number, number, number]> = [
  ['Strzyżenie włosów', 'Klasyczne cięcie nożyczkami i maszynką, mycie, stylizacja.', 45, 8000, 5000],
  ['Strzyżenie brody', 'Kształtowanie i pielęgnacja brody gorącym ręcznikiem.', 30, 6000, 5000],
  ['Włosy + broda', 'Pełny pakiet: cięcie, broda, mycie i stylizacja.', 75, 12000, 5000],
  ['Strzyżenie dziecięce', 'Cięcie dla dzieci do 12 lat.', 30, 5000, 5000],
];

// demo bookings — only when SEED_DEMO=1, so the owner panel is not empty on a fresh demo DB.
// [dayIndex, time, serviceId, name, phone, email, status, paymentStatus, code]
const SEED_BOOKINGS: Array<[number, string, number, string, string, string, string, string, string]> = [
  [0, '10:00', 1, 'Marek Zieliński', '601 102 334', 'marek.zielinski@example.com', 'confirmed', 'paid', 'BK-4F0A'],
  [0, '12:00', 2, 'Piotr Nowicki', '602 118 725', '', 'confirmed', 'paid', 'BK-8C31'],
  [0, '14:00', 4, 'Anna Kowalska', '605 220 981', 'anna.kowalska@example.com', 'confirmed', 'paid', 'BK-1D57'],
  [0, '16:00', 3, 'Tomasz Lis', '607 331 440', '', 'pending_payment', 'unpaid', 'BK-5E92'],
  [1, '09:30', 2, 'Kamil Nowak', '660 214 887', '', 'confirmed', 'paid', 'BK-2B76'],
  [1, '11:00', 1, 'Ewa Mazur', '662 900 145', 'ewa.mazur@example.com', 'confirmed', 'paid', 'BK-7A03'],
  [1, '13:00', 3, 'Jakub Wróbel', '664 512 300', '', 'cancelled', 'refunded', 'BK-3C48'],
  [2, '15:00', 4, 'Ola Sikora', '668 774 019', 'ola.sikora@example.com', 'confirmed', 'paid', 'BK-9F15'],
];

export async function initDb(): Promise<void> {
  await q(SCHEMA);
  for (const stmt of MIGRATIONS) {
    try {
      await q(stmt);
    } catch {
      // in-memory store may not support every ALTER; the base schema already has the columns
    }
  }
  const rows = await q('SELECT COUNT(*)::int AS c FROM services');
  if (rows[0].c === 0) {
    for (const [name, description, durationMin, priceCents, depositCents] of SEED_SERVICES) {
      await q(
        'INSERT INTO services (name, description, duration_min, price_cents, deposit_cents) VALUES ($1, $2, $3, $4, $5)',
        [name, description, durationMin, priceCents, depositCents]
      );
    }
  }
  if (process.env.SEED_DEMO === '1') await seedDemoBookings();
}

async function seedDemoBookings(): Promise<void> {
  const existing = await q('SELECT COUNT(*)::int AS c FROM bookings');
  if (existing[0].c > 0) return;

  const services = await q('SELECT id, duration_min FROM services ORDER BY id');
  if (services.length === 0) return;

  // Open days starting today; closed days are skipped so every demo booking is plausible.
  const days: string[] = [];
  for (let offset = 0; offset < 14 && days.length < 3; offset++) {
    const date = addDays(todayStr(), offset);
    if (isBusinessDay(date)) days.push(date);
  }
  if (days.length === 0) return;

  for (const [dayIndex, time, serviceId, name, phone, email, status, paymentStatus, code] of SEED_BOOKINGS) {
    const date = days[Math.min(dayIndex, days.length - 1)];
    const service = services.find((s) => s.id === serviceId) ?? services[0];
    const start = warsawToUtc(date, time);
    const end = new Date(start.getTime() + service.duration_min * 60 * 1000);
    await q(
      `INSERT INTO bookings
         (code, service_id, start_at, end_at, customer_name, customer_phone, customer_email,
          notes, status, payment_status, cancel_reason, created_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7, NULL, $8, $9, $10, now())`,
      [
        code, service.id, start.toISOString(), end.toISOString(), name, phone, email,
        status, paymentStatus, status === 'cancelled' ? 'Klient' : null,
      ]
    );
  }
}
