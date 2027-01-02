import { timingSafeEqual } from 'node:crypto';
import { db } from '../../../../lib/db';
export const dynamic = 'force-dynamic';
export async function GET(request) {
  const secret=process.env.RESERVATION_CRON_SECRET || process.env.CRON_SECRET;
  if (!secret || secret.length < 32) return Response.json({error:'Expiry scheduler is not configured.'},{status:503});
  const supplied=request.headers.get('authorization') || '';
  const expected=Buffer.from(`Bearer ${secret}`); const actual=Buffer.from(supplied);
  if (actual.length!==expected.length || !timingSafeEqual(actual,expected)) return Response.json({error:'Unauthorized'},{status:401});
  try {
    const result = await db().query('SELECT expire_unpaid_reservations() AS expired');
    const purged = await db().query('SELECT purge_old_draw_results() AS purged').catch(() => ({ rows: [{ purged: 0 }] }));
    return Response.json({ expired: result.rows[0].expired, purged_results: purged.rows[0].purged }, { headers: { 'Cache-Control': 'no-store' } });
  }
  catch(error){console.error('Reservation expiry failed',error);return Response.json({error:'Expiry unavailable'},{status:503});}
}
export const POST=GET;
