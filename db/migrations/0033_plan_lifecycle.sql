-- 0033: plan lifecycle. Moving down to Basic waits for the end of the paid Pro term
-- (pending_plan from pending_from); upgrades are paid for the days left; a team bigger than
-- Basic allows is paused, not removed (the owner picks who stays); reminder emails are sent
-- once per term (subscription_notices).

ALTER TABLE salon_subscriptions ADD COLUMN pending_from timestamptz;
ALTER TABLE salon_subscriptions
  ADD CONSTRAINT salon_subscriptions_pending_chk CHECK ((pending_plan IS NULL) = (pending_from IS NULL));
-- The plan access the team was last matched to (PRO, BASIC or NONE when expired).
ALTER TABLE salon_subscriptions ADD COLUMN team_access text;

-- A paused member is inactive (active = false) but not removed; they come back on Pro.
ALTER TABLE salon_members ADD COLUMN plan_paused boolean NOT NULL DEFAULT false;
-- The owner's pick of who stays when the team is bigger than Basic allows.
ALTER TABLE salon_members ADD COLUMN plan_keep boolean NOT NULL DEFAULT false;

-- TERM: buys a month or a year. UPGRADE: Basic → Pro for the days already paid.
ALTER TABLE subscription_payments ADD COLUMN kind text NOT NULL DEFAULT 'TERM'
  CHECK (kind IN ('TERM', 'UPGRADE'));

CREATE TABLE subscription_notices (
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  -- ENDS_7, ENDS_3, ENDS_1, GRACE, EXPIRED
  kind text NOT NULL,
  -- the end of the trial or term the notice is about
  period_end timestamptz NOT NULL,
  sent_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (salon_id, kind, period_end)
);
ALTER TABLE subscription_notices ENABLE ROW LEVEL SECURITY;
