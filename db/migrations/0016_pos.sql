-- 0016: POS. A bill now has its own lines (any stylist per line, or none for items sold over
-- the counter) and any number of payments (split cash + UPI, or part now and the rest later).
-- Bills no longer need a visit. GST is a per-salon setting and is OFF by default.

-- ---- Salon tax settings -----------------------------------------------------------------
ALTER TABLE salons
  ADD COLUMN gst_enabled boolean NOT NULL DEFAULT false,
  ADD COLUMN gstin text CHECK (gstin IS NULL OR gstin ~ '^[0-9]{2}[A-Z0-9]{13}$'),
  ADD COLUMN gst_rate numeric(4, 2) NOT NULL DEFAULT 18 CHECK (gst_rate IN (0, 5, 12, 18, 28)),
  ADD CONSTRAINT salons_gst_needs_gstin CHECK (NOT gst_enabled OR gstin IS NOT NULL);

-- ---- Bill header ------------------------------------------------------------------------
CREATE TYPE bill_status AS ENUM ('PAID', 'PARTIAL', 'DUE');

ALTER TABLE bills
  ALTER COLUMN payment_mode DROP NOT NULL,   -- the main mode; NULL while nothing is paid
  ADD COLUMN tip int NOT NULL DEFAULT 0 CHECK (tip >= 0),
  ADD COLUMN tax int NOT NULL DEFAULT 0 CHECK (tax >= 0),   -- GST inside total (prices include GST)
  ADD COLUMN gst_rate numeric(4, 2),                         -- rate used, NULL when GST was off
  ADD COLUMN gstin text,                                     -- salon GSTIN at the time of the bill
  ADD COLUMN paid int NOT NULL DEFAULT 0 CHECK (paid >= 0),
  ADD COLUMN status bill_status NOT NULL DEFAULT 'PAID',
  ADD COLUMN kind text NOT NULL DEFAULT 'VISIT' CHECK (kind IN ('VISIT', 'SALE'));

-- Every bill so far was paid in full, in one go.
UPDATE bills SET paid = total;
ALTER TABLE bills ADD CONSTRAINT bills_paid_not_over CHECK (paid <= total + tip);
CREATE INDEX bills_salon_status_idx ON bills (salon_id, status) WHERE voided_at IS NULL;

-- ---- Lines ------------------------------------------------------------------------------
CREATE TABLE bill_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES bills(id),
  salon_id uuid NOT NULL REFERENCES salons(id),
  position smallint NOT NULL DEFAULT 0,
  kind text NOT NULL CHECK (kind IN ('SERVICE', 'ITEM')),   -- ITEM = typed-in product / other
  service_id uuid REFERENCES services(id),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 80),
  qty int NOT NULL DEFAULT 1 CHECK (qty BETWEEN 1 AND 99),
  unit_price int NOT NULL CHECK (unit_price >= 0),
  discount int NOT NULL DEFAULT 0 CHECK (discount >= 0),
  total int NOT NULL,                                       -- qty * unit_price - discount
  tax int NOT NULL DEFAULT 0 CHECK (tax >= 0),              -- GST included in total
  staff_id uuid REFERENCES users(id),
  commission int NOT NULL DEFAULT 0 CHECK (commission >= 0),
  CHECK (discount <= qty * unit_price AND total = qty * unit_price - discount),
  CHECK (kind = 'ITEM' OR service_id IS NOT NULL)
);
CREATE INDEX bill_items_bill_idx ON bill_items (bill_id);
CREATE INDEX bill_items_salon_staff_idx ON bill_items (salon_id, staff_id);
ALTER TABLE bill_items ENABLE ROW LEVEL SECURITY;

-- ---- Payments ---------------------------------------------------------------------------
CREATE TABLE bill_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bill_id uuid NOT NULL REFERENCES bills(id),
  salon_id uuid NOT NULL REFERENCES salons(id),
  mode payment_mode NOT NULL,
  amount int NOT NULL CHECK (amount > 0),
  reference text CHECK (char_length(reference) <= 60),
  paid_at timestamptz NOT NULL DEFAULT now(),
  business_date date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date,
  created_by uuid REFERENCES users(id)
);
CREATE INDEX bill_payments_bill_idx ON bill_payments (bill_id);
CREATE INDEX bill_payments_salon_day_idx ON bill_payments (salon_id, business_date);
ALTER TABLE bill_payments ENABLE ROW LEVEL SECURITY;

-- ---- Backfill old bills into the new shape -----------------------------------------------
INSERT INTO bill_payments (bill_id, salon_id, mode, amount, paid_at, business_date, created_by)
SELECT id, salon_id, payment_mode, total, paid_at, business_date, created_by
FROM bills WHERE total > 0 AND payment_mode IS NOT NULL;

-- Old bills had one discount for the whole bill: spread it over the lines by price, with any
-- rounding left over on the first line. The stylist is the visit's stylist.
INSERT INTO bill_items (bill_id, salon_id, position, kind, service_id, name, qty, unit_price, discount, total, staff_id, commission)
SELECT x.bill_id, x.salon_id, x.pos - 1, 'SERVICE', x.service_id, x.name, 1, x.price, x.disc, x.price - x.disc, x.staff_id, 0
FROM (
  SELECT b.id AS bill_id, b.salon_id, s.id AS service_id, s.name, ap.price, a.staff_id,
         row_number() OVER w AS pos,
         CASE WHEN b.subtotal = 0 THEN 0 ELSE (ap.price * b.discount / b.subtotal) END
           + CASE WHEN row_number() OVER w = 1
                  THEN b.discount - sum(CASE WHEN b.subtotal = 0 THEN 0 ELSE (ap.price * b.discount / b.subtotal) END)
                                    OVER (PARTITION BY b.id)
                  ELSE 0 END AS disc
  FROM bills b
  JOIN appointments a ON a.id = b.appointment_id
  JOIN appointment_services ap ON ap.appointment_id = a.id
  JOIN services s ON s.id = ap.service_id
  WINDOW w AS (PARTITION BY b.id ORDER BY ap.price DESC, s.name)
) x;

-- Commission so far was one row per bill; put it on the bill's first line.
UPDATE bill_items i SET commission = e.amount
FROM staff_earnings e
WHERE e.bill_id = i.bill_id AND i.position = 0 AND e.voided_at IS NULL;
