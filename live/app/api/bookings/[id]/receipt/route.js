import { auth } from '../../../../../lib/auth';
import { db, identity } from '../../../../../lib/db';
export const dynamic = 'force-dynamic';
export async function GET(request, { params }) {
  try {
    const me = await identity(auth);
    if (!me) return new Response('Sign in required', { status: 401 });
    if (!['admin','superadmin'].includes(me.role)) return new Response('Access denied', { status: 403 });
    const { id } = await params;
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return new Response('Invalid booking ID', { status: 400 });
    const result = await db().query('SELECT receipt_data, receipt_type FROM bookings WHERE id::text=$1', [id]);
    const receipt = result.rows[0];
    if (!receipt?.receipt_data) return new Response('Receipt not found', { status: 404 });
    const extension = ({'image/jpeg':'jpg','image/png':'png','application/pdf':'pdf'})[receipt.receipt_type] || 'bin';
    return new Response(receipt.receipt_data, { headers: { 'Content-Type': 'application/octet-stream', 'Content-Disposition': `attachment; filename="payment-receipt.${extension}"`, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' } });
  } catch (error) { console.error('Receipt retrieval failed', error); return new Response('Receipt unavailable', { status: 503 }); }
}
