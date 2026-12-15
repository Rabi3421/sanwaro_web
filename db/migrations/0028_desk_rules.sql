-- 0028: front desk works from the staff dashboard (bookings and billing). By default only the
-- owner can change a price or give a discount; offers, promo codes, plans and points still
-- apply for everyone. The owner can let the team change prices and give discounts.
ALTER TABLE salons ADD COLUMN team_can_discount boolean NOT NULL DEFAULT false;
