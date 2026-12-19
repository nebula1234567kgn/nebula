CREATE TABLE IF NOT EXISTS prize_tiers (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
 rank integer NOT NULL CHECK (rank BETWEEN 1 AND 100),
 label text NOT NULL CHECK (char_length(label) BETWEEN 1 AND 100),
 amount text NOT NULL CHECK (char_length(amount) BETWEEN 1 AND 100),
 UNIQUE(event_id,rank)
);
