-- Replace Diwali Bumper with Weekly Bumper across events and rotated public draw results.
UPDATE events
SET name = 'Weekly Bumper',
    category = 'weekly',
    description = 'Weekly Kerala Lottery bumper draw collection.'
WHERE id = '20000000-0000-4000-8000-000000000003'
   OR lower(name) = 'diwali bumper';

UPDATE draw_results
SET title = 'Weekly Bumper'
WHERE lower(title) = 'diwali bumper';

INSERT INTO app_schema_migrations(name) VALUES ('025_replace_diwali_with_weekly') ON CONFLICT(name) DO NOTHING;
