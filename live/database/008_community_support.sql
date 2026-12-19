CREATE TABLE IF NOT EXISTS community_predictions (
  event_id uuid NOT NULL REFERENCES events(id),
  user_id text NOT NULL,
  choice text NOT NULL CHECK (choice ~ '^[0-9]{2}$'),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (event_id,user_id)
);
ALTER TABLE support_messages ADD COLUMN IF NOT EXISTS phone text;
