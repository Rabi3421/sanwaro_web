-- 0003: accounts, login, salon onboarding applications, uploads, audit log.
--
-- Roles model
--   users.platform_role : USER (everyone) | EXECUTIVE (verifies salons) | SUPER_ADMIN (everything)
--   salon_members.role  : OWNER | RECEPTION | STAFF, scoped to one salon
-- A person can be a customer and a salon member at the same time.

-- ---------- users ----------
CREATE TYPE platform_role AS ENUM ('USER', 'EXECUTIVE', 'SUPER_ADMIN');
CREATE TYPE account_status AS ENUM ('ACTIVE', 'SUSPENDED');

-- The old single `role` column is replaced by platform_role + salon_members.role.
ALTER TABLE users DROP COLUMN role;
DROP TYPE user_role;

ALTER TABLE users
  ADD COLUMN email text,
  ADD COLUMN password_hash text,
  ADD COLUMN platform_role platform_role NOT NULL DEFAULT 'USER',
  ADD COLUMN status account_status NOT NULL DEFAULT 'ACTIVE',
  ADD COLUMN phone_verified_at timestamptz,
  ADD COLUMN email_verified_at timestamptz,
  ADD COLUMN last_login_at timestamptz;

CREATE UNIQUE INDEX users_email_unique ON users (lower(email)) WHERE email IS NOT NULL;

-- ---------- salon members ----------
ALTER TYPE member_role ADD VALUE IF NOT EXISTS 'RECEPTION';

ALTER TABLE salon_members
  ADD COLUMN staff_code text,          -- backup login ID, e.g. RAJU-S01
  ADD COLUMN pin_hash text,            -- backup 6-digit PIN (hashed)
  ADD COLUMN removed_at timestamptz;   -- access ends, history stays

CREATE UNIQUE INDEX salon_members_staff_code_unique
  ON salon_members (upper(staff_code)) WHERE staff_code IS NOT NULL;

-- ---------- salons ----------
CREATE TYPE salon_category AS ENUM ('BARBER', 'UNISEX_SALON', 'BEAUTY_PARLOUR', 'SPA');

ALTER TABLE salons
  ADD COLUMN category salon_category NOT NULL DEFAULT 'BARBER',
  ADD COLUMN upi_id text,
  ADD COLUMN photos jsonb NOT NULL DEFAULT '[]'::jsonb;

-- ---------- sessions ----------
CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen_at timestamptz NOT NULL DEFAULT now(),
  user_agent text,
  ip text
);
CREATE INDEX sessions_user_idx ON sessions (user_id);

-- ---------- one-time codes (SMS OTP) ----------
CREATE TYPE otp_purpose AS ENUM ('LOGIN', 'CHANGE_PHONE');

CREATE TABLE otp_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  phone text NOT NULL,
  purpose otp_purpose NOT NULL,
  code_hash text NOT NULL,
  attempts int NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL,
  consumed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  ip text
);
CREATE INDEX otp_codes_phone_idx ON otp_codes (phone, created_at DESC);

-- ---------- one-time links (activation, password reset) ----------
CREATE TYPE token_purpose AS ENUM ('ACTIVATE', 'RESET_PASSWORD');

CREATE TABLE auth_tokens (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  purpose token_purpose NOT NULL,
  token_hash text NOT NULL UNIQUE,
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX auth_tokens_user_idx ON auth_tokens (user_id);

-- ---------- uploads (images stored in Postgres for now; swap to object storage later) ----------
CREATE TABLE uploads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  mime text NOT NULL,
  size int NOT NULL,
  bytes bytea NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ---------- salon onboarding applications ----------
CREATE TYPE application_status AS ENUM
  ('DRAFT', 'SUBMITTED', 'IN_REVIEW', 'CHANGES_NEEDED', 'APPROVED', 'REJECTED');

CREATE TABLE salon_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ref_code text NOT NULL UNIQUE,
  status application_status NOT NULL DEFAULT 'DRAFT',
  applicant_user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,

  -- 1. owner
  owner_name text,
  owner_email text,
  -- 2. salon
  salon_name text,
  category salon_category,
  gender_type gender_type,
  address text,
  city text,
  pincode text,
  lat float8,
  lng float8,
  opens_at time,
  closes_at time,
  weekly_off smallint[] NOT NULL DEFAULT '{}',
  -- 3. photos: [{ "id": uuid, "kind": "front" | "inside" | "logo" | "other" }]
  photos jsonb NOT NULL DEFAULT '[]'::jsonb,
  -- 4. services + team: [{ "name", "category", "price", "durationMin" }]
  services jsonb NOT NULL DEFAULT '[]'::jsonb,
  chairs int,
  staff_count int,
  -- 5. payments + documents
  upi_id text,
  gstin text,
  documents jsonb NOT NULL DEFAULT '[]'::jsonb,

  submitted_at timestamptz,
  reviewer_id uuid REFERENCES users(id),
  review_note text,
  reviewed_at timestamptz,
  salon_id uuid REFERENCES salons(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX salon_applications_status_idx ON salon_applications (status, submitted_at);
-- One open application per person at a time.
CREATE UNIQUE INDEX salon_applications_one_open
  ON salon_applications (applicant_user_id)
  WHERE status NOT IN ('APPROVED', 'REJECTED');

-- ---------- audit log ----------
CREATE TABLE audit_log (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id uuid REFERENCES users(id),
  action text NOT NULL,
  target_type text,
  target_id text,
  salon_id uuid REFERENCES salons(id),
  meta jsonb NOT NULL DEFAULT '{}'::jsonb,
  ip text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_log_created_idx ON audit_log (created_at DESC);
CREATE INDEX audit_log_target_idx ON audit_log (target_type, target_id);

-- The app connects as the table owner; RLS blocks the public Supabase API from these tables.
ALTER TABLE sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE otp_codes ENABLE ROW LEVEL SECURITY;
ALTER TABLE auth_tokens ENABLE ROW LEVEL SECURITY;
ALTER TABLE uploads ENABLE ROW LEVEL SECURITY;
ALTER TABLE salon_applications ENABLE ROW LEVEL SECURITY;
ALTER TABLE audit_log ENABLE ROW LEVEL SECURITY;
