ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS receipt_hash text;

CREATE INDEX IF NOT EXISTS bookings_transaction_id_idx
  ON bookings (upper(transaction_id))
  WHERE transaction_id IS NOT NULL AND payment_status <> 'cancelled';

CREATE INDEX IF NOT EXISTS bookings_receipt_hash_idx
  ON bookings (receipt_hash)
  WHERE receipt_hash IS NOT NULL AND payment_status <> 'cancelled';

INSERT INTO app_schema_migrations(name) VALUES ('022_payment_verification') ON CONFLICT(name) DO NOTHING;
