-- 0026: every email Sanwaro sends (or tried to), so admins can see what an owner was sent,
-- spot a failed delivery and resend. In production, one-time links are hidden in the copy kept.

CREATE TABLE email_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  to_email text NOT NULL,
  subject text NOT NULL,
  -- what it was: APPLICATION_RECEIVED, APPLICATION_ALERT, APPROVED, PASSWORD_RESET, TEST…
  kind text NOT NULL,
  -- SENT = accepted by the provider; FAILED = not sent; LOGGED = no provider (development)
  status text NOT NULL CHECK (status IN ('SENT', 'FAILED', 'LOGGED')),
  provider text,
  provider_id text,
  error text,
  text_body text NOT NULL,
  html_body text,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  application_id uuid REFERENCES salon_applications(id) ON DELETE SET NULL,
  created_by uuid REFERENCES users(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_log_created_idx ON email_log (created_at DESC);
CREATE INDEX email_log_application_idx ON email_log (application_id) WHERE application_id IS NOT NULL;
CREATE INDEX email_log_user_idx ON email_log (user_id) WHERE user_id IS NOT NULL;
