import nextEnv from '@next/env';
import pg from 'pg';

nextEnv.loadEnvConfig(process.cwd());
const required = ['DATABASE_URL', 'NEON_AUTH_BASE_URL', 'NEON_AUTH_COOKIE_SECRET'];
const missing = required.filter(name => !process.env[name]);
if (missing.length) {
  console.error(`Missing configuration: ${missing.join(', ')}.`);
  process.exitCode = 1;
} else {
  let failed = false;
  const client = new pg.Client({ connectionString: process.env.DATABASE_URL, connectionTimeoutMillis: 10000 });
  try {
    await client.connect();
    const tables = ['events', 'tickets', 'bookings', 'app_roles', 'audit_log', 'draw_results', 'support_messages', 'prize_tiers', 'payment_records', 'community_predictions', 'counter_sales', 'demo_bookings', 'password_reset_tokens'];
    const result = await client.query('SELECT name, to_regclass(name) IS NOT NULL AS present FROM unnest($1::text[]) AS name', [tables]);
    const absent = result.rows.filter(row => !row.present).map(row => row.name);
    if (absent.length) {
      console.error(`Database connected, but required tables are missing: ${absent.join(', ')}. Review the migrations in README.md.`);
      failed = true;
    } else {
      const column = await client.query("SELECT EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='support_messages' AND column_name='phone') AS present");
      if (!column.rows[0]?.present) { console.error('Database connected, but the support phone column is missing. Review migration 008.'); failed = true; }
      else {
        const expiry = await client.query("SELECT to_regprocedure('expire_unpaid_reservations(integer)') IS NOT NULL AS present, EXISTS(SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='bookings' AND column_name='expired_at') AS column_present");
        if (!expiry.rows[0]?.present || !expiry.rows[0]?.column_present) { console.error('Reservation expiry migration 010 is missing.'); failed = true; }
        else {
          const marker=await client.query("SELECT to_regclass('app_schema_migrations') IS NOT NULL AS present");
          const applied=marker.rows[0]?.present?await client.query("SELECT 1 FROM app_schema_migrations WHERE name='011_draw_cutoff'"):null;
          if(!applied?.rows.length){console.error('Draw cutoff migration 011 is missing.');failed=true;}
          else {
            const directory=await client.query("SELECT to_regclass('audit_log_booking_action_idx') IS NOT NULL AS audit_index, to_regclass('bookings_user_phone_idx') IS NOT NULL AS phone_index, to_regclass('neon_auth.\"user\"') IS NOT NULL AS auth_users");
            if(!directory.rows[0]?.audit_index||!directory.rows[0]?.phone_index||!directory.rows[0]?.auth_users){console.error('Customer directory indexes or Neon Auth user table are missing. Review migration 012.');failed=true;}
            else {
              const nullableActor = await client.query("SELECT is_nullable='YES' AS ok FROM information_schema.columns WHERE table_schema=current_schema() AND table_name='audit_log' AND column_name='actor_id'");
              if (!nullableActor.rows[0]?.ok) { console.error('Production fix migration 016 is missing (audit_log.actor_id must be nullable).'); failed = true; }
              else {
                try { await client.query('SELECT id,name,email,"emailVerified","createdAt" FROM neon_auth."user" LIMIT 0'); console.log('Database connection, directory indexes and Neon Auth user access: OK'); }
                catch { console.error('The database role cannot read the required Neon Auth user fields.'); failed=true; }
              }
            }
          }
        }
      }
    }
  } catch {
    console.error('Database connection failed. Check the local configuration and project access.');
    failed = true;
  } finally {
    await client.end().catch(() => {});
  }
  try {
    const url = new URL(process.env.NEON_AUTH_BASE_URL);
    if (url.protocol !== 'https:') throw new Error('HTTPS is required');
    url.pathname = `${url.pathname.replace(/\/$/, '')}/get-session`;
    const response = await fetch(url, { signal: AbortSignal.timeout(10000), redirect: 'error' });
    if (!response.ok && response.status !== 401) throw new Error('Auth service unavailable');
    console.log('Neon Auth endpoint reachable: OK');
  } catch {
    console.error('Neon Auth endpoint could not be reached. Check its base URL and branch configuration.');
    failed = true;
  }
  if (process.env.NEON_AUTH_COOKIE_SECRET.length < 32) {
    console.error('NEON_AUTH_COOKIE_SECRET must be at least 32 characters.');
    failed = true;
  }
  if (failed) process.exitCode = 1;
}
