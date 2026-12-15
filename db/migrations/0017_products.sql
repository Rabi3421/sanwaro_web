-- 0017: Products and stock. A salon keeps a product list (retail items it sells and
-- professional items it uses on clients). Stock only changes through stock_moves, so every
-- unit can be traced: received, sold on a bill, used in the salon, damaged, counted, returned.

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  brand text CHECK (char_length(brand) <= 40),
  sku text CHECK (char_length(sku) <= 40),
  category text CHECK (char_length(category) <= 40),
  -- RETAIL = sold to clients, PROFESSIONAL = used in services, BOTH = either.
  use text NOT NULL DEFAULT 'RETAIL' CHECK (use IN ('RETAIL', 'PROFESSIONAL', 'BOTH')),
  unit text NOT NULL DEFAULT 'pcs' CHECK (unit IN ('pcs', 'bottle', 'tube', 'jar', 'pack', 'box', 'ml', 'g', 'kg', 'l')),
  price int NOT NULL DEFAULT 0 CHECK (price BETWEEN 0 AND 200000),   -- selling price, GST inclusive
  mrp int CHECK (mrp IS NULL OR mrp BETWEEN 0 AND 200000),
  cost int CHECK (cost IS NULL OR cost BETWEEN 0 AND 200000),        -- what the salon pays
  stock int NOT NULL DEFAULT 0 CHECK (stock >= 0),
  reorder_level int NOT NULL DEFAULT 0 CHECK (reorder_level BETWEEN 0 AND 100000),
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (mrp IS NULL OR mrp >= price)
);
CREATE INDEX products_salon_idx ON products (salon_id, active);
CREATE UNIQUE INDEX products_salon_sku_unique ON products (salon_id, lower(sku)) WHERE sku IS NOT NULL;
CREATE UNIQUE INDEX products_salon_name_unique ON products (salon_id, lower(name)) WHERE active;
ALTER TABLE products ENABLE ROW LEVEL SECURITY;

CREATE TABLE stock_moves (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id),
  product_id uuid NOT NULL REFERENCES products(id),
  reason text NOT NULL CHECK (reason IN ('OPENING', 'RECEIVED', 'SOLD', 'USED', 'DAMAGED', 'COUNT', 'RETURNED')),
  change int NOT NULL CHECK (change <> 0),
  stock_after int NOT NULL CHECK (stock_after >= 0),
  bill_id uuid REFERENCES bills(id),
  note text CHECK (char_length(note) <= 120),
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX stock_moves_product_idx ON stock_moves (product_id, created_at DESC);
CREATE INDEX stock_moves_bill_idx ON stock_moves (bill_id) WHERE bill_id IS NOT NULL;
ALTER TABLE stock_moves ENABLE ROW LEVEL SECURITY;

-- A bill line can now be a product from the list (ITEM with product_id) or a typed-in item.
ALTER TABLE bill_items ADD COLUMN product_id uuid REFERENCES products(id);
CREATE INDEX bill_items_product_idx ON bill_items (product_id) WHERE product_id IS NOT NULL;
ALTER TABLE bill_items ADD CONSTRAINT bill_items_product_is_item CHECK (product_id IS NULL OR kind = 'ITEM');
