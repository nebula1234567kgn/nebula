import { auth } from '../../../../lib/auth';
import { db, identity } from '../../../../lib/db';

export async function POST(request, { params }) {
  let client;
  try {
    const me = await identity(auth);
    if (!me) return Response.json({ error: 'Sign in required' }, { status: 401 });
    const isStaff = ['admin', 'superadmin'].includes(me.role);
    const { id } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      return Response.json({ error: 'Invalid booking ID' }, { status: 400 });
    }
    const body = await request.json();
    const { action, reference, reason } = body || {};
    if (!['paid', 'printed', 'distributed', 'redeemed', 'cancel', 'disable', 'enable'].includes(action)) {
      return Response.json({ error: 'Invalid action' }, { status: 400 });
    }
    if (!isStaff && action !== 'cancel') {
      return Response.json({ error: 'Access denied' }, { status: 403 });
    }
    if (action === 'paid' && (typeof reference !== 'string' || reference.trim().length < 1 || reference.trim().length > 150)) {
      return Response.json({ error: 'Enter an offline payment reference or receipt note.' }, { status: 400 });
    }

    await db().query('SELECT expire_unpaid_reservations()');
    client = await db().connect();
    await client.query('BEGIN');

    const { rows } = await client.query('SELECT * FROM bookings WHERE id=$1 FOR UPDATE', [id]);
    const b = rows[0];
    if (!b) {
      await client.query('ROLLBACK');
      return Response.json({ error: 'Booking not found' }, { status: 404 });
    }
    if (!isStaff && b.user_id !== me.user.id) {
      await client.query('ROLLBACK');
      return Response.json({ error: 'Access denied' }, { status: 403 });
    }
    if (!['paid', 'cancel', 'disable', 'enable'].includes(action) && b.payment_status !== 'paid') {
      await client.query('ROLLBACK');
      return Response.json({ error: 'Confirm payment first' }, { status: 409 });
    }
    if ((action === 'paid' && b.payment_status !== 'pending') || (action === 'redeemed' && b.redeemed_at)) {
      await client.query('ROLLBACK');
      return Response.json({ error: 'Action already completed or unavailable' }, { status: 409 });
    }
    if (action === 'cancel' && b.payment_status !== 'pending') {
      await client.query('ROLLBACK');
      return Response.json({ error: 'Only pending bookings can be cancelled' }, { status: 409 });
    }
    if (action === 'disable' && b.payment_status === 'disabled') {
      await client.query('ROLLBACK');
      return Response.json({ error: 'Ticket is already disabled.' }, { status: 409 });
    }
    if (action === 'enable' && b.payment_status !== 'disabled') {
      await client.query('ROLLBACK');
      return Response.json({ error: 'Only disabled tickets can be re-enabled.' }, { status: 409 });
    }

    if (action === 'paid') {
      if (!b.receipt_data || !b.transaction_id) {
        await client.query('ROLLBACK');
        return Response.json({ error: 'Both payment screenshot and Transaction / UTR ID are required before confirming.' }, { status: 409 });
      }
      if (reference.trim().toUpperCase() !== String(b.transaction_id).trim().toUpperCase()) {
        await client.query('ROLLBACK');
        return Response.json({ error: 'Transaction ID mismatch. Entered UTR does not match the customer submission.' }, { status: 409 });
      }
      const otherPaid = await client.query(
        `SELECT pr.booking_id FROM payment_records pr JOIN bookings ob ON ob.id=pr.booking_id
         WHERE upper(pr.reference)=upper($1) AND ob.user_id<>$2 AND ob.payment_status <> 'disabled' LIMIT 1`,
        [reference.trim(), b.user_id]
      );
      if (otherPaid.rows.length > 0) {
        await client.query('ROLLBACK');
        return Response.json({ error: 'Fraud check failed: this Transaction / UTR ID was already confirmed for another customer.' }, { status: 409 });
      }
    }

    if (action === 'cancel') {
      await client.query("UPDATE bookings SET payment_status='cancelled' WHERE id=$1", [id]);
      await client.query("UPDATE tickets SET status='available', reserved_until=NULL WHERE id=$1", [b.ticket_id]);
    } else if (action === 'disable') {
      const cleanReason = typeof reason === 'string' && reason.trim()
        ? reason.trim().slice(0, 240)
        : 'Disabled by admin (fake or invalid details / payment proof)';
      await client.query(
        `UPDATE bookings
         SET payment_status='disabled',
             disabled_at=clock_timestamp(),
             disabled_by=$2,
             disabled_reason=$3
         WHERE id=$1`,
        [id, me.user.id, cleanReason]
      );
      await client.query("UPDATE tickets SET status='available', reserved_until=NULL WHERE id=$1", [b.ticket_id]);
    } else if (action === 'enable') {
      const pr = await client.query('SELECT id FROM payment_records WHERE booking_id=$1 LIMIT 1', [id]);
      const nextStatus = pr.rows.length > 0 ? 'paid' : 'pending';
      await client.query(
        `UPDATE bookings
         SET payment_status=$2,
             disabled_at=NULL,
             disabled_by=NULL,
             disabled_reason=NULL
         WHERE id=$1`,
        [id, nextStatus]
      );
      if (nextStatus === 'paid') {
        await client.query("UPDATE tickets SET status='sold', reserved_until=NULL WHERE id=$1", [b.ticket_id]);
      } else {
        await client.query("UPDATE tickets SET status='reserved', reserved_until=clock_timestamp()+interval '15 minutes' WHERE id=$1", [b.ticket_id]);
      }
    } else if (action === 'paid') {
      await client.query(
        "INSERT INTO payment_records(booking_id,amount_paise,method,reference,confirmed_by) VALUES($1,$2,'offline',$3,$4)",
        [id, b.amount_paise, reference.trim().toUpperCase(), me.user.id]
      );
      await client.query(
        "UPDATE bookings SET payment_status='paid', coupon_code=COALESCE(coupon_code, encode(gen_random_bytes(12),'hex')) WHERE id=$1",
        [id]
      );
      await client.query("UPDATE tickets SET status='sold', reserved_until=NULL WHERE id=$1", [b.ticket_id]);
    } else {
      const field = { printed: 'printed_at', distributed: 'distributed_at', redeemed: 'redeemed_at' }[action];
      await client.query(`UPDATE bookings SET ${field}=COALESCE(${field},now()) WHERE id=$1`, [id]);
    }

    await client.query('INSERT INTO audit_log(actor_id,booking_id,action) VALUES ($1,$2,$3)', [me.user.id, id, action]);
    await client.query('COMMIT');
    return Response.json({ ok: true });
  } catch (e) {
    if (client) await client.query('ROLLBACK');
    console.error('Booking update failed', e);
    return Response.json({ error: 'Unable to update booking' }, { status: 500 });
  } finally {
    client?.release();
  }
}
