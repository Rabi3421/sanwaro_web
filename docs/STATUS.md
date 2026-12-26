# Status

Last updated: 2026-12-26. Update this at the end of every phase.

**Now:** Phase 0 is built on branch `phase-0-foundation` and waits for the founder's review.
**Next:** Phase 1, safe foundations. Needs the founder's go-ahead.

| Phase | State |
|---|---|
| 0 Project memory and security patch | Built, in review |
| 1 Safe foundations | Not started |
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
through by hand. Only subscriptions have automated tests.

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
| CI and error alerts | Missing | All |

## Known issues
| # | Issue | Where | Phase |
|---|---|---|---|
| 1 | Fixed: critical Next.js security holes | `package.json` | 0 |
| 2 | Phone login fails in production because no SMS sender is connected | `src/server/notify.ts` | 2 |
| 3 | Invented numbers on the business page; price shown as ₹0/month | `for-business/components/BusinessHero.tsx`, `WhySanwaroSection.tsx`, `PricingSection.tsx`; `_home/BusinessSection.tsx` | 2 |
| 4 | Linked pages don't exist: `/about`, `/contact`, `/support`, `/privacy`, `/terms`, `/cancellation-policy` | `src/config/navigation.ts` | 2 |
| 5 | Database connections don't suit Vercel | `src/server/db.ts` | 1 |
| 6 | One database for everything, with 15 public sample salons | Supabase | 1, 9 |
| 7 | Queue ignores appointments: a walk-in can take a barber who is booked minutes later | `src/lib/queue.ts`, `callNext` in `src/server/queue.ts` | 3 |
| 8 | Salon cancels a booking with "notify" on after its plan ended: the booking is cancelled, then the action fails | `cancelBooking` in `src/server/appointments.ts` | 1 |
| 9 | Login codes: no limit per internet address, and simultaneous guesses can pass the 5-try limit | `src/server/auth/otp.ts` | 1 |
| 10 | Tables from migrations 0020-0026 don't turn on row security in the files (the current database has it). `spatial_ref_sys` is writable through Supabase's public API | `db/migrations` | 1 |
| 11 | Photos and ID documents are stored in the database | `uploads` table | 1 |
| 12 | GSTIN given at sign-up isn't copied to the salon | `approveApplication` in `src/server/review.ts` | 4 |
| 13 | Contact details, social and store links are placeholders | `src/config/site.ts` | 2 |

Issues 8 and 9 come from reading the code and haven't been reproduced yet. Smaller items are in
`TECH_DEBT.md`.

## Waiting on the founder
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
