-- Apply to a development branch using a direct Neon connection.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE TABLE IF NOT EXISTS organizers (user_id text PRIMARY KEY, created_at timestamptz NOT NULL DEFAULT now());
CREATE TABLE IF NOT EXISTS events (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), name text NOT NULL, description text NOT NULL DEFAULT '', category text NOT NULL, price_paise integer NOT NULL CHECK (price_paise >= 0), starts_at timestamptz, venue text, active boolean NOT NULL DEFAULT true);
CREATE TABLE IF NOT EXISTS tickets (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), code text NOT NULL UNIQUE, event_id uuid REFERENCES events(id), status text NOT NULL DEFAULT 'available' CHECK (status IN ('available','reserved','sold')), reserved_until timestamptz);
CREATE TABLE IF NOT EXISTS bookings (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ticket_id uuid NOT NULL REFERENCES tickets(id), user_id text NOT NULL, student_name text NOT NULL, college text NOT NULL, phone text NOT NULL, email text NOT NULL, amount_paise integer NOT NULL CHECK (amount_paise >= 0), payment_status text NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending','paid','refunded','cancelled')), coupon_code text UNIQUE, printed_at timestamptz, distributed_at timestamptz, redeemed_at timestamptz, created_at timestamptz NOT NULL DEFAULT now());
CREATE UNIQUE INDEX IF NOT EXISTS one_active_booking_per_ticket ON bookings(ticket_id) WHERE payment_status IN ('pending','paid');
CREATE INDEX IF NOT EXISTS bookings_user_idx ON bookings(user_id, created_at DESC);
CREATE TABLE IF NOT EXISTS audit_log (id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY, actor_id text NOT NULL, booking_id uuid REFERENCES bookings(id), action text NOT NULL, created_at timestamptz NOT NULL DEFAULT now());
