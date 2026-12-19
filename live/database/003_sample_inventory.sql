-- DEMO ONLY: sold statuses below are simulated. Do not apply to a live inventory.
INSERT INTO events (id, name, category, description, price_paise, active)
VALUES ('10000000-0000-4000-8000-000000000001', 'Sample ticket collection', 'demo', 'Demo data: 30% of tickets have simulated sold status.', 15000, true)
ON CONFLICT (id) DO NOTHING;

INSERT INTO tickets (code, event_id, status)
SELECT (ARRAY['KL','AB','A','B','K'])[(n % 5)+1] || '-' || (100000 + ((n * 7919 + 3469) % 900000))::text,
       '10000000-0000-4000-8000-000000000001'::uuid,
       CASE WHEN ((n * 37 + 11) % 100) < 30 THEN 'sold' ELSE 'available' END
FROM generate_series(0,499) AS n
WHERE EXISTS (SELECT 1 FROM events WHERE id='10000000-0000-4000-8000-000000000001'::uuid AND category='demo')
ON CONFLICT (code) DO NOTHING;
