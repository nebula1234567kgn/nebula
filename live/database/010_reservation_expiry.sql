-- Apply after 009. Existing pending bookings without receipts receive a fresh 15-minute window.
ALTER TABLE bookings ADD COLUMN IF NOT EXISTS expired_at timestamptz;
UPDATE tickets t SET reserved_until = clock_timestamp() + interval '15 minutes'
WHERE t.status = 'reserved' AND t.reserved_until IS NULL AND EXISTS (
  SELECT 1 FROM bookings b WHERE b.ticket_id=t.id AND b.payment_status='pending' AND b.receipt_data IS NULL
);
CREATE INDEX IF NOT EXISTS tickets_reserved_expiry_idx ON tickets(reserved_until) WHERE status='reserved';

-- A receipt submitted before the deadline protects the reservation during manual review.
-- Lock bookings first, the same order as receipt uploads and admin actions.
CREATE OR REPLACE FUNCTION expire_unpaid_reservations(batch_size integer DEFAULT 1000)
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE item record; expired_count integer := 0;
BEGIN
  FOR item IN
    SELECT b.id, b.ticket_id FROM bookings b JOIN tickets t ON t.id=b.ticket_id
    WHERE b.payment_status='pending' AND b.receipt_data IS NULL
      AND t.status='reserved' AND t.reserved_until IS NOT NULL AND t.reserved_until <= clock_timestamp()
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
