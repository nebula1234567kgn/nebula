import { db } from '../../../lib/db';

export const dynamic = 'force-dynamic';
const privateHeaders = { 'Cache-Control': 'no-store' };
const json = (body, status = 200) => Response.json(body, { status, headers: privateHeaders });

function getIstScheduleInfo() {
  const istNow = new Date(Date.now() + 330 * 60 * 1000);
  const istHour = istNow.getUTCHours();
  const isAfter2pmIst = istHour >= 14;
  return { todayIst: istNow.toISOString().slice(0, 10), isAfter2pmIst };
}

export async function GET(request) {
  try {
    const url = new URL(request.url);
    const code = (url.searchParams.get('code') || '').trim().toUpperCase();
    const ref = (url.searchParams.get('ref') || '').trim();
    if (!code || !/^[A-Z0-9-]{3,32}$/.test(code)) {
      return json({ error: 'Invalid ticket code.' }, 400);
    }

    await db().query('SELECT expire_unpaid_reservations()');
    await db().query('SELECT purge_old_draw_results()').catch(() => {});

    const { isAfter2pmIst } = getIstScheduleInfo();
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(ref);

    const { rows } = await db().query(
      `SELECT
         b.id AS booking_id,
         b.student_name AS holder_name,
         b.phone,
         b.city,
         b.state,
         b.pincode,
         b.amount_paise,
         b.payment_status,
         b.disabled_at,
         b.disabled_reason,
         b.coupon_code,
         b.transaction_id,
         b.expired_at,
         (b.receipt_type IS NOT NULL OR b.transaction_id IS NOT NULL) AS payment_submitted,
         b.created_at AS booked_at,
         t.code AS ticket_code,
         e.name AS collection_name,
         e.starts_at AS draw_at,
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
           AND dr.published_by <> 'system-rotation'
           AND upper(dr.winning_number) = upper(t.code)
           AND dr.draw_date >= (CURRENT_DATE - 7)
           AND ((dr.draw_date::timestamp + interval '14 hours') AT TIME ZONE 'Asia/Kolkata') <= clock_timestamp()
         ORDER BY dr.draw_date DESC, dr.published_at DESC
         LIMIT 1
       ) r ON true
       WHERE upper(t.code) = $1
         ${isUuid ? 'AND b.id = $2::uuid' : ''}
       ORDER BY b.created_at DESC, b.id DESC
       LIMIT 1`,
      isUuid ? [code, ref] : [code]
    );

    const row = rows[0];
    if (!row) {
      return json({ error: 'Ticket not found.' }, 404);
    }

    const isDisabled = row.payment_status === 'disabled' || Boolean(row.disabled_at);
    const status = isDisabled ? 'disabled' : row.expired_at ? 'expired' : row.payment_status;
    const won = !isDisabled && Boolean(row.result_id) && status === 'paid';
    const bookedOlderThanWeek = row.booked_at && (Date.now() - new Date(row.booked_at).getTime() > 7 * 86400 * 1000);
    const resultExpired = !isDisabled && status === 'paid' && !won && Boolean(bookedOlderThanWeek);
    const pendingAnnouncement = !isDisabled && status === 'paid' && !won && !resultExpired && !isAfter2pmIst;

    const rawPhone = String(row.phone || '');
    const maskedPhone = rawPhone.length >= 4 ? `••••••${rawPhone.slice(-4)}` : '';

    return json({
      ticket: {
        booking_id: row.booking_id,
        ticket_code: row.ticket_code,
        holder_name: row.holder_name || '',
        phone_masked: maskedPhone,
        phone: rawPhone,
        location: [row.city, row.state, row.pincode].filter(Boolean).join(', '),
        collection_name: row.collection_name,
        amount_paise: row.amount_paise,
        payment_status: status,
        disabled: isDisabled,
        disabled_reason: isDisabled ? (row.disabled_reason || 'Disabled by admin.') : null,
        payment_submitted: row.payment_submitted,
        verification_code: row.coupon_code || '',
        booked_at: row.booked_at,
        won,
        result_expired: resultExpired,
        pending_announcement: pendingAnnouncement,
        results_released_today: isAfter2pmIst,
        result: won
          ? {
              id: row.result_id,
              title: row.result_title,
              draw_date: row.result_date,
              winning_number: row.result_winning_number,
              prize_label: row.result_prize_label || '',
              winner_name: row.result_winner_name || row.holder_name || '',
            }
          : null,
      },
    });
  } catch (error) {
    console.error('QR ticket verification failed', error);
    return json({ error: 'Ticket verification is currently unavailable.' }, 503);
  }
}
