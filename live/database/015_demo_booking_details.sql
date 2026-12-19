ALTER TABLE demo_bookings
  ADD COLUMN IF NOT EXISTS mobile text CHECK (mobile ~ '^[0-9]{10}$'),
  ADD COLUMN IF NOT EXISTS pincode text CHECK (pincode ~ '^[0-9]{6}$'),
  ADD COLUMN IF NOT EXISTS state text CHECK (char_length(state) BETWEEN 2 AND 80),
  ADD COLUMN IF NOT EXISTS city text CHECK (char_length(city) BETWEEN 2 AND 80);
