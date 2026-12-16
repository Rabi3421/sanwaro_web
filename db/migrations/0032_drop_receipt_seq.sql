-- 0032: plan receipts are numbered per year from subscription_payments itself (gapless, and
-- rolled back with the payment if anything fails), so the sequence from 0031 isn't needed.
DROP SEQUENCE IF EXISTS subscription_receipt_seq;
