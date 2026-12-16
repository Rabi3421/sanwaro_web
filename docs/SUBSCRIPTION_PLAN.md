# Subscriptions: 30-day trial, Basic ₹100, Pro ₹200

Source: the founder’s brief (15–16 Dec 2026) and *Sanwaro Subscription Strategy and Business
Pitch* (PDF, December 2026). Built in phases; each phase is approved before the next starts.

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
   history), plan status for the super admin. Nothing is locked yet. ← this phase
2. **Plan limits (entitlements)** — one server-side check used by every page and action: Basic
   allows only service staff and up to 5; Pro up to 20 of any kind; Basic reports, billing list,
   analytics and exports limited to the last 7 days (server-side, so links can’t get round it);
   Pro features shown with a lock and an upgrade button. Decide which of packages,
   memberships, offers, loyalty, WhatsApp marketing are Pro.
3. **Payments** — Razorpay (needs an account and keys): choose plan, monthly or yearly, UPI or
   card checkout, signed webhook verification (idempotent), invoices and payment history.
   Early purchase keeps unused trial days.
4. **Lifecycle** — grace period, expired-state rules (no new bookings or walk-ins; existing
   ones honoured; customers just see “not taking online bookings”), renewals, upgrade with
   proration, downgrade at term end (owner picks which staff stay active), reminder emails 7, 3
   and 1 days before expiry with the salon’s real numbers, payment confirmations.
5. **Super admin controls** — subscriptions overview (trials, Basic, Pro, MRR, conversion,
   failed renewals), extend a trial, give free months, cancel, record refunds, audit trail.
6. **Testing and launch** — end-to-end tests with a payment sandbox, security review,
   controlled release.
