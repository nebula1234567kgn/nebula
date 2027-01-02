import { auth } from '../../../../lib/auth';
import { db, identity } from '../../../../lib/db';

export const dynamic = 'force-dynamic';
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(request, { params }) {
  try {
    const { id } = await params;
    if (!uuidRe.test(id)) return Response.json({ error: 'Result not found.' }, { status: 404 });
    await db().query('SELECT purge_old_draw_results()').catch(() => {});
    const { rows } = await db().query(
      `SELECT id, title, draw_date, winning_number, winner_name, details, prize_label, published_by, is_published, published_at,
              (((draw_date::timestamp + interval '14 hours') AT TIME ZONE 'Asia/Kolkata') <= clock_timestamp()) AS release_reached,
              (draw_date >= (CURRENT_DATE - 7)) AS within_retention
       FROM draw_results WHERE id::text = $1 AND is_published = true`,
      [id]
    );
    const row = rows[0];
    if (!row) return Response.json({ error: 'Expired — this result is no longer available.' }, { status: 404 });
    if (row.published_by !== 'system-rotation') {
      if (!row.within_retention) {
        return Response.json({ error: 'Expired' }, { status: 410 });
      }
      const me = await identity(auth);
      const isStaff = me && ['admin', 'superadmin'].includes(me.role);
      if (!isStaff) {
        if (!me || !row.release_reached) {
          return Response.json({ error: 'Result not found.' }, { status: 404 });
        }
        const own = await db().query(
          `SELECT 1 FROM bookings b JOIN tickets t ON t.id = b.ticket_id
           WHERE b.user_id = $1 AND b.payment_status = 'paid' AND upper(t.code) = upper($2) LIMIT 1`,
          [me.user.id, row.winning_number]
        );
        if (!own.rows.length) return Response.json({ error: 'Result not found.' }, { status: 404 });
      }
    }
    const { published_by, is_published, release_reached, within_retention, ...publicRow } = row;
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
    if (!body || typeof body !== 'object') {
      return Response.json({ error: 'Invalid update payload.' }, { status: 400 });
    }

    const updates = [];
    const values = [];

    if (typeof body.isPublished === 'boolean') {
      values.push(body.isPublished);
      updates.push(`is_published = $${values.length}`);
    }
    if (typeof body.prizeLabel === 'string') {
      const prizeLabel = body.prizeLabel.trim().slice(0, 100);
      values.push(prizeLabel);
      updates.push(`prize_label = $${values.length}`);
    }
    if (typeof body.winnerName === 'string') {
      const winnerName = body.winnerName.trim().slice(0, 100);
      values.push(winnerName);
      updates.push(`winner_name = $${values.length}`);
    }
    if (typeof body.drawDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(body.drawDate)) {
      values.push(body.drawDate);
      updates.push(`draw_date = $${values.length}`);
    }
    if (typeof body.details === 'string') {
      values.push(body.details.trim().slice(0, 2000));
      updates.push(`details = $${values.length}`);
    }

    if (!updates.length) {
      return Response.json({ error: 'No valid fields to update.' }, { status: 400 });
    }

    values.push(id);
    const { rows } = await db().query(
      `UPDATE draw_results SET ${updates.join(', ')} WHERE id::text = $${values.length}
       RETURNING id, is_published, prize_label, winner_name, draw_date, details`,
      values
    );
    if (!rows.length) return Response.json({ error: 'Result not found.' }, { status: 404 });
    return Response.json({ ok: true, result: rows[0], is_published: rows[0].is_published });
  } catch (e) {
    console.error('Result update failed', e);
    return Response.json({ error: 'Unable to update result.' }, { status: 500 });
  }
}
