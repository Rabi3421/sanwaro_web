-- 0035: safe foundations.

-- 1) Row level security for tables created in 0020-0026, whose files didn't turn it on. Some
--    databases already have it; enabling it again changes nothing.
ALTER TABLE packages ENABLE ROW LEVEL SECURITY;
ALTER TABLE package_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE holdings ENABLE ROW LEVEL SECURITY;
ALTER TABLE holding_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE redemptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE offers ENABLE ROW LEVEL SECURITY;
ALTER TABLE offer_services ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE loyalty_moves ENABLE ROW LEVEL SECURITY;
ALTER TABLE reviews ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_campaigns ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_messages ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_automations ENABLE ROW LEVEL SECURITY;
ALTER TABLE wa_threads ENABLE ROW LEVEL SECURITY;
ALTER TABLE email_log ENABLE ROW LEVEL SECURITY;
ALTER TABLE schema_migrations ENABLE ROW LEVEL SECURITY;

-- 2) Shared limits (login codes, passwords, two-step, resets). One row per thing being limited;
--    `key` is a hash, so no phone number or internet address is stored here.
CREATE TABLE rate_limits (
  key text PRIMARY KEY,
  hits int NOT NULL,
  resets_at timestamptz NOT NULL
);
CREATE INDEX rate_limits_resets_idx ON rate_limits (resets_at);
ALTER TABLE rate_limits ENABLE ROW LEVEL SECURITY;

-- 3) Files can live in Supabase Storage; `bytes` is kept for files not moved yet.
ALTER TABLE uploads ADD COLUMN storage_path text;
ALTER TABLE uploads ALTER COLUMN bytes DROP NOT NULL;
ALTER TABLE uploads ADD CONSTRAINT uploads_has_content
  CHECK (bytes IS NOT NULL OR storage_path IS NOT NULL);
