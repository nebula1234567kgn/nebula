import nextEnv from '@next/env';
import pg from 'pg';
import { pathToFileURL } from 'node:url';

// Each query commits independently. A bounded drain avoids monopolizing the database.
export async function runExpiryBatch(pool, maxBatches = 10) {
  let total = 0;
  for (let batch = 0; batch < maxBatches; batch++) {
    const result = await pool.query('SELECT expire_unpaid_reservations() AS expired');
    const count = Number(result.rows[0]?.expired);
    if (!Number.isInteger(count) || count < 0 || count > 1000) throw new Error('Invalid expiry result');
    total += count;
    if (count < 1000) break;
  }
  return total;
}

export async function runWorker(pool, {intervalMs = 60000, signal, log = console} = {}) {
  while (!signal?.aborted) {
    try {
      const count = await runExpiryBatch(pool);
      if (count) log.info(`Expired ${count} unpaid reservation(s).`);
    } catch (error) {
      // Avoid logging connection strings or customer information from database errors.
      log.error('Reservation expiry failed; will retry on the next cycle.');
    }
    if (signal?.aborted) break;
    await new Promise(resolve => {
      const timer = setTimeout(done, intervalMs);
      function done() { clearTimeout(timer); signal?.removeEventListener('abort', done); resolve(); }
      signal?.addEventListener('abort', done, {once:true});
      if (signal?.aborted) done();
    });
  }
}

async function main() {
  nextEnv.loadEnvConfig(process.cwd());
  if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is required to start the expiry worker.'); process.exitCode = 1; return; }
  const pool = new pg.Pool({connectionString:process.env.DATABASE_URL, max:1, connectionTimeoutMillis:10000});
  const controller = new AbortController();
  const stop = () => controller.abort();
  process.once('SIGINT', stop); process.once('SIGTERM', stop);
  try {
    const result = await pool.query("SELECT to_regprocedure('expire_unpaid_reservations(integer)') IS NOT NULL AS present");
    if (!result.rows[0]?.present) throw new Error('missing migration');
    const schema=await pool.query("SELECT to_regclass('app_schema_migrations') IS NOT NULL AS present");
    if(!schema.rows[0]?.present) throw new Error('missing migration');
    const cutoff=await pool.query("SELECT 1 FROM app_schema_migrations WHERE name='011_draw_cutoff'");
    if(!cutoff.rows.length) throw new Error('missing migration');
    console.info('Reservation expiry worker started (60-second interval).');
    await runWorker(pool, {signal:controller.signal});
  } catch { console.error('Expiry worker could not connect or migrations 010 and 011 are missing.'); process.exitCode=1; }
  finally { process.removeListener('SIGINT', stop); process.removeListener('SIGTERM', stop); await pool.end(); }
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
