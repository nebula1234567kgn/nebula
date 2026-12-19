CREATE TABLE IF NOT EXISTS demo_bookings (
  user_id text NOT NULL,
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  ticket_code text NOT NULL CHECK (ticket_code ~ '^(KL|AB|A|B|K)-[0-9]{6}$'),
  collection_name text NOT NULL,
  booking_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, ticket_code)
);

CREATE INDEX IF NOT EXISTS demo_bookings_recent_idx ON demo_bookings (created_at DESC, booking_id DESC);
