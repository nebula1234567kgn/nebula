import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';
import { getLiveSupportDetails } from '../../../lib/support-details';

export const dynamic = 'force-dynamic';
const allowedKeys = new Set(['phone', 'email', 'address', 'whatsapp', 'hours', 'upiId', 'upiQrUrl']);

export async function GET() {
  try {
    const me = await identity(auth);
    if (!me || me.role !== 'superadmin') {
      return Response.json({ error: 'Super admin access required.' }, { status: me ? 403 : 401 });
    }
    return Response.json({ settings: await getLiveSupportDetails() }, { headers: { 'Cache-Control': 'private, no-store' } });
  } catch (error) {
    console.error('Settings lookup failed', error);
    return Response.json({ error: 'Settings unavailable.' }, { status: 503 });
  }
}

export async function POST(request) {
  let client;
  try {
    const me = await identity(auth);
    if (!me || me.role !== 'superadmin') {
      return Response.json({ error: 'Super admin access required.' }, { status: me ? 403 : 401 });
    }
    const body = await request.json().catch(() => null);
    if (!body || typeof body !== 'object') {
      return Response.json({ error: 'Invalid settings payload.' }, { status: 400 });
    }

    const entries = [];
    for (const key of allowedKeys) {
      if (typeof body[key] === 'string') {
        const val = body[key].trim();
        if (val.length > 300) {
          return Response.json({ error: `${key} is too long (max 300 characters).` }, { status: 400 });
        }
        entries.push([key, val]);
      }
    }

    client = await db().connect();
    await client.query('BEGIN');
    for (const [key, val] of entries) {
      await client.query(
        `INSERT INTO site_settings (key, value, updated_at) VALUES ($1, $2, now())
         ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()`,
        [key, val]
      );
    }
    await client.query(
      `INSERT INTO audit_log (actor_id, action) VALUES ($1, 'site_settings_updated')`,
      [me.user.id]
    );
    await client.query('COMMIT');
    return Response.json({ ok: true, settings: await getLiveSupportDetails() });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    console.error('Settings update failed', error);
    return Response.json({ error: 'Unable to save settings.' }, { status: 500 });
  } finally {
    client?.release();
  }
}
