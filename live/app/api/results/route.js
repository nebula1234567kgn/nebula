import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';

export const dynamic = 'force-dynamic';
const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function getDailyRotated(pool, count = 10) {
  if (!pool.length) return [];
  const istNow = new Date(Date.now() + 330 * 60 * 1000);
  const istDay = Math.floor(istNow.getTime() / 86400000);
  const todayIst = istNow.toISOString().slice(0, 10);
  const start = (istDay * count) % pool.length;
  const take = Math.min(count, pool.length);
  const selected = [];
  for (let i = 0; i < take; i++) {
    const item = pool[(start + i) % pool.length];
    selected.push({ ...item, draw_date: todayIst });
  }
  return selected;
}

export async function GET(request) {
  try {
    const showAll = new URL(request.url).searchParams.get('all') === '1';
    if (showAll) {
      const me = await identity(auth);
      if (!me || !['admin', 'superadmin'].includes(me.role)) {
        return Response.json({ error: 'Organizer access required' }, { status: 403 });
      }
      const { rows } = await db().query(
        `SELECT id, title, draw_date, winning_number, winner_name, details, prize_label, event_id, is_published, published_by, published_at
         FROM draw_results ORDER BY (published_by = 'system-rotation') ASC, draw_date DESC, published_at DESC LIMIT 300`
      );
      return Response.json({ results: rows }, { headers: { 'Cache-Control': 'private, no-store' } });
    }

    const [{ rows: custom }, { rows: pool }] = await Promise.all([
      db().query(
        `SELECT id, title, draw_date, winning_number, winner_name, details, prize_label, published_at
         FROM draw_results
         WHERE is_published = true AND published_by <> 'system-rotation'
         ORDER BY draw_date DESC, published_at DESC LIMIT 100`
      ),
      db().query(
        `SELECT id, title, draw_date, winning_number, winner_name, details, prize_label, published_at
         FROM draw_results
         WHERE is_published = true AND published_by = 'system-rotation'
         ORDER BY id ASC`
      ),
    ]);

    const rotated = getDailyRotated(pool, 10);
    return Response.json({ results: [...custom, ...rotated] });
  } catch (e) {
    console.error('Results unavailable', e);
    return Response.json({ error: 'Results are currently unavailable.' }, { status: 503 });
  }
}

export async function POST(request) {
  try {
    const me = await identity(auth);
    if (!me || !['admin', 'superadmin'].includes(me.role)) {
      return Response.json({ error: 'Organizer access required' }, { status: 403 });
    }
    const body = await request.json();
    const title = String(body.title || '').trim();
    const date = String(body.date || '');
    const number = String(body.number || '').trim().toUpperCase();
    const winnerName = String(body.winnerName || '').trim().slice(0, 100);
    const details = String(body.details || '').trim();
    const prizeLabel = String(body.prizeLabel || '').trim().slice(0, 100);
    const eventId = typeof body.eventId === 'string' && uuidRe.test(body.eventId) ? body.eventId : null;
    const isPublished = body.isPublished !== false;

    if (
      title.length < 2 || title.length > 120 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      number.length < 1 || number.length > 80 ||
      details.length > 2000
    ) {
      return Response.json({ error: 'Enter valid result details.' }, { status: 400 });
    }

    const { rows } = await db().query(
      `INSERT INTO draw_results (title, draw_date, winning_number, winner_name, details, prize_label, event_id, is_published, published_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
      [title, date, number, winnerName, details, prizeLabel, eventId, isPublished, me.user.id]
    );
    return Response.json({ id: rows[0].id }, { status: 201 });
  } catch (e) {
    console.error('Result publish failed', e);
    return Response.json({ error: 'Unable to publish result.' }, { status: 500 });
  }
}
