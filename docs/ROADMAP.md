# Roadmap

Approved by the founder on 2026-12-26. Each phase has its own branch, and the next one starts only
when the founder says so. Progress is in `STATUS.md`; reasons are in `DECISIONS.md`.

Order: `0 → 1 → 2 → 3 → 4 → 5 → 6 → 7 → 8 → 9`. Phase 2 can overlap 3 and 4. Phase 6 needs 3, 4 and 5.

## Founder's track, start now (outside approvals set the pace)
- DLT registration, SMS provider account, sender name and login-code template
- Razorpay KYC and test keys
- Google Play **organisation** account (reported to avoid the 12-testers-for-14-days rule; needs a D-U-N-S number) and Apple developer account
- Domain, support email, phone and social links
- Legal review of the policies; an accountant's advice on GST for subscriptions

## Phase 0: Project memory and urgent security patch
- **Do:** update Next.js to 15.5.31 and patch its related packages. Create the project memory: `CLAUDE.md` and the core files in `docs/`.
- **Done when:** no critical advisories remain, or any left are explained; build, lint and type check pass; all 5 tests pass; main pages load.

## Phase 1: Safe foundations
- **Data:** the current database becomes development. A new, empty production project in Mumbai on Supabase's paid plan is created near launch, with your approval.
- **Code:** migrations that rebuild a complete, protected database from zero; a connection setup load-tested for Vercel; photos and documents in Supabase Storage, with ID documents private; Next.js 16.
- **Security:** fix known issues 8, 9 and 10 in `STATUS.md`; add shared rate limits and security headers.
- **Quality:** GitHub checks on every push; error alerts; tests for booking, billing, permissions and salon-to-salon isolation; `npm start` runs the production server; `.env.example`.
- **Done when:** a fresh database builds from the files with every table protected; 20 simultaneous wrong codes count as 20 tries; one salon can't read or change another's data in any test.

## Phase 2: Public website
- **Do:** the six missing pages plus refund and account-deletion pages; honest claims and real prices; owner landing pages for barbers, unisex salons and parlours; sitemap, city pages and structured data for approved salons only; ad source tracking; connect the SMS provider.
- **Done when:** there are no broken links or unsupported claims; a real phone receives a login code; key pages score 90+ for mobile accessibility and SEO.

## Phase 3: One booking and queue engine
- **Do:** make the queue respect appointments in wait times, "call next" and stylist choice; warn before a clash and record any override; add remote joining with daily limits, the "called" step, no-show grace time, customer rescheduling, buffers, recurring breaks and instant updates.
- **Main files:** `src/lib/queue.ts`, `src/lib/slots.ts`, `src/server/queue.ts`, `src/server/booking.ts`, `src/server/appointments.ts`.
- **Done when:** the 11:10/11:30 case goes to another barber or gives a later time; 50 simultaneous requests for one slot give exactly one booking; a failed reschedule keeps the old slot; public screens show no names or numbers.

## Phase 4: Roles, accounts, notifications and HQ
- **Do:** one permission table for Owner, Manager, Front desk, Service professional and Accountant (`src/server/auth/roles.ts`); "Go live" trial start; duplicate-location check; saved salons; reviews from My bookings; account deletion and data export; in-app notification list with preferences and message caps; HQ review moderation, support tickets, customer and booking lookup, app version controls.
- **Done when:** every role is tested against every action; deleting an account removes personal details but keeps legally needed bills; a move down to Basic pauses the right staff.

## Phase 5: API for the app (`/api/v1`)
- **Do:** thin routes over the existing server functions (`listNearby`, `getSlots`, `createBooking`, `getQueueBoard`, `addWalkIn` and others), so rules are never written twice. Add secure app login tokens using the `sessions` table, a salon chosen explicitly on every request, protection from repeated taps, paging, standard errors, and a generated API description the app builds its types from.
- **Done when:** every route is tested for no login, wrong role, wrong salon and expired plan; the website works unchanged.

## Phase 6: Unified mobile app (`sanwaro_app`)
- **6a Base:** Expo project, navigation, login, workspace switcher, design system, text ready for translation, links and QR codes that open the right salon.
- **6b Customer:** Home, Explore, salon, booking, remote queue, Bookings, Saved, Profile, account deletion.
- **6c Staff:** Today, schedule, my queue, time off, pay; front desk, manager and accountant views.
- **6d Owner:** dashboard, bookings, queue, walk-in, quick bill, staff. Detailed setup stays on the website.
- **6e Push:** notifications with no private details on the lock screen.
- **Done when:** all journeys pass on a low-cost Android phone and an iPhone; switching workspace clears private data; weak or no internet shows clear messages and never a false "booked".

## Phase 7: Live payments and operations
- **Do:** Razorpay test payments, then one small real payment and refund; webhook; Vercel scheduler; WhatsApp go-live if you want it; tax wording on receipts; daily check of payments against Razorpay; backup and restore practice; daily summary email to you.
- **Done when:** every row in `docs/LAUNCH_SUBSCRIPTIONS.md` passes; a backup is restored into a test project.

## Phase 8: Release readiness
- **Do:** full security review; load test; accessibility; Hindi and Odia for main screens; privacy notice and consent records (India's main data-protection duties are reported to start **13 May 2027**); store listings and a reviewer login that doesn't need an Indian SMS; store submission.
- **Done when:** no high-severity issue is open; both apps are approved; a rollback has been practised.

## Phase 9: Launch, pilot, then ads
- **Do:** create production, publish the site and apps, onboard 10-20 Bhubaneswar salons by hand.
- **Start ads only when:** most pilot salons use Sanwaro daily, salons have paid and at least some have renewed, and no serious booking or payment bug is open. Then test about ₹10,000 of ads against the plan's ₹400 cost per paying salon.
- **Then:** 100 paying salons → hire when income covers the salary → RentPay.

## Rules for every phase
- Merge only after its checks pass and the founder agrees.
- Verify with `TESTING.md`, click through as each affected user, and review the changes for security.
- Update `STATUS.md` and report what passed, what failed and what wasn't tested.
- Migrations only add. Removals come later, approved separately.
