-- How a session was started. Someone who signed in by phone OTP has proven they own
-- the number, so they may set a new password without knowing the old one.
ALTER TABLE sessions ADD COLUMN method text NOT NULL DEFAULT 'otp';
