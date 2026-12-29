import { db } from '../../../lib/db';

export const dynamic = 'force-dynamic';
const privateHeaders = { 'Cache-Control': 'no-store' };
const json = (body, status = 200) => Response.json(body, { status, headers: privateHeaders });

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const phone = (url.searchParams.get('phone') || '').trim();
    if (!/^[0-9]{10}$/.test(phone)) {
      return json({ error: 'Enter a valid 10-digit mobile number.' }, 400);
    }

    await db().query('SELECT expire_unpaid_reservations()');

    const { rows: tickets } = await db().query(
      `SELECT
         t.code AS ticket_code,
         e.name AS collection_name,
         e.starts_at AS draw_at,
         b.amount_paise,
         b.payment_status,
         b.expired_at,
         (b.receipt_type IS NOT NULL OR b.transaction_id IS NOT NULL) AS payment_submitted,
         b.created_at AS booked_at,
         r.id AS result_id,
         r.title AS result_title,
         r.draw_date AS result_date,
         r.winning_number AS result_winning_number,
         r.prize_label AS result_prize_label,
         r.winner_name AS result_winner_name
       FROM bookings b
       JOIN tickets t ON t.id = b.ticket_id
       JOIN events e ON e.id = t.event_id
       LEFT JOIN LATERAL (
         SELECT id, title, draw_date, winning_number, prize_label, winner_name
         FROM draw_results dr
         WHERE dr.is_published = true
           AND upper(dr.winning_number) = upper(t.code)
         ORDER BY dr.draw_date DESC, dr.published_at DESC
         LIMIT 1
       ) r ON true
       WHERE b.phone = $1
       ORDER BY b.created_at DESC, b.id DESC
       LIMIT 50`,
      [phone]
    );

    const results = tickets.map(row => {
      const status = row.expired_at ? 'expired' : row.payment_status;
      const won = Boolean(row.result_id) && status === 'paid';
      return {
        ticket_code: row.ticket_code,
        collection_name: row.collection_name,
        draw_at: row.draw_at,
        amount_paise: row.amount_paise,
        payment_status: status,
        payment_submitted: row.payment_submitted,
        booked_at: row.booked_at,
        won,
        result: row.result_id
          ? {
              id: row.result_id,
              title: row.result_title,
              draw_date: row.result_date,
              winning_number: row.result_winning_number,
              prize_label: row.result_prize_label,
            }
          : null,
      };
    });

    return json({ phone, tickets: results });
  } catch (error) {
    console.error('Public result check failed', error);
    return json({ error: 'Result check service is currently unavailable.' }, 503);
  }
}
