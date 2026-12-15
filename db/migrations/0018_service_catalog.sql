-- 0018: Service catalog. Each salon gets its own categories (with one level of sub-categories
-- and a photo), and services get a photo, an MRP (shown struck through) and their own
-- commission (a % or a flat ₹ per service) that replaces the stylist's usual %.
--
-- services.category stays: it is the Sanwaro type used by the app and public pages
-- (haircuts, facial-skin ...). A salon category carries that type and its services copy it.

CREATE TABLE service_categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id),
  parent_id uuid REFERENCES service_categories(id),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 40),
  type text NOT NULL,                       -- Sanwaro type slug, same as the parent's
  photo_id uuid REFERENCES uploads(id),
  position int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  CHECK (parent_id IS NULL OR parent_id <> id)
);
CREATE UNIQUE INDEX service_categories_name_unique
  ON service_categories (salon_id, coalesce(parent_id, '00000000-0000-0000-0000-000000000000'::uuid), lower(name));
CREATE INDEX service_categories_salon_idx ON service_categories (salon_id, position);
ALTER TABLE service_categories ENABLE ROW LEVEL SECURITY;

ALTER TABLE services
  ADD COLUMN category_id uuid REFERENCES service_categories(id),
  ADD COLUMN photo_id uuid REFERENCES uploads(id),
  ADD COLUMN mrp int CHECK (mrp IS NULL OR mrp BETWEEN 0 AND 100000),
  ADD COLUMN commission_pct numeric(5, 2) CHECK (commission_pct IS NULL OR commission_pct BETWEEN 0 AND 100),
  ADD COLUMN commission_flat int CHECK (commission_flat IS NULL OR commission_flat BETWEEN 0 AND 100000),
  ADD COLUMN position int NOT NULL DEFAULT 0,
  ADD CONSTRAINT services_mrp_over_price CHECK (mrp IS NULL OR mrp >= price),
  ADD CONSTRAINT services_one_commission CHECK (commission_pct IS NULL OR commission_flat IS NULL);
CREATE INDEX services_category_id_idx ON services (category_id);

-- Early salons were seeded with older type names; move them to today's list.
UPDATE services SET category = CASE category
    WHEN 'haircut' THEN 'haircuts'
    WHEN 'facial' THEN 'facial-skin'
    WHEN 'spa' THEN 'spa-wellness'
    WHEN 'beard' THEN 'beard-grooming'
    WHEN 'threading' THEN 'beauty-treatments'
    ELSE category END
  WHERE category IN ('haircut', 'facial', 'spa', 'beard', 'threading');

-- One category per type a salon already uses, named like the Sanwaro list.
WITH names (type, name, pos) AS (
  VALUES ('haircuts', 'Haircuts', 1), ('hair-styling', 'Hair Styling', 2),
         ('beard-grooming', 'Beard & Grooming', 3), ('hair-colour', 'Hair Colour', 4),
         ('facial-skin', 'Facial & Skin', 5), ('nails', 'Nails', 6),
         ('spa-wellness', 'Spa & Wellness', 7), ('makeup', 'Makeup', 8),
         ('bridal', 'Bridal', 9), ('beauty-treatments', 'Beauty Treatments', 10)
)
INSERT INTO service_categories (salon_id, name, type, position)
SELECT DISTINCT s.salon_id,
       coalesce(n.name, initcap(replace(s.category, '-', ' '))),
       s.category,
       coalesce(n.pos, 99)
FROM services s LEFT JOIN names n ON n.type = s.category;

UPDATE services s SET category_id = c.id
FROM service_categories c
WHERE c.salon_id = s.salon_id AND c.parent_id IS NULL AND c.type = s.category;
