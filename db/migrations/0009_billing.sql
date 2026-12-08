-- 0009: billing. One bill per finished visit; bills are never deleted, only voided
-- (by the owner), so cash can't quietly disappear. Commission is recorded per bill.

ALTER TABLE bills
  ADD COLUMN bill_no int,
  ADD COLUMN subtotal int NOT NULL DEFAULT 0,
  ADD COLUMN receipt_code text,
  ADD COLUMN created_by uuid REFERENCES users(id),
  ADD COLUMN paid_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN business_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date,
  ADD COLUMN voided_at timestamptz,
  ADD COLUMN voided_by uuid REFERENCES users(id),
  ADD COLUMN void_reason text;

CREATE UNIQUE INDEX bills_salon_bill_no_unique ON bills (salon_id, bill_no) WHERE bill_no IS NOT NULL;
CREATE UNIQUE INDEX bills_receipt_code_unique ON bills (receipt_code) WHERE receipt_code IS NOT NULL;
-- At most one live bill per visit.
CREATE UNIQUE INDEX bills_one_per_appointment ON bills (appointment_id) WHERE voided_at IS NULL;
CREATE INDEX bills_salon_day_idx ON bills (salon_id, business_date);

ALTER TABLE bills ADD CONSTRAINT bills_amounts_check
  CHECK (subtotal >= 0 AND discount >= 0 AND discount <= subtotal AND total = subtotal - discount);

ALTER TABLE staff_earnings
  ADD COLUMN commission_pct numeric(5, 2) NOT NULL DEFAULT 0,
  ADD COLUMN business_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date,
  ADD COLUMN voided_at timestamptz;

CREATE INDEX staff_earnings_staff_day_idx ON staff_earnings (salon_id, staff_id, business_date);

ALTER TABLE staff_earnings ADD CONSTRAINT staff_earnings_bill_fk
  FOREIGN KEY (bill_id) REFERENCES bills(id);
