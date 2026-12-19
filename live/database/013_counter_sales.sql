CREATE TABLE IF NOT EXISTS counter_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  draw_name text NOT NULL CHECK (char_length(draw_name) BETWEEN 2 AND 100),
  draw_number text NOT NULL CHECK (char_length(draw_number) BETWEEN 2 AND 32),
  draw_date date NOT NULL,
  paper_number text NOT NULL CHECK (paper_number ~ '^[A-Z]{1,4}-[0-9]{6}$'),
  amount_paise integer NOT NULL CHECK (amount_paise > 0),
  method text NOT NULL CHECK (method IN ('cash', 'demand_draft', 'cheque')),
  payment_reference text NOT NULL CHECK (char_length(payment_reference) BETWEEN 1 AND 100),
  confirmed_by text NOT NULL,
  confirmed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (draw_number, draw_date, paper_number)
);
CREATE INDEX IF NOT EXISTS counter_sales_recent_idx ON counter_sales (confirmed_at DESC, id DESC);
