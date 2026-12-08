-- Shop photos become public salon photos; ID documents stay private
-- (visible only to the uploader and Sanwaro staff).
ALTER TABLE uploads ADD COLUMN is_private boolean NOT NULL DEFAULT false;
