-- 0029: each team member's working hours and time off.
--
-- Working hours: with custom_hours off (the default) a member works whenever the salon is open.
-- With it on, they work only on the days listed in staff_hours, at those times (a day with no
-- row is their day off). Time off: a member asks (PENDING) and the owner approves or rejects;
-- an owner can also add it directly (APPROVED). Approved time off and hours outside a member's
-- own hours can't be booked online or at the desk, and walk-ins don't go to them.

ALTER TABLE salon_members ADD COLUMN custom_hours boolean NOT NULL DEFAULT false;

CREATE TABLE staff_hours (
  salon_id uuid NOT NULL,
  user_id uuid NOT NULL,
  weekday smallint NOT NULL CHECK (weekday BETWEEN 0 AND 6),
  starts_at time NOT NULL,
  ends_at time NOT NULL,
  PRIMARY KEY (salon_id, user_id, weekday),
  FOREIGN KEY (salon_id, user_id) REFERENCES salon_members (salon_id, user_id) ON DELETE CASCADE,
  CHECK (ends_at > starts_at)
);

CREATE TABLE staff_time_off (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL,
  user_id uuid NOT NULL,
  starts_at timestamptz NOT NULL,
  ends_at timestamptz NOT NULL,
  all_day boolean NOT NULL DEFAULT true,
  kind text NOT NULL DEFAULT 'LEAVE' CHECK (kind IN ('LEAVE', 'SICK', 'PERSONAL', 'OTHER')),
  note text CHECK (note IS NULL OR char_length(note) <= 300),
  status text NOT NULL DEFAULT 'PENDING' CHECK (status IN ('PENDING', 'APPROVED', 'REJECTED', 'CANCELLED')),
  requested_by uuid REFERENCES users(id),
  decided_by uuid REFERENCES users(id),
  decided_at timestamptz,
  decision_note text CHECK (decision_note IS NULL OR char_length(decision_note) <= 300),
  created_at timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (salon_id, user_id) REFERENCES salon_members (salon_id, user_id) ON DELETE CASCADE,
  CHECK (ends_at > starts_at),
  CHECK (ends_at - starts_at <= interval '90 days')
);
CREATE INDEX staff_time_off_salon_idx ON staff_time_off (salon_id, status, starts_at);
CREATE INDEX staff_time_off_user_idx ON staff_time_off (salon_id, user_id, starts_at DESC);

ALTER TABLE staff_hours ENABLE ROW LEVEL SECURITY;
ALTER TABLE staff_time_off ENABLE ROW LEVEL SECURITY;
