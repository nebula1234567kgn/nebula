-- Permanently delete admin-declared results older than 7 days (1 week).
-- Keeps the system-rotation daily public pool untouched.
CREATE OR REPLACE FUNCTION purge_old_draw_results()
RETURNS integer LANGUAGE plpgsql AS $$
DECLARE deleted_count integer := 0;
BEGIN
  DELETE FROM draw_results
  WHERE published_by <> 'system-rotation'
    AND draw_date < (CURRENT_DATE - 7);
  GET DIAGNOSTICS deleted_count = ROW_COUNT;
  RETURN deleted_count;
END $$;

INSERT INTO app_schema_migrations(name) VALUES ('023_result_retention') ON CONFLICT(name) DO NOTHING;
