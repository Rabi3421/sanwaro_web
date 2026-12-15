-- 0023: Client reviews and the salon's replies.
--
-- A client reviews a visit from their receipt link (/r/<code>): one review per bill, 1–5 stars
-- and an optional comment, within 60 days, and they can change it. The owner can reply once
-- (and edit the reply); the review and reply show on the salon's public page. Owners can't
-- hide or delete reviews, so ratings stay honest.

CREATE TABLE reviews (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  bill_id uuid NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  -- the stylist on the bill, for ratings per stylist
  staff_id uuid REFERENCES users(id) ON DELETE SET NULL,
  rating int NOT NULL CHECK (rating BETWEEN 1 AND 5),
  body text CHECK (char_length(body) <= 1000),
  reply text CHECK (char_length(reply) BETWEEN 1 AND 1000),
  replied_at timestamptz,
  replied_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT reviews_one_per_bill UNIQUE (bill_id),
  CONSTRAINT reviews_reply_dated CHECK ((reply IS NULL) = (replied_at IS NULL))
);
CREATE INDEX reviews_salon_idx ON reviews (salon_id, created_at DESC);
