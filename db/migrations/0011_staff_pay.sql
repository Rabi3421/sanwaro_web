-- 0011: how each staff member is paid, and the owner's record of payments to them.

CREATE TYPE pay_type AS ENUM ('COMMISSION', 'SALARY', 'SALARY_PLUS_COMMISSION');

ALTER TABLE salon_members
  ADD COLUMN pay_type pay_type NOT NULL DEFAULT 'COMMISSION',
  ADD COLUMN monthly_salary int NOT NULL DEFAULT 0 CHECK (monthly_salary >= 0);

-- Existing members with no commission are treated as salaried.
UPDATE salon_members SET pay_type = 'SALARY' WHERE role <> 'OWNER' AND commission_pct = 0;

-- Money the owner hands over: salary/commission payments and advances. Never deleted, only voided.
CREATE TYPE payout_kind AS ENUM ('PAYMENT', 'ADVANCE');

CREATE TABLE staff_payouts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  salon_id uuid NOT NULL REFERENCES salons(id),
  staff_id uuid NOT NULL REFERENCES users(id),
  month date NOT NULL CHECK (extract(day FROM month) = 1),  -- the pay month it counts against
  kind payout_kind NOT NULL DEFAULT 'PAYMENT',
  amount int NOT NULL CHECK (amount > 0),
  mode text NOT NULL CHECK (mode IN ('CASH', 'UPI', 'BANK')),
  note text,
  paid_on date NOT NULL DEFAULT (now() AT TIME ZONE 'Asia/Kolkata')::date,
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  voided_at timestamptz,
  voided_by uuid REFERENCES users(id)
);
CREATE INDEX staff_payouts_salon_month_idx ON staff_payouts (salon_id, month);
ALTER TABLE staff_payouts ENABLE ROW LEVEL SECURITY;
