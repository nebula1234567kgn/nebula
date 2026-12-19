-- Customer checkout details and payment evidence. Apply after the earlier migrations.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS pincode text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS state text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS city text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS receipt_data bytea;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS receipt_type text;
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS transaction_id text;
