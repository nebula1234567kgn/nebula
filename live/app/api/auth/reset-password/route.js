import { createHash, randomBytes, scrypt } from 'node:crypto';
import { db } from '../../../../lib/db';

const privateHeaders = { 'Cache-Control': 'no-store' };
const json = (body, status = 200) => Response.json(body, { status, headers: privateHeaders });

function hashBetterAuthPassword(password) {
  return new Promise((resolve, reject) => {
    const salt = randomBytes(16).toString('hex');
    scrypt(
      password.normalize('NFKC'),
      salt,
      64,
      { N: 16384, r: 16, p: 1, maxmem: 128 * 16384 * 16 * 2 },
      (err, derivedKey) => {
        if (err) reject(err);
        else resolve(`${salt}:${derivedKey.toString('hex')}`);
      }
    );
  });
}

export async function POST(request) {
  let client;
  try {
    const body = await request.json().catch(() => null);
    const token = typeof body?.token === 'string' ? body.token.trim() : '';
    const password = typeof body?.password === 'string' ? body.password : '';

    if (!/^[0-9a-f]{64}$/i.test(token)) {
      return json({ error: 'Invalid or expired reset link.' }, 400);
    }
    if (password.length < 8 || password.length > 128) {
      return json({ error: 'Password must be between 8 and 128 characters.' }, 400);
    }

    const tokenHash = createHash('sha256').update(token).digest('hex');

    client = await db().connect();
    await client.query('BEGIN');

    const { rows } = await client.query(
      `SELECT token_hash, user_id, expires_at, used_at
       FROM password_reset_tokens
       WHERE token_hash = $1
       FOR UPDATE`,
      [tokenHash]
    );
    const record = rows[0];
    if (!record || record.used_at || new Date(record.expires_at).getTime() <= Date.now()) {
      await client.query('ROLLBACK');
      return json({ error: 'This password reset link is invalid or has expired.' }, 400);
    }

    const passwordHash = await hashBetterAuthPassword(password);
    const updated = await client.query(
      `UPDATE neon_auth."account"
       SET password = $1, "updatedAt" = now()
       WHERE "userId"::text = $2 AND "providerId" = 'credential'`,
      [passwordHash, record.user_id]
    );

    if (updated.rowCount === 0) {
      await client.query('ROLLBACK');
      return json({ error: 'No password-based account found for this user.' }, 404);
    }

    await client.query(
      `UPDATE password_reset_tokens SET used_at = now() WHERE token_hash = $1`,
      [tokenHash]
    );
    await client.query(
      `DELETE FROM neon_auth."session" WHERE "userId"::text = $1`,
      [record.user_id]
    );
    await client.query(
      `INSERT INTO audit_log (actor_id, action) VALUES ($1, 'password_reset')`,
      [record.user_id]
    );

    await client.query('COMMIT');
    return json({ ok: true, message: 'Password updated. You can now sign in with your new password.' });
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    console.error('Reset password error', error);
    return json({ error: 'Unable to reset password right now.' }, 500);
  } finally {
    client?.release();
  }
}
