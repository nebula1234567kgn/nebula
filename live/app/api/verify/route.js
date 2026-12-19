import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';
export async function POST(request) {
 try {
  const me=await identity(auth);
  if(!me) return Response.json({error:'Sign in required'},{status:401});
  if(!['admin','superadmin'].includes(me.role)) return Response.json({error:'Access denied'},{status:403});
  const {code}=await request.json();
  if(typeof code!=='string'||!code.trim()||code.length>100) return Response.json({error:'Invalid code'},{status:400});
  await db().query('SELECT expire_unpaid_reservations()');
  const {rows}=await db().query(`SELECT b.id,b.student_name,b.payment_status,b.distributed_at,b.redeemed_at,t.code
    FROM bookings b JOIN tickets t ON t.id=b.ticket_id
    WHERE b.coupon_code=$1 OR (t.code=$1 AND b.payment_status IN ('paid','pending')) ORDER BY b.created_at DESC LIMIT 1`,[code.trim()]);
  if(!rows.length) return Response.json({error:'Pass not found'},{status:404});
  return Response.json({booking:rows[0]});
 } catch(e){console.error('Verification failed',e);return Response.json({error:'Unable to verify pass'},{status:500})}
}
