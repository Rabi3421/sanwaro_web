-- A stylist serves one customer at a time, even if two devices tap "start" together.
-- (Separate from 0007: a new enum value can't be used in the transaction that adds it.)
CREATE UNIQUE INDEX appointments_one_in_service ON appointments (staff_id) WHERE status = 'IN_SERVICE';
