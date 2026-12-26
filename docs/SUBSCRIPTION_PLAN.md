# Subscriptions: 30-day trial, Basic ₹100, Pro ₹200

Source: the founder’s brief (15–16 Dec 2026) and _Sanwaro Subscription Strategy and Business
Pitch_ (PDF, December 2026). Built in phases; each phase is approved before the next starts.

## The model

- **Trial:** every salon gets 30 days of full Pro, free, no payment details. It starts when the
  salon is approved and goes live. One trial per salon.
- **Basic, ₹100/month (₹1,000/year): run the salon.** Owner dashboard, bookings, walk-ins and
  queue, calendar, billing, menu and hours, public page. Team: service staff only (barbers,
  stylists, beauticians…), up to 5. Reports and history: last 7 days.
- **Pro, ₹200/month (₹2,000/year): grow the salon.** Everything in Basic, every kind of staff
  (front desk, managers) up to 20, and the salon’s whole history in reports and exports.
- **Per salon location.** Customers never pay; no booking commission.
- **After the trial or a paid term:** 3 days of grace, then expired: existing bookings and records
  stay, new bookings and walk-ins stop until the owner pays (Phase 4).
- Limits (5 / 20 staff, 7 days) live in one config (`src/lib/plans.ts`) and can change.

## Phases

1. **Foundation, trial and visibility** — plan config, `salon_subscriptions` +
   `subscription_events`, a trial for every salon (existing salons: 30 days from the migration;
   new salons: from approval), state worked out on the server (trial → grace → expired; paid →
   grace → expired), countdown pill in the owner top bar, trial card on the home page,
   **Plan & billing** page (status, countdown, Basic vs Pro, feature table, what happens next,
   history), plan status for the super admin. Nothing is locked yet. — done.
2. **Plan limits (entitlements)** — done. One server check (`src/server/entitlements.ts`) used by
   every page and action. Basic allows only service staff, up to 5; Pro allows up to 20 of any
   kind. On Basic, the dashboard, billing list, exports and analytics show only the last 7 days,
   enforced on the server so changing the link doesn’t get round it. Marketing is Pro: packages,
   memberships, offers, loyalty, review replies, WhatsApp inbox, campaigns, templates, and the
   win-back and plan-expiry messages. Pro pages show a lock and a “See plans” button; the menu
   marks them “Pro”. Choices that protect customers when a salon is on Basic:
   - packages and memberships already sold can still be used, and member discounts still apply;
   - loyalty points already earned can still be spent, but no new points are earned;
   - offers stop applying (in billing and on the public page);
   - customers can still leave ratings, and they still show on the public page;
   - booking confirmations, reminders and receipts on WhatsApp keep working.
     Deferred to phase 4: what happens to front-desk accounts, or teams over 5, when a salon moves
     down to Basic (the owner will choose who stays).
     Tests: `tests/subscription-trial.test.mts`, `tests/subscription-limits.test.mts`.
3. **Payments** — done (Razorpay, test keys first). On Plan & billing the owner picks Basic or
   Pro, monthly or yearly, and pays by UPI, card or net banking in Razorpay’s window. The price
   always comes from `PLANS` on the server. A payment counts only after Razorpay’s signature is
   checked and the payment is looked up with Razorpay (captured if only authorized). The
   browser and the webhook both hand it to one function (`applyPayment`, in
   `src/server/plan-payments.ts`), which locks the row, so a payment is never counted twice.
   Paying during the trial starts the paid term when the trial ends (free days kept);
   renewing adds to the end of the paid term; paying in grace carries on from where the last
   term ended; after that it starts on the day of payment. At most about a year ahead. Switching
   to the other plan while one is paid ahead waits for phase 4. If money arrives that doesn’t
   match the order, it is kept as “needs review”, the plan isn’t changed, and admins get an
   email. Receipts (SW-2027-000001…, numbered per year with no gaps) are listed under Payments
   and open as a printable page. Test payments are marked “Test”. A production build ignores
   test keys unless `RAZORPAY_ALLOW_TEST=1`.
   Tests: `tests/subscription-payments.test.mts` (Razorpay’s API faked, real signatures).
4. **Lifecycle** — done.
   - **Plan ended** (after the 3 grace days): no new online bookings (customers just see no
     online booking, with no reason given), walk-ins, “+ Book” or new sales. Bookings already
     made can still be billed (POS “settle”), and all data stays. A banner on every owner page
     says so, with a “Choose a plan” button. One check: `newWorkBlocked` in
     `src/server/entitlements.ts`; customer pages use `takingNew` in SQL.
   - **Upgrade** Basic → Pro: pay the price difference, day by day, for the Basic days already
     paid (e.g. 15 days on monthly = ₹50). The paid-until date stays the same. Takes effect at once.
   - **Move down** Pro → Basic: paying for Basic while Pro is paid ahead buys Basic from the end
     of Pro (`pending_plan` / `pending_from`). The switch happens by itself on that date.
   - **Team on Basic** (and when a plan has ended): front desk accounts and service staff over 5
     are paused, not removed (inactive, `plan_paused`): they can’t sign in or take bookings, and
     their history stays. The longest-serving stay by default; the owner chooses who stays on the
     Team page (“Who works on Basic”). On Pro everyone comes back. `syncTeam` runs whenever the
     plan changes.
   - **Emails to owners**: 7, 3 and 1 days before the trial or term ends (one email; a salon first
     seen at 2 days gets only the 3-day one), when it ends (grace) and when new bookings pause,
     with the salon’s last 30 days of numbers; each once per term (`subscription_notices`). A
     payment confirmation with the receipt link after every payment.
   - **Scheduler**: `/api/whatsapp/dispatch` (every 5 minutes, `CRON_SECRET`) now also runs
     `runPlanReminders`, which also catches up salons nobody has opened.
     Tests: `tests/subscription-lifecycle.test.mts`.
5. **Super admin controls** — done. Super admin only; every change needs a reason and goes
   into the salon’s plan history and the audit log (`src/server/admin-plans.ts`).
   - **Admin → Plans & payments** (`/admin/plans`): salons on trial (and ending within 7 days),
     paying Basic and Pro, in grace, ended; monthly plan value (yearly ÷ 12); trial → paid rate;
     money received (live keys only; test payments shown apart; refunds). Lists: payments that
     need a look, salons to follow up (with the owner’s phone), failed payments, recent payments.
   - **On a salon’s page**: Extend trial (1–90 days, only when nothing is paid ahead; restarts
     an ended trial), Give free time (Basic or Pro, 1–366 days, follows the same rules as paying;
     giving Pro turns Basic days already paid into Pro), End plan now (with or without the 3 days
     of grace), and its plan payments. Owners get an email for extra trial days and free time.
   - **Refunds** are made in the Razorpay dashboard, then recorded here (partial or whole). A
     payment held for review is either applied (plan given, receipt issued) or refunded whole.
     Tests: `tests/subscription-admin.test.mts`.
6. **Testing and launch** — code side done. Razorpay calls checked against Razorpay’s docs;
   fixed for events arriving out of order or twice, capture races (Razorpay captures by itself),
   and the 5-second webhook reply (emails go out after the reply). Production build passes. All
   plan tests: `npm test subscription`. The steps that need your accounts (test keys, hosting
   settings, scheduler, webhook, going live) are in `docs/LAUNCH_SUBSCRIPTIONS.md`.

## Razorpay setup

1. Razorpay Dashboard → switch to **Test mode** → Account & Settings → **API Keys** → Generate
   test key. Put both values in `web/.env.local` and restart the dev server:
   `RAZORPAY_KEY_ID=rzp_test_…` and `RAZORPAY_KEY_SECRET=…`.
2. Webhook (needed on the real site; localhost can’t receive it, and the browser confirmation
   covers local testing): Dashboard → **Webhooks** → Add. URL
   `https://<your site>/api/razorpay/webhook`; a secret you make up, also stored as
   `RAZORPAY_WEBHOOK_SECRET`; events `payment.captured`, `payment.failed`, `payment.authorized`,
   `order.paid`.
3. Try it: Plan & billing → Choose a plan → pay with UPI ID `success@razorpay` (or
   `failure@razorpay` to see a failed payment), or a test card from Razorpay’s docs.
4. Going live: finish Razorpay’s KYC, generate **live** keys (`rzp_live_…`), add the live
   webhook, and put the live keys in the hosting environment.

Note: `.env.local` points at the production database, so test payments made locally change that
salon’s real plan dates (marked as test payments in the Payments list).
