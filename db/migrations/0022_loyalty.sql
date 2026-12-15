-- 0022: Loyalty points.
--
-- 1 point = ₹1 off. The salon sets how many points every ₹100 billed earns, the fewest points
-- that can be redeemed, the most of a bill points can pay, an optional welcome bonus, and
-- whether points lapse after some months without a visit. Every change is a row in
-- loyalty_moves; a client's balance is their sum. Voiding a bill adds a REVERSE row.

CREATE TABLE loyalty_settings (
  salon_id uuid PRIMARY KEY REFERENCES salons(id) ON DELETE CASCADE,
  enabled boolean NOT NULL DEFAULT false,
  earn_per_100 int NOT NULL DEFAULT 5 CHECK (earn_per_100 BETWEEN 1 AND 50),
  min_redeem int NOT NULL DEFAULT 100 CHECK (min_redeem BETWEEN 1 AND 100000),
  max_redeem_pct int NOT NULL DEFAULT 50 CHECK (max_redeem_pct BETWEEN 1 AND 100),
  -- points lapse after this many months without earning or redeeming; null = never
  expiry_months int CHECK (expiry_months BETWEEN 1 AND 60),
  welcome_points int NOT NULL DEFAULT 0 CHECK (welcome_points BETWEEN 0 AND 10000),
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE loyalty_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('EARN', 'REDEEM', 'BONUS', 'ADJUST', 'EXPIRE', 'REVERSE')),
  points int NOT NULL CHECK (points <> 0),
  bill_id uuid REFERENCES bills(id) ON DELETE SET NULL,
  note text CHECK (char_length(note) <= 200),
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX loyalty_moves_customer_idx ON loyalty_moves (customer_id, created_at);
CREATE INDEX loyalty_moves_salon_idx ON loyalty_moves (salon_id, created_at DESC);
CREATE INDEX loyalty_moves_bill_idx ON loyalty_moves (bill_id) WHERE bill_id IS NOT NULL;

ALTER TABLE bills
  ADD COLUMN points_used int NOT NULL DEFAULT 0 CHECK (points_used >= 0),
  ADD COLUMN points_earned int NOT NULL DEFAULT 0 CHECK (points_earned >= 0);

-- The part of a line's discount paid with points (already inside discount).
ALTER TABLE bill_items DROP CONSTRAINT bill_items_offer_within_discount;
ALTER TABLE bill_items
  ADD COLUMN points_discount int NOT NULL DEFAULT 0 CHECK (points_discount >= 0),
  ADD CONSTRAINT bill_items_extras_within_discount CHECK (offer_discount + points_discount <= discount);
