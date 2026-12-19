import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';

const privateHeaders = { 'Cache-Control': 'private, no-store' };
const json = (body, status = 200) => Response.json(body, { status, headers: privateHeaders });

export async function GET() {
  try {
    const staff = await identity(auth);
    if (!staff || !['admin', 'superadmin'].includes(staff.role)) {
      return json({ error: 'Staff access required.' }, staff ? 403 : 401);
    }
    const { rows } = await db().query(
      `SELECT id, draw_name, draw_number, draw_date::text AS draw_date, paper_number, amount_paise, method, payment_reference, confirmed_at
       FROM counter_sales ORDER BY confirmed_at DESC, id DESC LIMIT 30`
    );
    return json({ sales: rows });
  } catch (error) {
    console.error('Counter register lookup failed', error);
    return json({ error: 'The sales register is unavailable.' }, 503);
  }
}

export async function POST(request) {
  try {
    const staff = await identity(auth);
    if (!staff || !['admin', 'superadmin'].includes(staff.role)) {
      return json({ error: 'Staff access required.' }, staff ? 403 : 401);
    }
    const body = await request.json().catch(() => null);
    const drawName = typeof body?.draw_name === 'string' ? body.draw_name.trim() : '';
    const drawNumber = typeof body?.draw_number === 'string' ? body.draw_number.trim() : '';
    const drawDate = typeof body?.draw_date === 'string' ? body.draw_date.trim() : '';
    const paperNumber = typeof body?.paper_number === 'string' ? body.paper_number.trim().toUpperCase() : '';
    const amountPaise = Number(body?.amount_paise);
    const method = typeof body?.method === 'string' ? body.method.trim() : '';
    const paymentReference = typeof body?.payment_reference === 'string' ? body.payment_reference.trim() : '';

    if (
      drawName.length < 2 || drawName.length > 100 ||
      drawNumber.length < 2 || drawNumber.length > 32 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(drawDate) ||
      !/^[A-Z]{1,4}-[0-9]{6}$/.test(paperNumber) ||
      !Number.isSafeInteger(amountPaise) || amountPaise <= 0 || amountPaise > 100000000 ||
      !['cash', 'demand_draft', 'cheque'].includes(method) ||
      paymentReference.length < 1 || paymentReference.length > 100
    ) {
      return json({ error: 'Enter valid counter sale details.' }, 400);
    }

    const { rows: [sale] } = await db().query(
      `INSERT INTO counter_sales (draw_name, draw_number, draw_date, paper_number, amount_paise, method, payment_reference, confirmed_by)
       VALUES ($1, $2, $3::date, $4, $5, $6, $7, $8)
       RETURNING id, draw_name, draw_number, draw_date::text AS draw_date, paper_number, amount_paise, method, payment_reference, confirmed_at`,
      [drawName, drawNumber, drawDate, paperNumber, amountPaise, method, paymentReference, staff.user.id]
    );

    return json({ sale }, 201);
  } catch (error) {
    if (error?.code === '23505') {
      return json({ error: 'This paper ticket number is already recorded for this draw.' }, 409);
    }
    console.error('Counter sale recording failed', error);
    return json({ error: 'Unable to record counter sale.' }, 500);
  }
}
