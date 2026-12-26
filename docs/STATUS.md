# Status

Last updated: 2026-12-26. Update this at the end of every phase.

**Now:** Phase 1 is built on branch `phase-1-safe-foundations` and waits for the founder's review.
Phase 0 is merged.
**Before Phase 1 code runs anywhere:** apply migration 0035 to that database first (ask the founder).
Sign-in fails without it. The older code also works with 0035 applied.
**Next:** the Phase 1 items under "Waiting on the founder", then Phase 2.

| Phase | State |
|---|---|
| 0 Project memory and security patch | Done |
| 1 Safe foundations | Built, in review |
| 2 Public website | Not started |
| 3 Booking and queue engine | Not started |
| 4 Roles, accounts, notifications, HQ | Not started |
| 5 API for the app | Not started |
| 6 Mobile app | Not started |
| 7 Live payments and operations | Not started |
| 8 Release readiness | Not started |
| 9 Launch, pilot, ads | Not started |

## Features
From a code audit on 2026-12-26. "Built" means the code exists; most screens have not been clicked
through by hand. `TESTING.md` lists what has automated tests.

| Area | State | Missing |
|---|---|---|
| Public website | Mostly built | Six linked pages, honest numbers, salons in the sitemap |
| Discovery and salon pages | Built | Saved salons, next free slot, live wait, rating in search |
| Owner sign-up and approval | Built | Duplicate-location check |
| Online and desk booking | Built | Customer rescheduling, buffers |
| Walk-in queue | Partial | Respecting appointments, remote joining, "called" step |
| POS, bills, receipts, GST | Built | Refunds (a bill is voided instead), "Book and collect" |
| Menu, products, packages, memberships, offers, loyalty, reviews | Built | See `SALON_ADMIN_PLAN.md` |
| WhatsApp | Built, test mode | Meta account and keys, monthly caps |
| Staff portal, hours, time off, pay | Built | Manager and Accountant roles, recurring breaks |
| Subscriptions | Built and tested | A real Razorpay test payment, live keys, webhook |
| Super Admin | Mostly built | Review moderation, support tickets, customer and booking lookup, app controls |
| Email | Built | Live delivery not checked |
| SMS | Missing | Provider and DLT template |
| In-app list and push notifications | Missing | All |
| Account deletion and data export | Missing | All |
| API for the app | Missing | All |
| Mobile app | Missing | Still the React Native starter screen |
| CI and error alerts | Built | First run on GitHub; a real alert email from the live site |

## Known issues
| # | Issue | Where | Phase |
|---|---|---|---|
| 1 | Fixed: critical Next.js security holes | `package.json` | 0 |
| 2 | Phone login fails in production because no SMS sender is connected | `src/server/notify.ts` | 2 |
| 3 | Invented numbers on the business page; price shown as ₹0/month | `for-business/components/BusinessHero.tsx`, `WhySanwaroSection.tsx`, `PricingSection.tsx`; `_home/BusinessSection.tsx` | 2 |
| 4 | Linked pages don't exist: `/about`, `/contact`, `/support`, `/privacy`, `/terms`, `/cancellation-policy` | `src/config/navigation.ts` | 2 |
| 5 | Built: small, one-query-at-a-time connections for Vercel. Vercel's `DATABASE_URL` must use port 6543 | `src/server/db.ts` | 1 |
| 6 | One database for everything, with 15 public sample salons | Supabase | 1, 9 |
| 7 | Queue ignores appointments: a walk-in can take a barber who is booked minutes later | `src/lib/queue.ts`, `callNext` in `src/server/queue.ts` | 3 |
| 8 | Fixed: cancelling with "notify" on after the plan ended failed | `src/server/appointments.ts` | 1 |
| 9 | Fixed: login codes had no limit per internet address, and simultaneous guesses passed the 5-try limit. Passwords, two-step codes and resets had the same gap | `src/server/rate-limit.ts` | 1 |
| 10 | Fixed in files: row security in 0035; new databases keep PostGIS out of `public`. The current database's `spatial_ref_sys` belongs to Supabase, so switch off the Data API there | `db/migrations`, `scripts/db-migrate.mjs` | 1 |
| 11 | Built: private Supabase Storage. Waits for keys, then `npm run uploads:move` (4 files today) | `src/server/storage.ts` | 1 |
| 12 | GSTIN given at sign-up isn't copied to the salon | `approveApplication` in `src/server/review.ts` | 4 |
| 13 | Contact details, social and store links are placeholders | `src/config/site.ts` | 2 |
| 14 | Fixed: many people booking one time at once could get a server error (database deadlock) | `src/server/booking.ts` | 1 |
| 15 | Fixed: several sales at the same moment in one salon could fail | `src/server/pos.ts` | 1 |
| 16 | Fixed: HQ staff could open ID documents before two-step sign-in | `src/app/api/uploads/[id]` | 1 |
| 17 | Script limits in the content security policy are not set | `next.config.mjs` | 8 |
| 18 | 18 warnings from Next.js 16's new React lint rules | `npm run lint` | As files change |

Smaller items are in `TECH_DEBT.md`.

## Waiting on the founder
- [ ] Phase 1: approve migration 0035 on the current database
- [ ] Phase 1: approve pushing the branch, so GitHub runs the checks with real PostGIS
- [ ] Phase 1: Supabase → switch off the Data API (Sanwaro doesn't use it)
- [ ] Phase 1: put `SUPABASE_URL` and `SUPABASE_SECRET_KEY` in `.env.local`, then approve moving the files
- [ ] DLT registration, SMS provider, sender name and login-code template
- [ ] Razorpay KYC and test keys
- [ ] D-U-N-S number, Google Play organisation account, Apple developer account
- [ ] Domain, support email, phone, social links
- [ ] Legal review of policies; accountant's advice on GST

## Log
- **2026-12-26, Phase 0:** Next.js 15.5.18 to 15.5.31, with PostCSS and sharp patched (`overrides` in
  `package.json`). `npm audit` went from 5 advisories, 1 critical, to 0. Type check, lint, build and
  all 5 plan tests pass. Main pages and resized images load from the production build. Project
  memory created.
- **2026-12-26, Phase 1:** see the issues marked Fixed or Built. `npm test` builds a new database from
  the migrations and passes 13 test files, 5 of them the older subscription tests. Building with real
  PostGIS gave 47 tables, all with row security. Transaction pooler, 30 simulated copies: 960 of 960
  reads worked with one query at a time per connection; with the library's default, 773 hung.
  Sign-in, booking, cancelling and a sale were clicked through on a throwaway database.
  Not tested: real Supabase Storage, a real alert email, the GitHub checks, a Vercel deployment.
