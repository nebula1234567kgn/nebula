import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';

export const dynamic = 'force-dynamic';

export async function GET(request) {
  try {
    const me = await identity(auth);
    if (!me) return Response.json({ error: 'Sign in required' }, { status: 401 });
    const view = new URL(request.url).searchParams.get('view') || 'student';
    if (!['student', 'admin', 'superadmin'].includes(view)) {
      return Response.json({ error: 'Invalid dashboard' }, { status: 400 });
    }
    if (
      (view === 'admin' && !['admin', 'superadmin'].includes(me.role)) ||
      (view === 'superadmin' && me.role !== 'superadmin')
    ) {
      return Response.json({ error: 'Access denied' }, { status: 403 });
    }
    await db().query('SELECT expire_unpaid_reservations()');
    await db().query('SELECT purge_old_draw_results()').catch(() => {});

    const columns = `b.id,b.student_name,b.college,b.city,b.state,b.pincode,b.phone,b.receipt_type,b.transaction_id,b.ocr_detected_utr,b.ocr_detected_amount,b.ocr_detected_app,b.ocr_status,b.ocr_score,b.ocr_notes,b.disabled_at,b.disabled_by,b.disabled_reason,b.expired_at,CASE WHEN t.reserved_until IS NULL THEN NULL ELSE LEAST(t.reserved_until,COALESCE(e.starts_at,'infinity'::timestamptz)) END AS reserved_until,b.email,b.amount_paise,b.payment_status,b.coupon_code,b.printed_at,b.distributed_at,b.redeemed_at,b.created_at,t.code,e.name AS event_name,p.reference AS payment_reference,(b.payment_status='paid' AND b.disabled_at IS NULL AND dr.id IS NOT NULL) AS won,dr.id AS result_id,dr.title AS result_title,dr.prize_label AS result_prize_label`;
    const adminColumns =
      view === 'student'
        ? ''
        : `,b.user_id,e.starts_at AS draw_at,p.confirmed_at AS payment_confirmed_at,p.confirmed_by AS payment_confirmed_by,EXISTS(SELECT 1 FROM audit_log a WHERE a.booking_id=b.id AND a.action='booked_age_declared') AS age_declared`;
    const joinResults = `LEFT JOIN LATERAL (SELECT id,title,prize_label FROM draw_results WHERE is_published=true AND published_by<>'system-rotation' AND upper(winning_number)=upper(t.code) AND draw_date >= (CURRENT_DATE - 7) AND ((draw_date::timestamp + interval '14 hours') AT TIME ZONE 'Asia/Kolkata') <= clock_timestamp() ORDER BY draw_date DESC,published_at DESC LIMIT 1) dr ON true`;

    const result =
      view === 'student'
        ? await db().query(
            `SELECT ${columns} FROM bookings b JOIN tickets t ON t.id=b.ticket_id JOIN events e ON e.id=t.event_id LEFT JOIN payment_records p ON p.booking_id=b.id ${joinResults} WHERE b.user_id=$1 ORDER BY b.created_at DESC LIMIT 200`,
            [me.user.id]
          )
        : await db().query(
            `SELECT ${columns}${adminColumns} FROM bookings b JOIN tickets t ON t.id=b.ticket_id JOIN events e ON e.id=t.event_id LEFT JOIN payment_records p ON p.booking_id=b.id ${joinResults} ORDER BY b.created_at DESC LIMIT 200`
          );

    let totals = null;
    if (view !== 'student') {
      const { rows } = await db().query(`
        SELECT
          (SELECT count(*) FROM tickets)::int total,
          (SELECT count(*) FROM tickets t JOIN events e ON e.id=t.event_id WHERE t.status='available' AND e.active=true AND (e.starts_at IS NULL OR e.starts_at > clock_timestamp()))::int available,
          (SELECT count(*) FROM bookings WHERE payment_status='pending')::int pending,
          (SELECT count(*) FROM bookings WHERE payment_status='pending' AND receipt_data IS NOT NULL)::int awaiting_review,
          (SELECT count(*) FROM bookings WHERE expired_at IS NOT NULL)::int expired,
          (SELECT count(*) FROM bookings WHERE payment_status='disabled')::int disabled,
          (SELECT count(*) FROM bookings WHERE payment_status='paid')::int paid,
          (SELECT COALESCE(sum(amount_paise),0) FROM bookings WHERE payment_status='paid')::bigint revenue_paise,
          (SELECT count(*) FROM bookings WHERE distributed_at IS NOT NULL)::int distributed,
          (SELECT count(*) FROM bookings WHERE redeemed_at IS NOT NULL)::int redeemed
      `);
      totals = rows[0];
    }
    return Response.json(
      { user: { name: me.user.name, email: me.user.email }, role: me.role, bookings: result.rows, totals },
      { headers: { 'Cache-Control': 'private, no-store' } }
    );
  } catch (e) {
    console.error('Dashboard error', e);
    return Response.json({ error: 'Dashboard unavailable. Check server configuration.' }, { status: 503 });
  }
}
