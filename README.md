# Bookly — booking system for a local business (barber / trainer / salon)

Bookly is a small MVP booking app: a customer picks a service, a free time slot and pays a
deposit online; the business owner manages bookings in a simple admin panel.

## Features (MVP)

- Landing page with services and pricing
- Booking flow: service -> date -> free slot -> customer form -> deposit payment
- Live availability (business hours Tue-Sat 09:00-18:00 Europe/Warsaw, 30-min grid,
  14-day booking window, 2h lead time, overlap protection)
- Deposit payment via Stripe Checkout (test mode) + webhook that confirms the booking;
  simulated demo mode when no Stripe keys are configured
- Admin panel (`/#/admin`): login, bookings list with filters, cancellation
  (frees the slot; refunds the deposit when Stripe is configured)
- Single-tenant (one calendar), Polish UI, dark + gold theme

## Stack

- **Client:** React 18 + TypeScript + Vite
- **Server:** Node.js + Hono (TypeScript), serves the API and the built client
- **Database:** PostgreSQL (`pg`); falls back to an in-memory PostgreSQL-compatible
  store (`pg-mem`) when `DATABASE_URL` is not set, so the demo runs without Docker
- **Payments:** Stripe Checkout (card / BLIK / P24), webhook-signed confirmation
- **Deploy:** Docker (multi-stage `Dockerfile`) + `docker-compose.yml` (app + PostgreSQL),
  ready for Coolify

## Run locally

Requires Node.js >= 20.

```bash
# 1. server (in-memory DB, demo payments) on :3000
cd server
npm install
npm run build
npm start
# API + built client (build it first) on http://localhost:3000

# or with real PostgreSQL + Stripe test keys:
cd server
cp ../.env.example ../.env   # fill in DATABASE_URL, STRIPE_SECRET_KEY, ...
DATABASE_URL=postgres://... STRIPE_SECRET_KEY=sk_test_... npm start

# 2. client dev server on :5173 (proxies /api to :3000)
cd client
npm install
npm run dev
```

With Docker (PostgreSQL included):

```bash
docker compose up --build
# app on http://localhost:3000
```

Default admin password for the local demo: `admin123` (set `ADMIN_PASSWORD` to change).

## Configuration (environment variables)

| Variable | Purpose |
| --- | --- |
| `PORT` | HTTP port (default 3000) |
| `DATABASE_URL` | PostgreSQL connection string; empty = in-memory demo DB |
| `ADMIN_PASSWORD` | Admin panel password |
| `ADMIN_TOKEN_SECRET` | Secret for signing admin tokens |
| `STRIPE_SECRET_KEY` | Stripe secret key (`sk_test_...` for test mode); empty = demo payments |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret (`whsec_...`) |
| `PUBLIC_URL` | Public base URL used in Stripe Checkout success/cancel URLs |

Stripe webhook endpoint: `POST /api/webhooks/stripe` (event `checkout.session.completed`).

## API overview

- `GET /api/health`, `GET /api/config`
- `GET /api/services`
- `GET /api/availability?serviceId=&date=YYYY-MM-DD`
- `POST /api/bookings` `{serviceId, date, slot, customerName, customerPhone, customerEmail}`
- `GET /api/bookings/:id`
- `POST /api/payments/demo-confirm` (demo mode only)
- `POST /api/webhooks/stripe`
- `POST /api/admin/login` -> `{token}`
- `GET /api/admin/bookings?status=` (Bearer token)
- `POST /api/admin/bookings/:id/cancel` (Bearer token)

## Deploy (Coolify)

Point a Coolify "Docker Compose" service at this repository (or the `Dockerfile`).
`docker-compose.yml` starts PostgreSQL 16 + the app; set `ADMIN_PASSWORD`,
`PUBLIC_URL` and the Stripe test keys as environment variables. The compose file is the
single source of truth for the deployment.

## Project structure

```
├── Dockerfile              # multi-stage: client build -> server build -> runtime
├── docker-compose.yml      # app + postgres (Coolify-ready)
├── .env.example
├── client/                 # React + Vite SPA (hash routes: /, /#/admin, /#/success)
└── server/                 # Hono API + static serving + pg/pg-mem data layer
```
