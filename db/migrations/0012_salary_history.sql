-- 0012: salary history, so changing someone's salary never rewrites past months.
-- The salary for a month is the latest row whose effective_month is on or before it.
CREATE TABLE staff_salary_history (
  salon_id uuid NOT NULL REFERENCES salons(id),
  staff_id uuid NOT NULL REFERENCES users(id),
  effective_month date NOT NULL CHECK (extract(day FROM effective_month) = 1),
  monthly_salary int NOT NULL CHECK (monthly_salary >= 0),
  created_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (salon_id, staff_id, effective_month)
);
ALTER TABLE staff_salary_history ENABLE ROW LEVEL SECURITY;

INSERT INTO staff_salary_history (salon_id, staff_id, effective_month, monthly_salary)
SELECT salon_id, user_id, date_trunc('month', created_at AT TIME ZONE 'Asia/Kolkata')::date, monthly_salary
FROM salon_members WHERE role <> 'OWNER';
