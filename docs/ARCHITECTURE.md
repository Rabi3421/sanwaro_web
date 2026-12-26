# Architecture

## Today
```
Browser -> Next.js 16 (pages, server actions, a few routes)
             -> src/server/* business rules -> Postgres 17 + PostGIS (Supabase, Mumbai)
             -> SMTP email | Razorpay | WhatsApp Cloud API (test mode) | SMS (not connected)
Scheduler -> GET /api/whatsapp/dispatch every 5 minutes (CRON_SECRET)
```

| Path | Holds |
|---|---|
| `src/app/(marketing)` | Public site, `/salons`, `/s/[slug]`, booking, `/bookings` |
| `src/app/(auth)` | Login, two-step, activation, password reset, workspace choice |
| `src/app/partner` | Owner sign-up and dashboard |
| `src/app/staff` | Staff portal |
| `src/app/admin` | Sanwaro HQ |
| `src/app/t/[code]`, `src/app/r/[code]` | Public queue token and receipt |
| `src/server` | Business rules, database, login, messages |
| `src/lib` | Pure logic shared by server and browser |
| `db/migrations` | Plain SQL, applied in order by `scripts/db-migrate.mjs` |
| `src/data/mock` | Old sample data; nothing imports it |

## Access
- `sessions` stores only a hash of the cookie token; sessions last 30 days.
- Sign in with phone code, email and password, or Staff ID and PIN. HQ roles also need an
  authenticator code.
- Platform roles: `USER`, `EXECUTIVE`, `SUPER_ADMIN` (`users.platform_role`).
- Salon roles: `OWNER`, `RECEPTION`, `STAFF` (`salon_members.role`). Job titles are labels only.
- `requireMembership(roles, next)` finds the salon and role; `refuseChangesWhileViewing` keeps the
  super admin's "view as" read-only.
- The app connects as the table owner. Row level security with no policies blocks Supabase's
  public API; it does not separate salons. That is the job of the `salonId` in every query.

## Main records
- **`appointments`** holds online bookings, phone bookings and walk-ins. Check-in gives a booking a
  queue token. `appointments_no_double_booking` stops overlapping bookings for one stylist; it
  does not cover walk-ins.
- **`bills`, `bill_items`, `bill_payments`**: all sales go through `createSale` (`pos.ts`).
- **`salon_subscriptions`**: dates only. Trial, active, grace and expired are worked out on the
  server. `applyPayment` applies each payment once, from browser or webhook.
- **`customers`** are per salon, matched by phone, and may link to a `users` account.

## Planned
| Change | Phase |
|---|---|
| Separate production database | 9 |
| "Queue changed" signal through Supabase Realtime, with no personal data; polling as backup | 3 |
| Permission table with Manager and Accountant roles | 4 |
| `/api/v1` over the same server functions, with app login tokens | 5 |
| Expo app using types generated from the API description | 6 |

## Foundations
- **Connections:** Vercel uses Supabase's transaction pooler (port 6543), up to 3 connections per copy,
  one query at a time on each. Don't raise `max_pipeline` in `db.ts`: queries hang. Keep nothing on a
  connection between transactions.
- **Taking turns:** `takeTurns` (`db.ts`) is the first statement of a transaction that hands out a
  token or bill number, or books a stylist.
- **Limits:** `hit()` in `rate-limit.ts` counts in the database before the work is done.
- **Files:** one private Storage bucket. `/api/uploads/[id]` checks access and passes the file on. ID
  documents: the uploader, and HQ staff after two-step sign-in. Without Storage keys, files go in
  the `uploads` table.
- **Errors:** `instrumentation.ts` → `error-alert.ts` emails the founder, without personal details, at
  most once an hour per problem.

