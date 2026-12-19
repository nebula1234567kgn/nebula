-- Process an unpaid hold if its deadline or its current scheduled draw has passed.
-- Receipts submitted before the deadline remain pending for manual review.
CREATE OR REPLACE FUNCTION expire_unpaid_reservations(batch_size integer DEFAULT 1000)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE item record; expired_count integer := 0;
BEGIN
  FOR item IN
    SELECT b.id, b.ticket_id FROM bookings b
    JOIN tickets t ON t.id=b.ticket_id JOIN events e ON e.id=t.event_id
    WHERE b.payment_status='pending' AND b.receipt_data IS NULL
      AND t.status='reserved' AND t.reserved_until IS NOT NULL
      AND (t.reserved_until <= clock_timestamp() OR (e.starts_at IS NOT NULL AND e.starts_at <= clock_timestamp()))
    ORDER BY t.reserved_until, b.id LIMIT greatest(1, least(batch_size, 1000))
    FOR UPDATE OF b SKIP LOCKED
  LOOP
    UPDATE bookings SET payment_status='cancelled', expired_at=clock_timestamp()
      WHERE id=item.id AND payment_status='pending' AND receipt_data IS NULL;
    IF FOUND THEN
      UPDATE tickets SET status='available', reserved_until=NULL
        WHERE id=item.ticket_id AND status='reserved';
      INSERT INTO audit_log(actor_id,booking_id,action) VALUES (NULL,item.id,'reservation_expired');
      expired_count := expired_count + 1;
    END IF;
  END LOOP;
  RETURN expired_count;
END $$;

CREATE TABLE IF NOT EXISTS app_schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now());
INSERT INTO app_schema_migrations(name) VALUES ('011_draw_cutoff') ON CONFLICT(name) DO NOTHING;
