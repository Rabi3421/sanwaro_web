-- 0007: walk-in queue. Every walk-in is an appointments row (roadmap rule), with a daily
-- token number, the price and duration stored on the row, and a public tracking code.

ALTER TYPE appointment_status ADD VALUE IF NOT EXISTS 'WAITING';
ALTER TYPE appointment_status ADD VALUE IF NOT EXISTS 'IN_SERVICE';

CREATE TYPE booking_source AS ENUM ('WALK_IN', 'APP', 'PHONE');

ALTER TABLE appointments
  ADD COLUMN source booking_source NOT NULL DEFAULT 'APP',
  ADD COLUMN service_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date,
  ADD COLUMN token int,
  ADD COLUMN duration_min int NOT NULL DEFAULT 30,
  ADD COLUMN price_inr int NOT NULL DEFAULT 0,
  ADD COLUMN checked_in_at timestamptz,
  ADD COLUMN started_at timestamptz,
  ADD COLUMN finished_at timestamptz,
  ADD COLUMN track_code text,
  ADD COLUMN created_by uuid REFERENCES users(id);

-- staff_id on a WAITING row is the customer's preferred stylist (NULL = whoever is free first);
-- once IN_SERVICE it is the stylist actually serving.

CREATE UNIQUE INDEX appointments_token_unique ON appointments (salon_id, service_date, token) WHERE token IS NOT NULL;
CREATE UNIQUE INDEX appointments_track_code_unique ON appointments (track_code) WHERE track_code IS NOT NULL;
CREATE INDEX appointments_salon_day_idx ON appointments (salon_id, service_date, status);

-- One customer record per phone per salon.
CREATE UNIQUE INDEX customers_salon_phone_unique ON customers (salon_id, phone) WHERE phone IS NOT NULL;

-- Who takes customers in the queue. Stylists do; an owner who also cuts hair can switch it on.
ALTER TABLE salon_members ADD COLUMN serves_customers boolean NOT NULL DEFAULT false;
UPDATE salon_members SET serves_customers = true WHERE role = 'STAFF';
