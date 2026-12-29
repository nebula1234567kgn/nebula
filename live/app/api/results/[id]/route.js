import { auth } from '../../../../lib/auth';
import { db, identity } from '../../../../lib/db';

export const dynamic = 'force-dynamic';
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    if (!uuidRe.test(id)) return Response.json({ error: 'Result not found.' }, { status: 404 });
    const { rows } = await db().query(
      `SELECT id, title, draw_date, winning_number, winner_name, details, prize_label, published_by, is_published, published_at
       FROM draw_results WHERE id::text = $1 AND is_published = true`,
      [id]
    );
    const row = rows[0];
    if (!row) return Response.json({ error: 'Result not found.' }, { status: 404 });
    if (row.published_by !== 'system-rotation') {
      const me = await identity(auth);
      if (!me) return Response.json({ error: 'Result not found.' }, { status: 404 });
      if (!['admin', 'superadmin'].includes(me.role)) {
        const own = await db().query(
          `SELECT 1 FROM bookings b JOIN tickets t ON t.id = b.ticket_id
           WHERE b.user_id = $1 AND b.payment_status = 'paid' AND upper(t.code) = upper($2) LIMIT 1`,
          [me.user.id, row.winning_number]
        );
        if (!own.rows.length) return Response.json({ error: 'Result not found.' }, { status: 404 });
      }
    }
    const { published_by, is_published, ...publicRow } = row;
    return Response.json({ result: publicRow });
  } catch (e) {
    console.error('Result unavailable', e);
    return Response.json({ error: 'Result is currently unavailable.' }, { status: 503 });
  }
}

export async function PATCH(request, { params }) {
  try {
    const me = await identity(auth);
    if (!me || !['admin', 'superadmin'].includes(me.role)) {
      return Response.json({ error: 'Organizer access required' }, { status: 403 });
    }
    const { id } = await params;
    if (!uuidRe.test(id)) return Response.json({ error: 'Invalid result ID.' }, { status: 400 });
    const body = await request.json().catch(() => null);
    if (typeof body?.isPublished !== 'boolean') {
      return Response.json({ error: 'Invalid publish state.' }, { status: 400 });
    }
    const { rows } = await db().query(
      `UPDATE draw_results SET is_published = $1 WHERE id::text = $2 RETURNING id, is_published`,
      [body.isPublished, id]
    );
    if (!rows.length) return Response.json({ error: 'Result not found.' }, { status: 404 });
    return Response.json({ ok: true, is_published: rows[0].is_published });
  } catch (e) {
    console.error('Result update failed', e);
    return Response.json({ error: 'Unable to update result.' }, { status: 500 });
  }
}
