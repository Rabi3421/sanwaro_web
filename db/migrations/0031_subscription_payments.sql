-- 0031: paying for a plan online (Razorpay). One row per checkout: created when the owner opens
-- the payment window, marked PAID once Razorpay's signature and the payment itself are checked
-- (from the browser or the webhook, whichever comes first; never twice). Amounts are whole
-- rupees, like subscription_events.


CREATE TABLE subscription_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  plan text NOT NULL CHECK (plan IN ('BASIC', 'PRO')),
  billing_cycle text NOT NULL CHECK (billing_cycle IN ('MONTHLY', 'YEARLY')),
  amount int NOT NULL CHECK (amount > 0),
  currency text NOT NULL DEFAULT 'INR',
  -- NEEDS_REVIEW: money arrived but the plan couldn't be applied (e.g. two different plans paid
  -- at once); Sanwaro sorts it out by hand.
  status text NOT NULL DEFAULT 'CREATED'
    CHECK (status IN ('CREATED', 'PAID', 'FAILED', 'NEEDS_REVIEW')),
  provider text NOT NULL DEFAULT 'RAZORPAY',
  -- test or live keys
  live boolean NOT NULL,
  order_id text NOT NULL UNIQUE,
  payment_id text UNIQUE,
  method text,
  receipt_no text UNIQUE,
  period_start timestamptz,
  period_end timestamptz,
  failure_reason text CHECK (failure_reason IS NULL OR char_length(failure_reason) <= 300),
  plan_version int NOT NULL,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  paid_at timestamptz,
  CHECK ((status IN ('PAID')) = (receipt_no IS NOT NULL)),
  CHECK (period_end IS NULL OR period_end > period_start)
);
CREATE INDEX subscription_payments_salon_idx ON subscription_payments (salon_id, created_at DESC);

ALTER TABLE subscription_payments ENABLE ROW LEVEL SECURITY;
