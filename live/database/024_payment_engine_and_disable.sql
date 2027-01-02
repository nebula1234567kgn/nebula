-- Payment Scanner / OCR Verification Engine & Admin Ticket Disable
-- Extends bookings.payment_status to allow 'disabled' (for fake details / fraud management)
-- and adds perceptual hash, OCR verification metadata, and disable audit columns.

ALTER TABLE bookings
  DROP CONSTRAINT IF EXISTS bookings_payment_status_check;

ALTER TABLE bookings
  ADD CONSTRAINT bookings_payment_status_check
  CHECK (payment_status = ANY (ARRAY['pending'::text, 'paid'::text, 'refunded'::text, 'cancelled'::text, 'disabled'::text]));

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS receipt_phash text,
  ADD COLUMN IF NOT EXISTS ocr_detected_utr text,
  ADD COLUMN IF NOT EXISTS ocr_detected_amount numeric(12,2),
  ADD COLUMN IF NOT EXISTS ocr_detected_app text,
  ADD COLUMN IF NOT EXISTS ocr_status text,
  ADD COLUMN IF NOT EXISTS ocr_score integer,
  ADD COLUMN IF NOT EXISTS ocr_notes text,
  ADD COLUMN IF NOT EXISTS disabled_at timestamptz,
  ADD COLUMN IF NOT EXISTS disabled_by text,
  ADD COLUMN IF NOT EXISTS disabled_reason text;

DROP INDEX IF EXISTS bookings_transaction_id_idx;
CREATE INDEX bookings_transaction_id_idx
  ON bookings (upper(transaction_id))
  WHERE transaction_id IS NOT NULL AND payment_status NOT IN ('cancelled', 'disabled');

DROP INDEX IF EXISTS bookings_receipt_hash_idx;
CREATE INDEX bookings_receipt_hash_idx
  ON bookings (receipt_hash)
  WHERE receipt_hash IS NOT NULL AND payment_status NOT IN ('cancelled', 'disabled');

CREATE INDEX IF NOT EXISTS bookings_receipt_phash_idx
  ON bookings (receipt_phash)
  WHERE receipt_phash IS NOT NULL AND payment_status NOT IN ('cancelled', 'disabled');

CREATE INDEX IF NOT EXISTS bookings_disabled_at_idx
  ON bookings (disabled_at)
  WHERE disabled_at IS NOT NULL;

INSERT INTO app_schema_migrations(name) VALUES ('024_payment_engine_and_disable') ON CONFLICT(name) DO NOTHING;
