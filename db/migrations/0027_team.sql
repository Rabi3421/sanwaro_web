-- 0027: salon team. Job titles for every kind of staff, the salon's own email (replies to
-- emails sent for the salon go there) and when a team member was last sent their login.

ALTER TABLE salons
  ADD COLUMN email text CHECK (email IS NULL OR (char_length(email) <= 200 AND email ~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$'));

ALTER TABLE salon_members
  -- what they do: Barber, Receptionist, Makeup artist… (access is still `role`)
  ADD COLUMN job_title text CHECK (job_title IS NULL OR char_length(job_title) BETWEEN 2 AND 40),
  ADD COLUMN invited_at timestamptz;

UPDATE salon_members SET job_title = CASE role WHEN 'RECEPTION' THEN 'Receptionist' ELSE 'Stylist' END
WHERE role <> 'OWNER' AND job_title IS NULL;
