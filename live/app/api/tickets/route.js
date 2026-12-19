import { db } from '../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    await db().query('SELECT expire_unpaid_reservations()');
    const { rows } = await db().query(`SELECT t.code, t.status, e.id AS event_id, e.name AS event_name, e.price_paise
      FROM tickets t JOIN events e ON e.id=t.event_id
      WHERE e.active = true AND (e.starts_at IS NULL OR e.starts_at > clock_timestamp()) ORDER BY t.code LIMIT 5000`);
    return Response.json({ tickets: rows });
  } catch (error) {
    console.error('Ticket inventory unavailable', error);
    return Response.json({ error: 'Ticket inventory is unavailable. Check the server configuration.' }, { status: 503 });
  }
}
