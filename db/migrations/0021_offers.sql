-- 0021: Offers and promo codes.
--
-- An offer is % off (optionally capped) or flat ₹ off, on the whole bill, services only,
-- products only, or chosen services. It runs between two dates, can need a minimum bill, can be
-- limited in total uses and per client, and can be for new clients only. A bill uses at most one
-- offer; the discount is split over the eligible lines (so GST and commission stay right) and
-- also kept on the bill. Uses are counted from bills that aren't void, so voiding gives a use back.

CREATE TABLE offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  description text CHECK (char_length(description) <= 300),
  -- what the client types or says at the counter; null = staff pick it from the list
  code text CHECK (code ~ '^[A-Z0-9]{3,20}$'),
  kind text NOT NULL CHECK (kind IN ('PERCENT', 'FLAT')),
  value int NOT NULL CHECK (value >= 1),
  max_discount int CHECK (max_discount >= 1),
  min_bill int NOT NULL DEFAULT 0 CHECK (min_bill >= 0),
  applies_to text NOT NULL DEFAULT 'ALL' CHECK (applies_to IN ('ALL', 'SERVICES', 'PRODUCTS', 'SOME_SERVICES')),
  starts_on date NOT NULL,
  ends_on date,
  usage_limit int CHECK (usage_limit >= 1),
  per_client_limit int CHECK (per_client_limit >= 1),
  new_clients_only boolean NOT NULL DEFAULT false,
  show_online boolean NOT NULL DEFAULT false,
  active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT offers_percent_range CHECK (kind <> 'PERCENT' OR value <= 100),
  CONSTRAINT offers_cap_for_percent CHECK (kind = 'PERCENT' OR max_discount IS NULL),
  CONSTRAINT offers_dates CHECK (ends_on IS NULL OR ends_on >= starts_on)
);
CREATE INDEX offers_salon_idx ON offers (salon_id, active);
CREATE UNIQUE INDEX offers_salon_code_unique ON offers (salon_id, code) WHERE code IS NOT NULL;

CREATE TABLE offer_services (
  offer_id uuid NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  service_id uuid NOT NULL REFERENCES services(id) ON DELETE CASCADE,
  PRIMARY KEY (offer_id, service_id)
);

ALTER TABLE bills
  ADD COLUMN offer_id uuid REFERENCES offers(id) ON DELETE SET NULL,
  -- copies, so the bill still reads right if the offer is edited or deleted
  ADD COLUMN offer_name text,
  ADD COLUMN offer_code text,
  ADD COLUMN offer_discount int NOT NULL DEFAULT 0 CHECK (offer_discount >= 0);
CREATE INDEX bills_offer_idx ON bills (offer_id) WHERE offer_id IS NOT NULL;

-- The part of a line's discount that came from the bill's offer (already inside discount).
ALTER TABLE bill_items
  ADD COLUMN offer_discount int NOT NULL DEFAULT 0 CHECK (offer_discount >= 0),
  ADD CONSTRAINT bill_items_offer_within_discount CHECK (offer_discount <= discount);
