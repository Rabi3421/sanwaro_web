-- 0034: super admin controls for plans. Refunds are recorded here after they are made in
-- Razorpay; a payment held for review can be refunded without applying it (REFUNDED).
-- FREE_TIME and REFUNDED join the plan history kinds.

ALTER TABLE subscription_payments ADD COLUMN refunded_amount int NOT NULL DEFAULT 0
  CHECK (refunded_amount >= 0);
ALTER TABLE subscription_payments ADD CHECK (refunded_amount <= amount);
ALTER TABLE subscription_payments ADD COLUMN refunded_at timestamptz;
ALTER TABLE subscription_payments ADD COLUMN refund_note text
  CHECK (refund_note IS NULL OR char_length(refund_note) <= 300);
ALTER TABLE subscription_payments ADD COLUMN refunded_by uuid REFERENCES users(id);

ALTER TABLE subscription_payments DROP CONSTRAINT subscription_payments_status_check;
ALTER TABLE subscription_payments ADD CONSTRAINT subscription_payments_status_check
  CHECK (status IN ('CREATED', 'PAID', 'FAILED', 'NEEDS_REVIEW', 'REFUNDED'));

ALTER TABLE subscription_events DROP CONSTRAINT subscription_events_kind_check;
ALTER TABLE subscription_events ADD CONSTRAINT subscription_events_kind_check
  CHECK (kind IN ('TRIAL_STARTED', 'TRIAL_EXTENDED', 'PLAN_STARTED', 'RENEWED', 'UPGRADED',
    'DOWNGRADE_SCHEDULED', 'DOWNGRADED', 'CANCELLED', 'EXPIRED', 'OVERRIDE', 'FREE_TIME',
    'REFUNDED'));
