# Bookly — booking system for a local business (barber / trainer / salon)

Bookly is a small MVP booking app: a customer picks a service, a free time slot and pays a
deposit online; the business owner manages bookings in a simple admin panel.

Built as a portfolio project. All services, prices and bookings are demo data.

- Live demo: _(link added after the Coolify deploy)_
- Screenshots: see the "Screens" section below.

## Features (MVP)

- Landing page with a live "available today" card fed by the API, services and pricing
- Booking flow in three steps: service -> date + free slot -> customer data -> deposit payment
- Live availability: Mon-Fri 09:00-19:00, Sat 09:00-15:00, closed Sunday (Europe/Warsaw),
  30-minute grid, 60-day booking window, 2h lead time, overlap protection based on
  service duration (a 75-minute service blocks three grid slots)
- Deposit payment with Stripe Payment Element (test mode) + signed webhook that confirms the
  booking; a simulated demo mode runs when no Stripe keys are configured
- Admin panel (`/admin`): e-mail/password login, KPI row, tabs with counters, table with a
  detail row, cancellation with a reason (frees the slot and refunds the deposit when Stripe
  is configured)
- Polish UI, dark barber theme with a brass accent, responsive down to 390 px, self-hosted
  display font (Instrument Serif)

## Stack

- **Client:** React 18 + TypeScript + Vite
- **Server:** Node.js + Hono (TypeScript); serves the API and the built client
- **Database:** PostgreSQL (`pg`); falls back to an in-memory PostgreSQL-compatible store
  (`pg-mem`) when `DATABASE_URL` is not set, so the demo runs without Docker
- **Payments:** Stripe PaymentIntent + Payment Element (test mode), webhook-signed confirmation
- **Deploy:** Docker (multi-stage `Dockerfile`) + `docker-compose.yml` (app + PostgreSQL),
  ready for Coolify

## Run locally

Requires Node.js >= 20 (the project also runs under Bun: replace `npm` with `bun`).

```bash
# 1. build and start the server on :3000 (in-memory DB, demo payments)
cd client && npm install && npm run build && cd ../server
npm install && npm run build && npm start

# or with real PostgreSQL + Stripe test keys:
cp .env.example .env      # fill in DATABASE_URL, STRIPE_SECRET_KEY, STRIPE_PUBLISHABLE_KEY
DATABASE_URL=postgres://... STRIPE_SECRET_KEY=sk_test_... npm start

# 2. client dev server on :5173 (proxies /api to :3000)
cd client && npm run dev
```

With Docker (PostgreSQL included):

```bash
docker compose up --build
# app on http://localhost:3000
```

Open the app at http://localhost:3000, the owner panel at http://localhost:3000/admin.

Demo admin credentials: `demo@bookly.local` / `admin123` (change with `ADMIN_EMAIL` and
`ADMIN_PASSWORD`). Set `SEED_DEMO=1` to insert fictional bookings on the first start of an
empty database, so the panel is not empty on a fresh demo.

## Configuration (environment variables)

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port (default 3000) |
| `DATABASE_URL` | PostgreSQL connection string; empty = in-memory demo DB |
| `ADMIN_EMAIL` | Admin panel e-mail (default `demo@bookly.local`) |
| `ADMIN_PASSWORD` | Admin panel password |
| `ADMIN_TOKEN_SECRET` | Secret for signing admin tokens |
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_test_...`, test mode); empty = demo payments |
| `STRIPE_PUBLISHABLE_KEY` | Stripe publishable key (`pk_test_...`), read by the client via `/api/config` |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret (`whsec_...`) |
| `PUBLIC_URL` | Public base URL of the deployment (used by Stripe return URLs) |
| `SEED_DEMO` | `1` = insert fictional bookings into an empty database on start |

Stripe webhook endpoint: `POST /api/webhooks/stripe` (event `payment_intent.succeeded`).

### Stripe test mode

Without Stripe keys the app runs payments in demo mode: the payment step shows a "tryb demo"
notice and calls `POST /api/payments/demo-confirm` instead of Stripe.

To exercise the real integration, set the three `STRIPE_*` variables to test-mode values and
add a webhook endpoint pointing at `/api/webhooks/stripe`. Use the test card `4242 4242 4242 4242`
with any future expiry date and any CVC. No real money moves in test mode.

## API overview

- `GET /api/health`, `GET /api/config` (`payments` mode + publishable key)
- `GET /api/services`
- `GET /api/today` — the service and next free slots for the "available today" card
- `GET /api/month?serviceId=&month=YYYY-MM` — free-slot counts per day for the calendar
- `GET /api/availability?serviceId=&date=YYYY-MM-DD`
- `POST /api/bookings` `{serviceId, date, slot, customerName, customerPhone, customerEmail?, notes?}`
  (`customerEmail` is optional; the confirmation screen shows the code either way)
- `GET /api/bookings/:id`
- `POST /api/payments/demo-confirm` (demo mode only)
- `POST /api/webhooks/stripe`
- `POST /api/admin/login` -> `{token}`
- `GET /api/admin/bookings` (Bearer token)
- `POST /api/admin/bookings/:id/cancel` `{reason?}` (Bearer token)

A booking created without a completed payment stays `pending_payment` and stops blocking its
slot after 30 minutes.

## Deploy (Coolify)

Point a Coolify "Docker Compose" service at this repository (or use the `Dockerfile`).
`docker-compose.yml` starts PostgreSQL 16 + the app; set `ADMIN_EMAIL`, `ADMIN_PASSWORD`,
`ADMIN_TOKEN_SECRET`, `PUBLIC_URL`, `SEED_DEMO=1` and the Stripe test keys as environment
variables. The compose file is the single source of truth for the deployment.

## Screens

| Screen | File |
| --- | --- |
| Home, 1440x900 | `screens/home-1440x900.png` |
| Booking, step 2 (calendar + slots), 1440x810 | `screens/booking-step2-1440x810.png` |
| Booking, step 3 (form + deposit), 1440x810 | `screens/booking-step3-1440x810.png` |
| Confirmation, 1440x810 | `screens/confirm-1440x810.png` |
| Admin login, 1440x810 | `screens/admin-login-1440x810.png` |
| Admin panel, 1440x810 | `screens/admin-panel-1440x810.png` |
| Mobile home, 375x812 | `screens/home-375x812.png` |
| Mobile booking, step 2 / step 3, 375x812 | `screens/booking-step2-375x812.png`, `screens/booking-step3-375x812.png` |
| Mobile admin panel, 375x812 | `screens/admin-panel-375x812.png` |

## Project structure

```
├── Dockerfile              # multi-stage: client build -> server build -> runtime
├── docker-compose.yml      # app + postgres (Coolify-ready)
├── .env.example
├── screens/                # screen captures used in the portfolio write-up
├── client/                 # React + Vite SPA (/, /rezerwacja, /admin, /admin/login)
│   ├── public/fonts/       # self-hosted Instrument Serif (woff2)
│   └── src/styles/         # tokens.css + per-page stylesheets
└── server/                 # Hono API, static serving, pg / pg-mem data layer
```
