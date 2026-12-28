import { createHash, randomBytes } from 'node:crypto';
import { db } from '../../../../lib/db';

const privateHeaders = { 'Cache-Control': 'no-store' };
const json = (body, status = 200) => Response.json(body, { status, headers: privateHeaders });
const genericMessage = 'If an account exists for that email, a password recovery link has been sent.';

export async function POST(request) {
  try {
    const resendKey = process.env.RESEND_API_KEY;
    if (!resendKey) {
      return json({ error: 'Password recovery email service is not configured yet.' }, 503);
    }

    const body = await request.json().catch(() => null);
    const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!email || email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return json({ error: 'Enter a valid email address.' }, 400);
    }

    const { rows: users } = await db().query(
      `SELECT u.id::text AS id, u.name, u.email
       FROM neon_auth."user" u
       JOIN neon_auth."account" a ON a."userId" = u.id AND a."providerId" = 'credential'
       WHERE lower(u.email) = $1
       LIMIT 1`,
      [email]
    );

    const user = users[0];
    if (!user) {
      return json({ ok: true, message: genericMessage });
    }

    const { rows: [recent] } = await db().query(
      `SELECT count(*)::int AS count
       FROM password_reset_tokens
       WHERE user_id = $1 AND created_at > now() - interval '1 hour'`,
      [user.id]
    );
    if (recent.count >= 5) {
      return json({ error: 'Too many recovery requests. Please try again in an hour.' }, 429);
    }

    const rawToken = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(rawToken).digest('hex');

    await db().query(
      `INSERT INTO password_reset_tokens (token_hash, user_id, expires_at)
       VALUES ($1, $2, now() + interval '30 minutes')`,
      [tokenHash, user.id]
    );

    const configuredBase = (process.env.NEXT_PUBLIC_APP_URL || '').trim().replace(/\/$/, '');
    const origin = configuredBase || new URL(request.url).origin;
    const resetUrl = `${origin}/reset-password?token=${rawToken}`;
    const fromEmail = (process.env.RESEND_FROM_EMAIL || '').trim() || 'Kerala Lottery <onboarding@resend.dev>';
    const displayName = user.name ? ` ${user.name}` : '';

    const emailResponse = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${resendKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [user.email],
        subject: 'Reset your Kerala Lottery password',
        html: `
          <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; color: #16281f;">
            <h2 style="color: #075239;">Password Recovery</h2>
            <p>Hello${displayName},</p>
            <p>We received a request to reset the password for your Kerala Lottery account.</p>
            <p style="margin: 24px 0;">
              <a href="${resetUrl}" style="background: #075239; color: #ffffff; padding: 12px 20px; text-decoration: none; border-radius: 6px; font-weight: bold; display: inline-block;">
                Reset Password
              </a>
            </p>
            <p style="font-size: 13px; color: #4f5d50;">This link expires in 30 minutes. If you did not request a password reset, you can safely ignore this email.</p>
          </div>
        `,
        text: `Hello${displayName},\n\nReset your Kerala Lottery password using the link below (valid for 30 minutes):\n${resetUrl}\n\nIf you did not request this, you can safely ignore this email.`,
      }),
    });

    if (!emailResponse.ok) {
      const errText = await emailResponse.text().catch(() => '');
      console.error('Resend API failed', emailResponse.status, errText);
      return json({ error: 'Unable to send recovery email right now. Please try again later.' }, 502);
    }

    return json({ ok: true, message: genericMessage });
  } catch (error) {
    console.error('Forgot password error', error);
    return json({ error: 'Unable to process password recovery right now.' }, 500);
  }
}
