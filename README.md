# Kerala Lottery — Ticket Booking & Operations Platform

Full-stack Next.js (App Router) application backed by **Neon Postgres** and **Neon Auth**, featuring live ticket inventory, 15-minute reservation holds, role-based dashboards (`Customer`, `Admin`, `Super admin`), counter sales receipts, draw results, and analytics.

---

## Repository Structure

```text
.
├── database/
│   └── 001_initial.sql          # Core tables: events, tickets, bookings, audit_log, organizers
└── live/                        # Next.js application root (set Vercel Root Directory to `live`)
    ├── app/                     # App Router pages & API route handlers
    ├── database/                # Incremental SQL migrations (002–017)
    ├── lib/                     # Database pool, Neon Auth wrapper, support config
    ├── scripts/                 # Neon health check, expiry worker, and PGlite test suites
    ├── vercel.json              # Vercel Cron configuration for reservation expiry
    ├── .env.example             # Environment variable template
    └── package.json
```

---

## Tech Stack

- **Framework:** Next.js `16.5.3` (App Router, Turbopack), React `19.3.1`
- **Database:** PostgreSQL via `pg` (targeted at Neon Postgres pooled connections)
- **Authentication & RBAC:** `@neon/auth` (email sign-in/sign-up) + `app_roles` (`admin`, `superadmin`)
- **Testing:** `@electric-sql/pglite` embedded Postgres test suites

---

## Local Development Setup

### 1. Install Dependencies

```bash
cd live
npm install
```

### 2. Configure Environment Variables

Copy `live/.env.example` to `live/.env.local` and fill in your credentials:

```env
# Required: Neon Postgres pooled connection string
DATABASE_URL=postgresql://...

# Required: Neon Auth endpoint & cookie secret (at least 32 characters)
NEON_AUTH_BASE_URL=https://...
NEON_AUTH_COOKIE_SECRET=<32+-char-random-secret>

# Required for scheduled reservation expiry (at least 32 characters)
CRON_SECRET=<32+-char-random-secret>
RESERVATION_CRON_SECRET=<32+-char-random-secret>

# Optional public support details
SUPPORT_PHONE=
SUPPORT_EMAIL=
SUPPORT_ADDRESS=
SUPPORT_WHATSAPP=
SUPPORT_HOURS=
```

### 3. Apply Database Migrations

Run the SQL migrations in order against your Neon database (skip `003_sample_inventory.sql` and `007_optional_reference_demo.sql` in production):

1. `database/001_initial.sql`
2. `live/database/002_roles.sql`
3. `live/database/004_results_support.sql`
4. `live/database/005_prize_tiers.sql`
5. `live/database/006_offline_payments.sql`
6. `live/database/008_community_support.sql`
7. `live/database/009_checkout_details.sql`
8. `live/database/010_reservation_expiry.sql`
9. `live/database/011_draw_cutoff.sql`
10. `live/database/012_customer_directory.sql`
11. `live/database/013_counter_sales.sql`
12. `live/database/014_demo_bookings.sql`
13. `live/database/015_demo_booking_details.sql`
14. `live/database/016_production_fixes.sql`
15. `live/database/017_production_collections.sql` *(seeds 5 collections, 30 prize tiers, and 500 tickets)*

### 4. Verify & Run

```bash
cd live
npm run check:neon   # Verifies DB tables, indexes, Neon Auth user access, and Auth endpoint
npm run dev          # Starts Next.js dev server on http://localhost:3000
```

### 5. Grant Initial Superadmin Role

1. Sign up on `/status`.
2. Run in your Neon SQL Editor:

```sql
INSERT INTO app_roles (user_id, role)
SELECT id::text, 'superadmin'
FROM neon_auth."user"
WHERE email = 'your-admin@example.com'
ON CONFLICT (user_id) DO UPDATE SET role = 'superadmin';
```

---

## Available Scripts (`live/`)

| Command | Description |
| --- | --- |
| `npm run dev` | Start Next.js development server on port `3000` |
| `npm run build` | Build production bundle |
| `npm run start` | Start production server on port `3000` |
| `npm run check:neon` | Validate `DATABASE_URL`, migrations, `neon_auth."user"` access, and Auth endpoint |
| `npm run worker:expiry` | Run standalone background worker to expire unpaid 15-minute reservations |
| `npm run test:flow` | End-to-end API, RBAC, booking, and receipt tests against PGlite |
| `npm run test:expiry` | Reservation expiry and draw cutoff tests against PGlite |
| `npm run test:worker` | Expiry worker batch, retry, and shutdown tests |
| `npm run test:checkout` | Retired endpoint (`410`) checks |

---

## Vercel Deployment

1. Import this repository in **Vercel** and set **Root Directory** to `live`.
2. Add `DATABASE_URL`, `NEON_AUTH_BASE_URL`, `NEON_AUTH_COOKIE_SECRET`, and `CRON_SECRET` (plus any optional `SUPPORT_*` variables) in **Project Settings → Environment Variables**.
3. Deploy — `live/vercel.json` automatically schedules `/api/cron/expire-reservations` (`0 0 * * *`).
4. Add your deployed `https://<your-domain>` URL to **Trusted Domains** in **Neon Auth**.
