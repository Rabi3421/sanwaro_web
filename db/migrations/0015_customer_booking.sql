-- 0015: customers book a time slot online.
-- A booking is an appointments row with source APP, status BOOKED, a stylist and starts_at/ends_at.

ALTER TABLE appointments
  ADD COLUMN cancelled_at timestamptz,
  ADD COLUMN cancelled_by uuid REFERENCES users(id),
  ADD COLUMN customer_note text CHECK (char_length(customer_note) <= 200);

-- Two bookings can never hold the same stylist at overlapping times, even if two
-- customers press "Confirm" at the same moment. Walk-ins are managed by the queue.
CREATE EXTENSION IF NOT EXISTS btree_gist;
ALTER TABLE appointments ADD CONSTRAINT appointments_no_double_booking
  EXCLUDE USING gist (staff_id WITH =, tstzrange(starts_at, ends_at, '[)') WITH &&)
  WHERE (source <> 'WALK_IN' AND status IN ('BOOKED', 'CONFIRMED') AND staff_id IS NOT NULL);

CREATE INDEX appointments_customer_idx ON appointments (customer_id, starts_at DESC);
