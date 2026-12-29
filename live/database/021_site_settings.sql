CREATE TABLE IF NOT EXISTS site_settings (
  key text PRIMARY KEY,
  value text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO app_schema_migrations(name) VALUES ('021_site_settings') ON CONFLICT(name) DO NOTHING;
