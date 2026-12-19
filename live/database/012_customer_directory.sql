-- Support admin customer searches and per-booking declaration lookups.
CREATE INDEX IF NOT EXISTS audit_log_booking_action_idx ON audit_log(booking_id,action);
CREATE INDEX IF NOT EXISTS bookings_user_phone_idx ON bookings(user_id,phone);
