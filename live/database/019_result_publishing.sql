ALTER TABLE draw_results
  ADD COLUMN IF NOT EXISTS event_id uuid REFERENCES events(id),
  ADD COLUMN IF NOT EXISTS prize_label text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS is_published boolean NOT NULL DEFAULT true;

CREATE INDEX IF NOT EXISTS draw_results_published_idx ON draw_results (is_published, draw_date DESC, published_at DESC);

INSERT INTO app_schema_migrations(name) VALUES ('019_result_publishing') ON CONFLICT(name) DO NOTHING;
