-- 0014: super admin tools: suspend salons and accounts, "view as" a salon, two-step sign-in for admins.

-- Why and by whom a salon or account was suspended (status already exists on both).
ALTER TABLE salons
  ADD COLUMN suspended_at timestamptz,
  ADD COLUMN suspended_reason text CHECK (char_length(suspended_reason) <= 500),
  ADD COLUMN suspended_by uuid REFERENCES users(id);

ALTER TABLE users
  ADD COLUMN suspended_at timestamptz,
  ADD COLUMN suspended_reason text CHECK (char_length(suspended_reason) <= 500),
  ADD COLUMN suspended_by uuid REFERENCES users(id),
  -- Two-step sign-in (authenticator app). Secrets are AES-GCM encrypted with a key from AUTH_SECRET.
  ADD COLUMN totp_secret text,
  ADD COLUMN totp_pending_secret text,
  ADD COLUMN totp_enabled_at timestamptz,
  ADD COLUMN totp_last_step bigint;            -- last accepted 30s step, so a code works only once

-- One-time recovery codes for a lost phone. Only hashes are stored.
CREATE TABLE recovery_codes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  code_hash text NOT NULL,
  used_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX recovery_codes_user_idx ON recovery_codes (user_id);
ALTER TABLE recovery_codes ENABLE ROW LEVEL SECURITY;

ALTER TABLE sessions
  -- When this session passed the two-step check. A new sign-in starts without it.
  ADD COLUMN mfa_at timestamptz,
  -- A super admin looking at one salon's dashboard (view only), until view_as_until.
  ADD COLUMN view_as_salon_id uuid REFERENCES salons(id) ON DELETE SET NULL,
  ADD COLUMN view_as_until timestamptz;

CREATE INDEX users_status_idx ON users (status) WHERE status <> 'ACTIVE';
