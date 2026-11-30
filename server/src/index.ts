import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { Hono } from 'hono';
import { serve } from '@hono/node-server';
import { serveStatic } from '@hono/node-server/serve-static';
import type { Context, Next } from 'hono';
import { initDb, isInMemory, q } from './db.js';
import {
  addDays, candidateSlots, isBusinessDay, isValidDateStr, isValidTimeStr,
  todayStr, utcToWarsawParts, warsawToUtc, warsawWeekday, BOOKING_WINDOW_DAYS, LEAD_TIME_MIN,
} from './time.js';
import { createDepositPaymentIntent, handleStripeWebhook, publishableKey, refundBooking, stripeEnabled } from './payments.js';

const PORT = Number(process.env.PORT || 3000);
const ADMIN_EMAIL = process.env.ADMIN_EMAIL || 'demo@bookly.local';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin123';
const TOKEN_SECRET = process.env.ADMIN_TOKEN_SECRET || ADMIN_PASSWORD || 'bookly-dev-secret';
// Unpaid pending bookings expire after this long and stop holding the slot.
const PENDING_TTL_MIN = 30;

const app = new Hono();

// ---------- admin auth (HMAC-signed token, MVP level) ----------

function b64url(buf: Buffer | string): string {
  return Buffer.from(buf).toString('base64url');
}

function signToken(): string {
  const payload = { sub: 'admin', exp: Date.now() + 12 * 3600 * 1000 };
  const body = b64url(JSON.stringify(payload));
  const sig = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('hex');
  return `${body}.${sig}`;
}

function verifyToken(token: string): boolean {
  const [body, sig] = token.split('.');
  if (!body || !sig) return false;
  const expected = crypto.createHmac('sha256', TOKEN_SECRET).update(body).digest('hex');
  if (expected !== sig) return false;
  try {
    const payload = JSON.parse(Buffer.from(body, 'base64url').toString());
    return payload.sub === 'admin' && payload.exp > Date.now();
  } catch {
    return false;
  }
}

async function requireAdmin(c: Context, next: Next) {
  const header = c.req.header('authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : '';
  if (!verifyToken(token)) {
    return c.json({ error: 'unauthorized' }, 401);
  }
  await next();
}

function bookingCode(): string {
  return `BK-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
}

// Busy intervals for a day; cancelled bookings and expired unpaid ones do not block slots.
const BUSY_SQL = `SELECT start_at, end_at FROM bookings
  WHERE status <> 'cancelled'
    AND NOT (status = 'pending_payment' AND created_at < $3)
    AND start_at < $1 AND end_at > $2`;

function busyCutoff(): string {
  return new Date(Date.now() - PENDING_TTL_MIN * 60 * 1000).toISOString();
}

async function freeSlots(serviceId: number, date: string): Promise<{ durationMin: number; slots: string[] } | null> {
  const services = await q('SELECT id, duration_min AS "durationMin" FROM services WHERE id = $1 AND active = TRUE', [serviceId]);
  if (services.length === 0) return null;
  const durationMin = services[0].durationMin as number;

  const dayStart = warsawToUtc(date, '00:00');
  const dayEnd = warsawToUtc(addDays(date, 1), '00:00');
  const busy = await q(BUSY_SQL, [dayEnd.toISOString(), dayStart.toISOString(), busyCutoff()]);
  const now = new Date(Date.now() + LEAD_TIME_MIN * 60 * 1000);

  const slots = candidateSlots(date, durationMin)
    .filter((s) => new Date(s.startUtc) >= now)
    .filter((s) => {
      const start = new Date(s.startUtc);
      const end = new Date(start.getTime() + durationMin * 60 * 1000);
      return !busy.some((b) => new Date(b.start_at) < end && new Date(b.end_at) > start);
    })
    .map((s) => s.time);

  return { durationMin, slots };
}

// ---------- public API ----------

app.get('/api/health', (c) => c.json({ ok: true, stripe: stripeEnabled, db: isInMemory() ? 'memory' : 'postgres' }));

app.get('/api/config', (c) => {
  return c.json({
    bookingWindowDays: BOOKING_WINDOW_DAYS,
    openTime: '09:00',
    closeTime: '19:00',
    payments: stripeEnabled ? 'stripe' : 'demo',
    publishableKey: stripeEnabled ? publishableKey : '',
    currency: 'PLN',
    timeZone: 'Europe/Warsaw',
  });
});

app.get('/api/services', async (c) => {
  const rows = await q('SELECT id, name, description, duration_min AS "durationMin", price_cents AS "priceCents", deposit_cents AS "depositCents" FROM services WHERE active = TRUE ORDER BY id');
  return c.json({ services: rows });
});

// Next business days with real free slots — powers the "Dostępne dziś" card on the home page.
app.get('/api/today', async (c) => {
  const services = await q('SELECT id, name, duration_min AS "durationMin", price_cents AS "priceCents", deposit_cents AS "depositCents" FROM services WHERE active = TRUE ORDER BY id LIMIT 1');
  if (services.length === 0) return c.json({ error: 'no services' }, 404);
  const service = services[0];

  const start = todayStr();
  const days: Array<{ date: string; weekday: number; slots: string[] }> = [];
  for (let i = 0; i < 14 && days.filter((d) => d.slots.length > 0).length < 4; i++) {
    const date = addDays(start, i);
    if (!isBusinessDay(date)) continue;
    const free = await freeSlots(service.id, date);
    if (!free) continue;
    const day = { date, weekday: warsawWeekday(date), slots: free.slots };
    if (day.slots.length > 0) days.push(day);
    if (days.length >= 4) break;
  }
  return c.json({ service, days });
});

// Slot counts for every business day of a month — powers the calendar grid.
app.get('/api/month', async (c) => {
  const serviceId = Number(c.req.query('serviceId'));
  const month = String(c.req.query('month') || '');
  if (!serviceId || !/^\d{4}-\d{2}$/.test(month)) {
    return c.json({ error: 'serviceId and month (YYYY-MM) are required' }, 400);
  }
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const today = todayStr();
  const last = addDays(today, BOOKING_WINDOW_DAYS);
  const days: Array<{ date: string; slots: number }> = [];
  for (let d = 1; d <= daysInMonth; d++) {
    const date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    if (date < today || date > last) continue;
    if (!isBusinessDay(date)) continue;
    const free = await freeSlots(serviceId, date);
    if (!free) return c.json({ error: 'unknown service' }, 404);
    days.push({ date, slots: free.slots.length });
  }
  return c.json({ month, days });
});

app.get('/api/availability', async (c) => {
  const serviceId = Number(c.req.query('serviceId'));
  const date = c.req.query('date') || '';
  if (!serviceId || !isValidDateStr(date)) {
    return c.json({ error: 'serviceId and date (YYYY-MM-DD) are required' }, 400);
  }
  const free = await freeSlots(serviceId, date);
  if (!free) return c.json({ error: 'unknown service' }, 404);
  return c.json({ date, slots: free.slots, businessDay: isBusinessDay(date) });
});

app.post('/api/bookings', async (c) => {
  const body = await c.req.json().catch(() => null);
  const serviceId = Number(body?.serviceId);
  const date = String(body?.date || '');
  const slot = String(body?.slot || '');
  const customerName = String(body?.customerName || '').trim();
  const customerPhone = String(body?.customerPhone || '').trim();
  const customerEmail = String(body?.customerEmail || '').trim();
  const notes = String(body?.notes || '').trim().slice(0, 500);

  if (!serviceId || !isValidDateStr(date) || !isValidTimeStr(slot)) {
    return c.json({ error: 'serviceId, date and slot are required' }, 400);
  }
  if (customerName.length < 2) return c.json({ error: 'customerName too short' }, 400);
  if (!/^\+?[0-9\s-]{9,15}$/.test(customerPhone)) return c.json({ error: 'invalid phone' }, 400);
  // e-mail is optional; when given it must look like an address
  if (customerEmail && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(customerEmail)) {
    return c.json({ error: 'invalid email' }, 400);
  }

  const services = await q('SELECT * FROM services WHERE id = $1 AND active = TRUE', [serviceId]);
  if (services.length === 0) return c.json({ error: 'unknown service' }, 404);
  const service = services[0];
  const durationMin = service.duration_min as number;

  if (!candidateSlots(date, durationMin).some((s) => s.time === slot)) {
    return c.json({ error: 'slot not available' }, 409);
  }

  const startUtc = warsawToUtc(date, slot);
  const endUtc = new Date(startUtc.getTime() + durationMin * 60 * 1000);
  if (startUtc < new Date(Date.now() + LEAD_TIME_MIN * 60 * 1000)) {
    return c.json({ error: 'slot is too soon' }, 409);
  }

  const overlap = await q(
    `SELECT id FROM bookings
     WHERE status <> 'cancelled'
       AND NOT (status = 'pending_payment' AND created_at < $3)
       AND start_at < $1 AND end_at > $2`,
    [endUtc.toISOString(), startUtc.toISOString(), busyCutoff()]
  );
  if (overlap.length > 0) return c.json({ error: 'slot already taken' }, 409);

  const code = bookingCode();
  const inserted = await q(
    `INSERT INTO bookings (code, service_id, start_at, end_at, customer_name, customer_phone, customer_email, notes)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
     RETURNING id, code, start_at, status, payment_status`,
    [code, serviceId, startUtc.toISOString(), endUtc.toISOString(), customerName, customerPhone, customerEmail, notes || null]
  );
  const booking = inserted[0];

  const payment = await createDepositPaymentIntent({
    bookingId: booking.id,
    code,
    amountCents: service.deposit_cents,
    customerEmail,
    description: `${service.name} ${date} ${slot}`,
  });

  return c.json({
    bookingId: booking.id,
    code,
    status: booking.status,
    payment,
    startAt: booking.start_at,
  }, 201);
});

app.get('/api/bookings/:id', async (c) => {
  const id = Number(c.req.param('id'));
  const rows = await q(
    `SELECT b.id, b.code, b.start_at, b.end_at, b.status, b.payment_status, b.customer_name, b.customer_email,
            s.name AS service_name, s.duration_min AS duration_min, s.price_cents, s.deposit_cents
     FROM bookings b JOIN services s ON s.id = b.service_id WHERE b.id = $1`,
    [id]
  );
  if (rows.length === 0) return c.json({ error: 'not found' }, 404);
  const b = rows[0];
  const start = utcToWarsawParts(b.start_at);
  const end = utcToWarsawParts(b.end_at);
  return c.json({
    booking: {
      id: b.id,
      code: b.code,
      serviceName: b.service_name,
      date: start.date,
      time: start.time,
      endTime: end.time,
      durationMin: b.duration_min,
      priceCents: b.price_cents,
      depositCents: b.deposit_cents,
      customerName: b.customer_name,
      customerEmail: b.customer_email,
      status: b.status,
      paymentStatus: b.payment_status,
    },
  });
});

// Demo-mode payment confirmation (disabled when Stripe is configured).
app.post('/api/payments/demo-confirm', async (c) => {
  if (stripeEnabled) return c.json({ error: 'stripe mode active, demo confirm disabled' }, 400);
  const body = await c.req.json().catch(() => null);
  const id = Number(body?.bookingId);
  const rows = await q('SELECT id, status FROM bookings WHERE id = $1', [id]);
  if (rows.length === 0) return c.json({ error: 'not found' }, 404);
  if (rows[0].status === 'cancelled') return c.json({ error: 'cancelled' }, 409);
  await q(`UPDATE bookings SET status = 'confirmed', payment_status = 'paid' WHERE id = $1`, [id]);
  return c.json({ ok: true, bookingId: id, status: 'confirmed', paymentStatus: 'paid' });
});

// Stripe webhook (raw body, signature verified in payments.ts).
app.post('/api/webhooks/stripe', async (c) => {
  const raw = await c.req.text();
  const sig = c.req.header('stripe-signature') || '';
  try {
    const result = await handleStripeWebhook(raw, sig);
    if (result) {
      await q(
        `UPDATE bookings SET status = 'confirmed', payment_status = 'paid', stripe_payment_intent = $2
         WHERE id = $1 AND status <> 'cancelled'`,
        [result.bookingId, result.paymentIntent]
      );
      return c.json({ received: true, bookingId: result.bookingId });
    }
    return c.json({ received: true });
  } catch {
    return c.json({ error: 'invalid webhook' }, 400);
  }
});

// ---------- admin API ----------

app.post('/api/admin/login', async (c) => {
  const body = await c.req.json().catch(() => null);
  const email = String(body?.email || '').trim().toLowerCase();
  const password = String(body?.password || '');
  if (email !== ADMIN_EMAIL.toLowerCase() || password !== ADMIN_PASSWORD) {
    return c.json({ error: 'invalid credentials' }, 401);
  }
  return c.json({ token: signToken() });
});

app.get('/api/admin/bookings', requireAdmin, async (c) => {
  const status = c.req.query('status');
  const base = `SELECT b.id, b.code, b.start_at, b.end_at, b.customer_name, b.customer_phone, b.customer_email,
            b.notes, b.status, b.payment_status, b.cancel_reason, b.created_at,
            s.name AS service_name, s.duration_min AS duration_min, s.price_cents, s.deposit_cents
     FROM bookings b JOIN services s ON s.id = b.service_id`;
  const rows = status
    ? await q(`${base} WHERE b.status = $1 ORDER BY b.start_at DESC`, [status])
    : await q(`${base} ORDER BY b.start_at DESC`);

  const bookings = rows.map((b) => {
    const start = utcToWarsawParts(b.start_at);
    const end = utcToWarsawParts(b.end_at);
    const created = utcToWarsawParts(b.created_at);
    return {
      id: b.id,
      code: b.code,
      serviceName: b.service_name,
      date: start.date,
      time: start.time,
      endTime: end.time,
      durationMin: b.duration_min,
      priceCents: b.price_cents,
      depositCents: b.deposit_cents,
      customerName: b.customer_name,
      customerPhone: b.customer_phone,
      customerEmail: b.customer_email,
      notes: b.notes,
      status: b.status,
      paymentStatus: b.payment_status,
      cancelReason: b.cancel_reason,
      createdAt: created.iso,
    };
  });
  return c.json({ bookings });
});

app.post('/api/admin/bookings/:id/cancel', requireAdmin, async (c) => {
  const id = Number(c.req.param('id'));
  const body = await c.req.json().catch(() => null);
  const reason = String(body?.reason || '').trim().slice(0, 120) || null;
  const rows = await q('SELECT id, status, payment_status, stripe_payment_intent FROM bookings WHERE id = $1', [id]);
  if (rows.length === 0) return c.json({ error: 'not found' }, 404);
  const b = rows[0];
  if (b.status === 'cancelled') return c.json({ ok: true, already: true });
  if (b.payment_status === 'paid') {
    await refundBooking({ stripePaymentIntent: b.stripe_payment_intent });
    await q(`UPDATE bookings SET status = 'cancelled', payment_status = 'refunded', cancel_reason = $2 WHERE id = $1`, [id, reason]);
  } else {
    await q(`UPDATE bookings SET status = 'cancelled', cancel_reason = $2 WHERE id = $1`, [id, reason]);
  }
  return c.json({ ok: true, bookingId: id, status: 'cancelled' });
});

// ---------- static client ----------

const CLIENT_DIST = fs.existsSync(path.resolve('client-dist'))
  ? path.resolve('client-dist')
  : path.resolve('../client/dist');

if (fs.existsSync(CLIENT_DIST)) {
  app.use('/*', serveStatic({ root: CLIENT_DIST }));
  app.get('*', (c) => {
    if (c.req.path.startsWith('/api/')) return c.notFound();
    return c.html(fs.readFileSync(path.join(CLIENT_DIST, 'index.html'), 'utf-8'));
  });
} else {
  app.get('*', (c) => {
    if (c.req.path.startsWith('/api/')) return c.notFound();
    return c.text('Client not built. Run `npm run build` in client/ (dev: use Vite on :5173).', 500);
  });
}

await initDb();

serve({ fetch: app.fetch, port: PORT }, (info) => {
  console.log(`Bookly server listening on http://localhost:${info.port} (db: ${isInMemory() ? 'in-memory' : 'postgres'}, payments: ${stripeEnabled ? 'stripe' : 'demo'})`);
});
