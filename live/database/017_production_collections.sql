-- Production lottery collections, prize tiers, and initial available ticket inventory.
-- Idempotent: safe to run on a new or existing database without overwriting existing records.

INSERT INTO events (id, name, category, description, price_paise, venue, active)
VALUES
  ('20000000-0000-4000-8000-000000000001', 'Daily Bumper', 'daily', 'Daily Kerala Lottery draw collection.', 5000, 'Gorky Bhavan, Thiruvananthapuram', true),
  ('20000000-0000-4000-8000-000000000002', 'VVIP', 'special', 'VVIP special Kerala Lottery draw collection.', 14900, 'Gorky Bhavan, Thiruvananthapuram', true),
  ('20000000-0000-4000-8000-000000000003', 'Diwali Bumper', 'bumper', 'Diwali Bumper Kerala Lottery draw collection.', 20000, 'Gorky Bhavan, Thiruvananthapuram', true),
  ('20000000-0000-4000-8000-000000000004', 'VIP', 'special', 'VIP Kerala Lottery draw collection.', 14900, 'Gorky Bhavan, Thiruvananthapuram', true),
  ('20000000-0000-4000-8000-000000000005', 'Festival Bumper', 'bumper', 'Festival Bumper Kerala Lottery draw collection.', 50000, 'Gorky Bhavan, Thiruvananthapuram', true)
ON CONFLICT (id) DO NOTHING;

-- Official prize tiers for each collection.
INSERT INTO prize_tiers (event_id, rank, label, amount)
SELECT e.id, p.rank, p.label, p.amount
FROM (VALUES
  ('20000000-0000-4000-8000-000000000001'::uuid),
  ('20000000-0000-4000-8000-000000000002'::uuid),
  ('20000000-0000-4000-8000-000000000003'::uuid),
  ('20000000-0000-4000-8000-000000000004'::uuid),
  ('20000000-0000-4000-8000-000000000005'::uuid)
) AS e(id)
CROSS JOIN (VALUES
  (1, '1st prize', '1 crore'),
  (2, '2nd prize', '50 lakhs'),
  (3, '3rd prize', '25 lakhs'),
  (4, '4th prize', '12 lakhs'),
  (5, '5th prize', '8 lakhs'),
  (6, '6th prize', '5 lakhs')
) AS p(rank, label, amount)
ON CONFLICT (event_id, rank) DO NOTHING;

-- Initial ticket inventory (100 per collection, 500 total; 30% sold, 70% available).
INSERT INTO tickets (code, event_id, status)
SELECT
  (ARRAY['KL','AB','A','B','K'])[(n % 5) + 1] || '-' || (100000 + ((n * 7919 + 3469) % 900000))::text,
  ('20000000-0000-4000-8000-00000000000' || ((n / 100) + 1))::uuid,
  CASE WHEN ((n * 37 + 11) % 100) < 30 THEN 'sold' ELSE 'available' END
FROM generate_series(0, 499) AS n
ON CONFLICT (code) DO NOTHING;

INSERT INTO app_schema_migrations(name) VALUES ('017_production_collections') ON CONFLICT(name) DO NOTHING;
