-- DEMO ONLY for an existing development database where the old 003 was already applied.
-- Adds a separate collection; it does not change existing tickets or bookings.
INSERT INTO events(id,name,category,description,price_paise,active)
VALUES('10000000-0000-4000-8000-000000000007','Reference-format demo','demo','Demo data: 30% of tickets have simulated sold status.',15000,true)
ON CONFLICT(id) DO NOTHING;
INSERT INTO tickets(code,event_id,status)
SELECT (ARRAY['KL','AB','A','B','K'])[(n % 5)+1] || '-' || (100000 + ((n * 7919 + 3469) % 900000))::text,
       '10000000-0000-4000-8000-000000000007'::uuid,
       CASE WHEN ((n * 37 + 11) % 100) < 30 THEN 'sold' ELSE 'available' END
FROM generate_series(0,499) AS n
WHERE EXISTS (SELECT 1 FROM events WHERE id='10000000-0000-4000-8000-000000000007'::uuid AND category='demo')
ON CONFLICT(code) DO NOTHING;
