import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';
import { demoTickets } from '../../../lib/demo-inventory';

const available = new Map(demoTickets.filter(ticket => ticket.status === 'available').map(ticket => [ticket.code, ticket]));
const privateHeaders = { 'Cache-Control': 'private, no-store' };
const json = (body, status = 200) => Response.json(body, { status, headers: privateHeaders });

export async function GET(request) {
  try {
    const me = await identity(auth);
    if (!me) return json({ error: 'Sign in to view demo bookings.' }, 401);
    const view = new URL(request.url).searchParams.get('view') ?? 'student';
    if (!['student', 'admin', 'superadmin'].includes(view)) return json({ error: 'Invalid dashboard.' }, 400);
    if ((view === 'admin' && !['admin', 'superadmin'].includes(me.role)) ||
        (view === 'superadmin' && me.role !== 'superadmin')) return json({ error: 'Access denied.' }, 403);

    const { rows } = await db().query(`SELECT booking_id, user_id, customer_name, customer_email, mobile, pincode, state, city, created_at,
      json_agg(json_build_object('code', ticket_code, 'collection', collection_name) ORDER BY ticket_code) AS tickets
      FROM demo_bookings WHERE ($1::text IS NULL OR user_id=$1)
      GROUP BY booking_id, user_id, customer_name, customer_email, mobile, pincode, state, city, created_at
      ORDER BY created_at DESC, booking_id DESC LIMIT 350`, [view === 'student' ? me.user.id : null]);
    return json({ bookings: rows, account: { name: me.user.name, email: me.user.email } });
  } catch (error) {
    console.error('Demo booking lookup failed', error);
    return json({ error: 'Demo bookings are unavailable.' }, 503);
  }
}

export async function POST(request) {
  try {
    const me = await identity(auth);
    if (!me) return json({ error: 'Sign in to save your demo booking.' }, 401);
    const body = await request.json().catch(() => null);
    const codes = body?.codes;
    if (!Array.isArray(codes) || codes.length < 1 || codes.length > 20 ||
        new Set(codes).size !== codes.length || codes.some(code => !available.has(code))) {
      return json({ error: 'Choose up to 20 available sample numbers.' }, 400);
    }
    const field = key => typeof body?.details?.[key] === 'string' ? body.details[key].trim() : '';
    const name = field('name');
    const email = field('email');
    const mobile = field('mobile');
    const pincode = field('pincode');
    const state = field('state');
    const city = field('city');
    if (name.length < 2 || name.length > 100 || email.toLowerCase() !== me.user.email.toLowerCase() ||
        !/^[0-9]{10}$/.test(mobile) || !/^[0-9]{6}$/.test(pincode) ||
        state.length < 2 || state.length > 80 || city.length < 2 || city.length > 80) {
      return json({ error: 'Enter your account email, full name, 10-digit mobile number, 6-digit pincode, state and city.' }, 400);
    }
    const { rows } = await db().query(`WITH booking AS (SELECT gen_random_uuid() AS id)
      INSERT INTO demo_bookings (user_id, customer_name, customer_email, ticket_code, collection_name, booking_id, mobile, pincode, state, city)
      SELECT $1, $2, $3, ticket.code, ticket.collection, booking.id, $6, $7, $8, $9
      FROM unnest($4::text[], $5::text[]) AS ticket(code, collection) CROSS JOIN booking
      ORDER BY ticket.code ON CONFLICT (user_id, ticket_code) DO NOTHING RETURNING booking_id`,
    [me.user.id, name, me.user.email, codes, codes.map(code => available.get(code).event_name), mobile, pincode, state, city]);
    return json({ codes, added: rows.length }, rows.length ? 201 : 200);
  } catch (error) {
    console.error('Demo booking save failed', error);
    return json({ error: 'Unable to save this demo booking.' }, 503);
  }
}
