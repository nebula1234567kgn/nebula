import { createHmac } from 'node:crypto';
import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';

const privateHeaders = { 'Cache-Control': 'private, no-store' };
const json = (body, status = 200) => Response.json(body, { status, headers: privateHeaders });

function signGuestToken(userId, bookingIds) {
  const secret = process.env.NEON_AUTH_COOKIE_SECRET || process.env.RESERVATION_CRON_SECRET || process.env.DATABASE_URL || '';
  return createHmac('sha256', secret).update(`${userId}:${[...bookingIds].sort().join(',')}`).digest('hex');
}

export async function GET() {
  try {
    const me = await identity(auth);
    if (!me) return json({ error: 'Sign in required.' }, 401);
    return json({ account: { id: me.user.id, name: me.user.name || '', email: me.user.email || '' } });
  } catch (error) {
    console.error('Booking account lookup failed', error);
    return json({ error: 'Booking service is unavailable.' }, 503);
  }
}

export async function POST(request) {
  let client;
  try {
    const me = await identity(auth).catch(() => null);

    const body = await request.json().catch(() => null);
    const rawCodes = body?.codes;
    if (!Array.isArray(rawCodes) || rawCodes.length < 1 || rawCodes.length > 20) {
      return json({ error: 'Choose between 1 and 20 available tickets.' }, 400);
    }
    const codes = rawCodes.map(c => (typeof c === 'string' ? c.trim().toUpperCase() : ''));
    if (new Set(codes).size !== codes.length || codes.some(c => !/^[A-Z0-9-]{3,32}$/.test(c))) {
      return json({ error: 'Invalid ticket selection.' }, 400);
    }

    const field = key => (typeof body?.details?.[key] === 'string' ? body.details[key].trim() : '');
    const name = field('name');
    const mobile = field('mobile');
    const pincode = field('pincode');
    const state = field('state');
    const city = field('city');
    const ageDeclared = body?.details?.ageDeclared === true;

    if (
      name.length < 2 || name.length > 100 ||
      !/^[0-9]{10}$/.test(mobile) ||
      !/^[0-9]{6}$/.test(pincode) ||
      state.length < 2 || state.length > 80 ||
      city.length < 2 || city.length > 80
    ) {
      return json({ error: 'Enter your full name, 10-digit mobile number, city, state, and 6-digit pincode.' }, 400);
    }
    if (!ageDeclared) {
      return json({ error: 'You must confirm that you are 18 years or older to book tickets.' }, 400);
    }

    const bookingUserId = me?.user?.id || `guest:${mobile}`;
    const bookingEmail = me?.user?.email || '';

    await db().query('SELECT expire_unpaid_reservations()');
    client = await db().connect();
    await client.query('BEGIN');

    const { rows: [pendingCheck] } = await client.query(
      `SELECT count(*)::int AS count
       FROM bookings
       WHERE payment_status = 'pending'
         AND expired_at IS NULL
         AND (user_id = $1 OR phone = $2)`,
      [bookingUserId, mobile]
    );
    if (pendingCheck.count + codes.length > 20) {
      await client.query('ROLLBACK');
      return json({ error: 'Maximum 20 pending tickets allowed at once. Complete payment or cancel an existing reservation first.' }, 429);
    }

    const { rows: tickets } = await client.query(
      `SELECT t.id, t.code, t.status, e.name AS event_name, e.price_paise, e.active, e.starts_at
       FROM tickets t
       JOIN events e ON e.id = t.event_id
       WHERE t.code = ANY($1::text[])
       ORDER BY t.code
       FOR UPDATE OF t`,
      [codes]
    );

    if (tickets.length !== codes.length) {
      await client.query('ROLLBACK');
      return json({ error: 'One or more selected tickets do not exist.' }, 404);
    }

    const now = Date.now();
    for (const t of tickets) {
      if (!t.active || (t.starts_at && new Date(t.starts_at).getTime() <= now)) {
        await client.query('ROLLBACK');
        return json({ error: `Collection for ${t.code} is closed or its draw time has passed.` }, 409);
      }
      if (t.status !== 'available') {
        await client.query('ROLLBACK');
        return json({ error: `Ticket ${t.code} is no longer available.` }, 409);
      }
    }

    const created = [];
    for (const t of tickets) {
      await client.query(
        `UPDATE tickets
         SET status = 'reserved',
             reserved_until = LEAST(clock_timestamp() + interval '15 minutes', COALESCE($2::timestamptz, 'infinity'::timestamptz))
         WHERE id = $1`,
        [t.id, t.starts_at]
      );
      const { rows: [booking] } = await client.query(
        `INSERT INTO bookings (ticket_id, user_id, student_name, college, phone, email, amount_paise, payment_status, pincode, state, city)
         VALUES ($1, $2, $3, '', $4, $5, $6, 'pending', $7, $8, $9)
         RETURNING id, created_at`,
        [t.id, bookingUserId, name, mobile, bookingEmail, t.price_paise, pincode, state, city]
      );
      await client.query(
        `INSERT INTO audit_log (actor_id, booking_id, action) VALUES ($1, $2, 'booked_age_declared')`,
        [bookingUserId, booking.id]
      );
      created.push({ id: booking.id, code: t.code, event_name: t.event_name, amount_paise: t.price_paise });
    }

    await client.query('COMMIT');
    const guestToken = me ? undefined : signGuestToken(bookingUserId, created.map(b => b.id));
    return json({ ok: true, codes: created.map(b => b.code), bookings: created, ...(guestToken ? { guestToken } : {}) }, 201);
  } catch (error) {
    if (client) await client.query('ROLLBACK').catch(() => {});
    if (error?.code === '23505') {
      return json({ error: 'One or more selected tickets were just reserved by another customer.' }, 409);
    }
    console.error('Ticket booking failed', error);
    return json({ error: 'Unable to complete your booking right now.' }, 500);
  } finally {
    client?.release();
  }
}
