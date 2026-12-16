-- 0030: salon subscriptions. Every salon gets a 30-day free trial of Pro; after that it pays for
-- Basic or Pro (Phase 3). The state (trial, active, grace, expired) is worked out from these
-- dates on the server, never from the device clock. subscription_events is the history and
-- is only ever added to.

CREATE TABLE salon_subscriptions (
  salon_id uuid PRIMARY KEY REFERENCES salons(id) ON DELETE CASCADE,
  trial_started_at timestamptz NOT NULL,
  trial_ends_at timestamptz NOT NULL,
  -- the paid plan, once the owner has paid; null during the trial
  plan text CHECK (plan IN ('BASIC', 'PRO')),
  billing_cycle text CHECK (billing_cycle IN ('MONTHLY', 'YEARLY')),
  paid_until timestamptz,
  -- a downgrade waiting for the end of the paid term
  pending_plan text CHECK (pending_plan IN ('BASIC', 'PRO')),
  -- which version of the plan rules the salon is on
  plan_version int NOT NULL DEFAULT 1,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (trial_ends_at > trial_started_at),
  CHECK ((plan IS NULL) = (paid_until IS NULL))
);

CREATE TABLE subscription_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('TRIAL_STARTED', 'TRIAL_EXTENDED', 'PLAN_STARTED',
    'RENEWED', 'UPGRADED', 'DOWNGRADE_SCHEDULED', 'DOWNGRADED', 'CANCELLED', 'EXPIRED', 'OVERRIDE')),
  plan text CHECK (plan IN ('BASIC', 'PRO')),
  -- whole rupees, when money moved
  amount int CHECK (amount IS NULL OR amount >= 0),
  note text CHECK (note IS NULL OR char_length(note) <= 300),
  actor_id uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX subscription_events_salon_idx ON subscription_events (salon_id, created_at DESC);

-- Salons already on Sanwaro start their 30 days now.
INSERT INTO salon_subscriptions (salon_id, trial_started_at, trial_ends_at)
SELECT id, now(), now() + interval '30 days' FROM salons
ON CONFLICT (salon_id) DO NOTHING;
INSERT INTO subscription_events (salon_id, kind, plan, note)
SELECT id, 'TRIAL_STARTED', 'PRO', 'Existing salon: trial started when subscriptions launched' FROM salons;

ALTER TABLE salon_subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE subscription_events ENABLE ROW LEVEL SECURITY;
