-- Strict Anti-Fraud Indexes:
-- Permanently block reuse of UTRs, SHA-256 screenshot hashes, and perceptual hashes
-- from disabled (fraudulent) bookings as well as active/paid bookings.
-- Only user-abandoned 'cancelled' bookings are excluded.

DROP INDEX IF EXISTS bookings_transaction_id_idx;
CREATE UNIQUE INDEX bookings_transaction_id_unique_idx
  ON bookings (upper(transaction_id))
  WHERE transaction_id IS NOT NULL AND payment_status <> 'cancelled';

DROP INDEX IF EXISTS bookings_receipt_hash_idx;
CREATE INDEX bookings_receipt_hash_idx
  ON bookings (receipt_hash)
  WHERE receipt_hash IS NOT NULL AND payment_status <> 'cancelled';

DROP INDEX IF EXISTS bookings_receipt_phash_idx;
CREATE INDEX bookings_receipt_phash_idx
  ON bookings (receipt_phash)
  WHERE receipt_phash IS NOT NULL AND payment_status <> 'cancelled';

INSERT INTO app_schema_migrations(name) VALUES ('026_strict_fraud_guards') ON CONFLICT(name) DO NOTHING;
