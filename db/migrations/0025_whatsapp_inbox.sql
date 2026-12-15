-- 0025: WhatsApp inbox. Clients' replies come in through Meta's webhook and are kept in
-- wa_messages (direction IN) next to what the salon sent them; owners answer from the inbox.
--
-- Sanwaro has one number for every salon, so an incoming message goes to the salon whose
-- message the client replied to, else the salon that last wrote to them, else the salon where
-- they were last a client. Free text can only be sent within 24 hours of the client's last
-- message (Meta's rule); after that only an approved template.

ALTER TABLE wa_messages
  ADD COLUMN direction text NOT NULL DEFAULT 'OUT' CHECK (direction IN ('OUT', 'IN')),
  -- image, audio, video, document, sticker, location… for messages that aren't plain text
  ADD COLUMN media_type text,
  ADD COLUMN media_id text,
  -- who in the salon wrote a reply
  ADD COLUMN sent_by uuid REFERENCES users(id);

ALTER TABLE wa_messages DROP CONSTRAINT wa_messages_status_check;
ALTER TABLE wa_messages ADD CONSTRAINT wa_messages_status_check
  CHECK (status IN ('QUEUED', 'SENT', 'DELIVERED', 'READ', 'FAILED', 'RECEIVED'));
ALTER TABLE wa_messages ADD CONSTRAINT wa_messages_in_received
  CHECK ((direction = 'IN') = (status = 'RECEIVED'));

CREATE INDEX wa_messages_chat_idx ON wa_messages (salon_id, phone, created_at DESC);

-- One conversation per salon and phone number.
CREATE TABLE wa_threads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id) ON DELETE CASCADE,
  phone text NOT NULL,
  customer_id uuid REFERENCES customers(id) ON DELETE SET NULL,
  -- the name on the client's WhatsApp profile
  wa_name text,
  last_message_at timestamptz NOT NULL DEFAULT now(),
  last_preview text NOT NULL DEFAULT '',
  last_inbound_at timestamptz,
  unread int NOT NULL DEFAULT 0 CHECK (unread >= 0),
  done_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (salon_id, phone)
);
CREATE INDEX wa_threads_list_idx ON wa_threads (salon_id, last_message_at DESC);
