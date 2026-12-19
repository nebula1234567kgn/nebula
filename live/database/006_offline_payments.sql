-- Run on the development branch after migrations 001–005.
CREATE TABLE IF NOT EXISTS payment_records (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 booking_id uuid NOT NULL UNIQUE REFERENCES bookings(id),
 amount_paise integer NOT NULL CHECK (amount_paise >= 0),
 method text NOT NULL CHECK (method = 'offline'),
 reference text NOT NULL CHECK (char_length(reference) BETWEEN 1 AND 150),
 confirmed_by text NOT NULL,
 confirmed_at timestamptz NOT NULL DEFAULT now()
);
