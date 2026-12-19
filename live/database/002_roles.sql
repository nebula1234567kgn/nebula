-- Run once after reviewing 001_initial.sql on a development branch.
CREATE TABLE IF NOT EXISTS app_roles (user_id text PRIMARY KEY, role text NOT NULL CHECK (role IN ('admin','superadmin')), granted_at timestamptz NOT NULL DEFAULT now());
-- Grant the first super administrator manually after their Neon Auth signup:
-- INSERT INTO app_roles(user_id,role) VALUES ('NEON_AUTH_USER_ID','superadmin');
