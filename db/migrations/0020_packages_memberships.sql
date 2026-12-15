-- 0020: Packages and memberships.
--
-- A plan is what the salon sells: a PACKAGE is a bundle of service sessions paid upfront
-- ("6 haircuts for ₹1,500"); a MEMBERSHIP is paid for a period and gives % off services and
-- products, and can include free sessions too. Selling a plan on a bill gives the client a
-- holding: a copy of the plan at the price and terms they bought it, so editing the plan later
-- never changes what a client already paid for. Using a session on a later bill is a redemption.

CREATE TABLE packages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('PACKAGE', 'MEMBERSHIP')),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  description text CHECK (char_length(description) <= 300),
  price int NOT NULL CHECK (price BETWEEN 0 AND 500000),
  -- null = never expires
  validity_days int CHECK (validity_days BETWEEN 1 AND 1825),
  service_discount_pct int NOT NULL DEFAULT 0 CHECK (service_discount_pct BETWEEN 0 AND 100),
  product_discount_pct int NOT NULL DEFAULT 0 CHECK (product_discount_pct BETWEEN 0 AND 100),
  priority_booking boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  -- Discounts are a membership benefit; a package is sessions only.
  CONSTRAINT packages_discounts_for_members CHECK (
    kind = 'MEMBERSHIP' OR (service_discount_pct = 0 AND product_discount_pct = 0 AND NOT priority_booking))
);
CREATE INDEX packages_salon_idx ON packages (salon_id, kind);
CREATE UNIQUE INDEX packages_salon_name_unique ON packages (salon_id, kind, lower(name)) WHERE active;

CREATE TABLE package_items (
  package_id uuid NOT NULL REFERENCES packages(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  sessions int NOT NULL CHECK (sessions BETWEEN 1 AND 100),
  PRIMARY KEY (package_id, service_id)
);

CREATE TABLE holdings (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_id uuid NOT NULL REFERENCES customers(id) ON DELETE CASCADE,
  package_id uuid REFERENCES packages(id) ON DELETE SET NULL,
  kind text NOT NULL CHECK (kind IN ('PACKAGE', 'MEMBERSHIP')),
  name text NOT NULL,
  price int NOT NULL CHECK (price >= 0),
  bill_id uuid REFERENCES bills(id) ON DELETE SET NULL,
  starts_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  service_discount_pct int NOT NULL DEFAULT 0 CHECK (service_discount_pct BETWEEN 0 AND 100),
  product_discount_pct int NOT NULL DEFAULT 0 CHECK (product_discount_pct BETWEEN 0 AND 100),
  priority_booking boolean NOT NULL DEFAULT false,
  cancelled_at timestamptz,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX holdings_customer_idx ON holdings (customer_id) WHERE cancelled_at IS NULL;
CREATE INDEX holdings_salon_idx ON holdings (salon_id, kind, created_at DESC);
CREATE INDEX holdings_bill_idx ON holdings (bill_id);

CREATE TABLE holding_items (
  holding_id uuid NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  -- the service's name when bought, so a renamed service still reads right
  name text NOT NULL,
  sessions int NOT NULL CHECK (sessions >= 1),
  used int NOT NULL DEFAULT 0,
  PRIMARY KEY (holding_id, service_id),
  CONSTRAINT holding_items_used_range CHECK (used BETWEEN 0 AND sessions)
);

CREATE TABLE redemptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  holding_id uuid NOT NULL REFERENCES holdings(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  bill_id uuid NOT NULL REFERENCES bills(id) ON DELETE CASCADE,
  qty int NOT NULL CHECK (qty >= 1),
  voided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX redemptions_holding_idx ON redemptions (holding_id);
CREATE INDEX redemptions_bill_idx ON redemptions (bill_id);

-- Bill lines: a third kind, PACKAGE, for selling a package or membership.
ALTER TABLE bill_items DROP CONSTRAINT bill_items_kind_check;
ALTER TABLE bill_items DROP CONSTRAINT bill_items_check1;
ALTER TABLE bill_items
  ADD COLUMN package_id uuid REFERENCES packages(id) ON DELETE SET NULL,
  -- the holding whose session or member discount this line used
  ADD COLUMN holding_id uuid REFERENCES holdings(id) ON DELETE SET NULL,
  ADD CONSTRAINT bill_items_kind_check CHECK (kind IN ('SERVICE', 'ITEM', 'PACKAGE')),
  ADD CONSTRAINT bill_items_service_has_id CHECK (kind <> 'SERVICE' OR service_id IS NOT NULL),
  ADD CONSTRAINT bill_items_package_line CHECK (package_id IS NULL OR kind = 'PACKAGE');
