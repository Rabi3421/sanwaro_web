-- 0024: WhatsApp (Meta Cloud API): templates, campaigns, automatic messages and a message log.
--
-- Sanwaro sends from one WhatsApp Business number for every salon (keys in the environment).
-- Business-started messages must use a template Meta has approved. Built-in templates
-- (salon_id null) cover the automatic messages; salons write their own for campaigns, which
-- Sanwaro submits to Meta. Every message sent is a row in wa_messages, updated by Meta's
-- status webhook. Clients who reply STOP (or whom the owner marks) get no marketing.

CREATE TABLE wa_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  -- null = a built-in Sanwaro template
  salon_id uuid REFERENCES salons(id) ON DELETE CASCADE,
  -- the name Meta knows it by: lowercase, digits and underscores
  name text NOT NULL CHECK (name ~ '^[a-z0-9_]+$' AND char_length(name) <= 512),
  label text NOT NULL CHECK (char_length(label) BETWEEN 2 AND 60),
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'hi')),
  category text NOT NULL CHECK (category IN ('MARKETING', 'UTILITY')),
  -- what the owner wrote, with {first_name}-style fields
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 1024),
  footer text CHECK (char_length(footer) <= 60),
  -- the fields in the order Meta numbers them {{1}}, {{2}}, …
  fields text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'DRAFT' CHECK (status IN ('DRAFT', 'PENDING', 'APPROVED', 'REJECTED', 'PAUSED')),
  meta_id text,
  rejected_reason text,
  submitted_at timestamptz,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX wa_templates_name_unique ON wa_templates (name, language);
CREATE INDEX wa_templates_salon_idx ON wa_templates (salon_id);

CREATE TABLE wa_campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 60),
  template_id uuid NOT NULL REFERENCES wa_templates(id),
  -- a client segment key from src/lib/clients.ts
  segment text NOT NULL,
  status text NOT NULL DEFAULT 'SCHEDULED' CHECK (status IN ('SCHEDULED', 'SENDING', 'SENT', 'CANCELLED')),
  send_at timestamptz NOT NULL DEFAULT now(),
  queued_at timestamptz,
  recipients int NOT NULL DEFAULT 0,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX wa_campaigns_salon_idx ON wa_campaigns (salon_id, created_at DESC);
CREATE INDEX wa_campaigns_due_idx ON wa_campaigns (send_at) WHERE status = 'SCHEDULED';

CREATE TABLE wa_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  phone text NOT NULL,
  template_id uuid REFERENCES wa_templates(id) ON DELETE SET NULL,
  campaign_id uuid REFERENCES wa_campaigns(id) ON DELETE SET NULL,
  -- CAMPAIGN or the automation that sent it
  kind text NOT NULL,
  -- the field values sent, in order
  params text[] NOT NULL DEFAULT '{}',
  -- the message as the client sees it
  body text NOT NULL,
  status text NOT NULL DEFAULT 'QUEUED' CHECK (status IN ('QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED')),
  wamid text,
  error text,
  -- one message per thing: e.g. REMINDER:<appointment id>
  dedupe_key text,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  delivered_at timestamptz,
  read_at timestamptz,
  failed_at timestamptz
);
CREATE INDEX wa_messages_salon_idx ON wa_messages (salon_id, created_at DESC);
CREATE INDEX wa_messages_queue_idx ON wa_messages (created_at) WHERE status = 'QUEUED';
CREATE INDEX wa_messages_campaign_idx ON wa_messages (campaign_id) WHERE campaign_id IS NOT NULL;
CREATE UNIQUE INDEX wa_messages_wamid_unique ON wa_messages (wamid) WHERE wamid IS NOT NULL;
CREATE UNIQUE INDEX wa_messages_dedupe_unique ON wa_messages (salon_id, dedupe_key) WHERE dedupe_key IS NOT NULL;

-- Which automatic messages a salon sends.
CREATE TABLE wa_automations (
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  key text NOT NULL CHECK (key IN ('BOOKING_CONFIRMED', 'BOOKING_REMINDER', 'RECEIPT', 'PLAN_EXPIRY', 'WIN_BACK')),
  enabled boolean NOT NULL DEFAULT false,
  updated_by uuid REFERENCES users(id),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (salon_id, key)
);

ALTER TABLE customers
  ADD COLUMN wa_opted_out_at timestamptz,
  ADD COLUMN wa_opt_out_source text CHECK (wa_opt_out_source IN ('REPLY', 'OWNER'));

-- Built-in templates for the automatic messages (Sanwaro submits these once to Meta).
INSERT INTO wa_templates (salon_id, name, label, category, body, fields, status) VALUES
  (NULL, 'sanwaro_booking_confirmed', 'Booking confirmed', 'UTILITY',
   'Hi {first_name}, your booking at {salon_name} is confirmed for {when}. {details}. See or change it here: {link}',
   ARRAY['first_name', 'salon_name', 'when', 'details', 'link'], 'APPROVED'),
  (NULL, 'sanwaro_booking_reminder', 'Booking reminder', 'UTILITY',
   'Hi {first_name}, a reminder of your visit to {salon_name} {when}. {details}. See or change it here: {link}',
   ARRAY['first_name', 'salon_name', 'when', 'details', 'link'], 'APPROVED'),
  (NULL, 'sanwaro_receipt', 'Receipt', 'UTILITY',
   'Thank you for visiting {salon_name}, {first_name}! Bill #{bill_no}: {amount}. Your receipt, and a quick rating if you have a moment: {link}',
   ARRAY['salon_name', 'first_name', 'bill_no', 'amount', 'link'], 'APPROVED'),
  (NULL, 'sanwaro_plan_expiry', 'Package or membership ending', 'UTILITY',
   'Hi {first_name}, your {plan} at {salon_name} ends on {date}. {details}. Book your next visit: {link}',
   ARRAY['first_name', 'plan', 'salon_name', 'date', 'details', 'link'], 'APPROVED'),
  (NULL, 'sanwaro_win_back', 'We miss you', 'MARKETING',
   'Hi {first_name}, we miss you at {salon_name}! It has been a while since your last visit. Book a time that suits you: {link}',
   ARRAY['first_name', 'salon_name', 'link'], 'APPROVED');
