CREATE TABLE IF NOT EXISTS draw_results (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 120),
 draw_date date NOT NULL,
 winning_number text NOT NULL CHECK (char_length(winning_number) BETWEEN 1 AND 80),
 details text NOT NULL DEFAULT '',
 published_at timestamptz NOT NULL DEFAULT now(),
 published_by text NOT NULL
);
CREATE INDEX IF NOT EXISTS draw_results_date_idx ON draw_results(draw_date DESC);
CREATE TABLE IF NOT EXISTS support_messages (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 user_id text NOT NULL,
 name text NOT NULL,
 email text NOT NULL,
 message text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS support_messages_created_idx ON support_messages(created_at DESC);
