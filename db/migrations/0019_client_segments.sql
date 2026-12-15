-- 0019: Client segments. Segments are worked out on the fly from visits and bills; the only new
-- stored facts are "blocked" (the owner stops a client from booking online) and where a client
-- came from when the owner imported a list.

ALTER TABLE customers
  ADD COLUMN blocked_at timestamptz,
  ADD COLUMN blocked_reason text CHECK (char_length(blocked_reason) <= 200),
  ADD COLUMN blocked_by uuid REFERENCES users(id),
  ADD COLUMN imported_at timestamptz;

-- Lifetime spend per client reads bills by customer.
CREATE INDEX IF NOT EXISTS bills_salon_customer_idx ON bills (salon_id, customer_id) WHERE voided_at IS NULL;
CREATE INDEX IF NOT EXISTS appointments_salon_customer_idx ON appointments (salon_id, customer_id);
