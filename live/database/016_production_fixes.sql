-- Allow system-generated audit log entries (e.g. automated reservation expiry) to have NULL actor_id.
ALTER TABLE audit_log ALTER COLUMN actor_id DROP NOT NULL;

INSERT INTO app_schema_migrations(name) VALUES ('016_production_fixes') ON CONFLICT(name) DO NOTHING;
