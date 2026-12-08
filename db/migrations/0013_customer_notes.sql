-- 0013: private notes about a customer (preferred style, allergies, etc.), shared with the salon's team.
ALTER TABLE customers
  ADD COLUMN notes text CHECK (char_length(notes) <= 1000),
  ADD COLUMN notes_updated_at timestamptz,
  ADD COLUMN notes_updated_by uuid REFERENCES users(id);
CREATE INDEX customers_salon_last_visit_idx ON customers (salon_id, last_visit_at DESC NULLS LAST);
