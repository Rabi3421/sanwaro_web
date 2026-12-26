# Sanwaro web

Salon software for India by RNP Tech Solutions. One Next.js app serves the public website, owner
dashboard, staff portal and Super Admin (HQ), and will serve the API for the mobile app in
`../sanwaro_app`. The founder works alone, so prefer simple, low-maintenance solutions.

## Start here each session
1. `docs/STATUS.md`: what is done, known issues, next task.
2. `docs/ROADMAP.md`: phases and their "done when" checks.
3. `docs/DECISIONS.md`: what is settled. Don't reopen a decision without new evidence.
4. As needed: `docs/PRODUCT.md`, `docs/ARCHITECTURE.md`, `docs/TESTING.md`.

At the end of a phase, or when a fact changes, update STATUS and any other file it affects.

## Ask the founder first
- Anything that changes data in a shared or live database: migrations, seeds,
  `admin:create`, `test:cleanup`, or clicking through sign-up, booking or payment.
- Creating the production database, deploying, paid services, live payments, messages to real
  people, store submissions.
- Starting the next roadmap phase, merging a phase branch, or a major design change.

Never print, commit or share values from `.env.local`.

## Commands
| Command | Use |
|---|---|
| `npm run dev` | Development server on port 4028 |
| `npm run type-check`, `npm run lint`, `npm run build` | Run all three before finishing |
| `npm test` | Tests on a throwaway local database; read `docs/TESTING.md` first |
| `npm start` | Production server, after a build |
| `npm run db:migrate` | Applies new files in `db/migrations`; ask first |

On Windows, stop the dev server before `npm install`: it locks a file inside `node_modules`.

## Code rules
- Business rules live in `src/server/*`, pure shared logic in `src/lib/*`. Server actions and
  routes stay thin: check access, call the server function, return its result.
- Every salon query is limited by a `salonId` from `requireMembership`, never from the browser.
- Plan limits come from `src/lib/plans.ts` through `src/server/entitlements.ts`. Don't test plan
  names elsewhere.
- Prices, totals and access are decided on the server. Money is in whole rupees; only Razorpay
  calls use paise.
- Salon dates and times are India time; use the helpers in `src/lib/slots.ts`.
- Server functions return `{ ok: true, ... } | { ok: false, error }` with plain-English errors.
- Limit anything a stranger can repeat with `hit()`. A transaction that hands out a number or a
  stylist's time starts with `takeTurns()`.
- Sensitive changes write to `audit_log` through `audit()`.
- This is Next.js 16: check `node_modules/next/dist/docs` before using an API from memory.
- Migrations are numbered, never edited once applied, and only add. Each new table enables row
  level security in the same file.
- Advertise only what is built. No invented numbers, ratings or reviews.
- Customers are never told that a salon's plan has ended.
