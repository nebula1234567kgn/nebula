import {auth} from '../../../lib/auth';
import {db,identity} from '../../../lib/db';
export const dynamic='force-dynamic';
export async function GET(request){
 try{
  const me=await identity(auth);
  if(!me)return Response.json({error:'Sign in required.'},{status:401});
  if(!['admin','superadmin'].includes(me.role))return Response.json({error:'Admin access required.'},{status:403});
  const url=new URL(request.url),userId=(url.searchParams.get('userId')||'').trim(),pageText=url.searchParams.get('page')||'0';
  if(!userId||userId.length>200||!/^\d{1,5}$/.test(pageText))return Response.json({error:'Invalid user or page.'},{status:400});
  const page=Number(pageText),pageSize=25;
  await db().query('SELECT expire_unpaid_reservations()');
  const {rows}=await db().query(`SELECT b.id,b.user_id,b.student_name,b.college,b.city,b.state,b.pincode,b.phone,b.email,
   b.amount_paise,b.payment_status,b.coupon_code,CASE WHEN t.reserved_until IS NULL THEN NULL ELSE LEAST(t.reserved_until,COALESCE(e.starts_at,'infinity'::timestamptz)) END AS reserved_until,b.receipt_type,b.transaction_id,b.expired_at,b.printed_at,b.distributed_at,b.redeemed_at,b.created_at,
   t.code,e.name AS event_name,e.starts_at AS draw_at,p.reference AS payment_reference,p.confirmed_at AS payment_confirmed_at,p.confirmed_by AS payment_confirmed_by,
   EXISTS(SELECT 1 FROM audit_log a WHERE a.booking_id=b.id AND a.action='booked_age_declared') AS age_declared
   FROM bookings b JOIN tickets t ON t.id=b.ticket_id JOIN events e ON e.id=t.event_id
   LEFT JOIN payment_records p ON p.booking_id=b.id WHERE b.user_id=$1 ORDER BY b.created_at DESC,b.id DESC LIMIT $2 OFFSET $3`,[userId,pageSize+1,page*pageSize]);
  return Response.json({bookings:rows.slice(0,pageSize),page,hasMore:rows.length>pageSize},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){console.error('Customer booking history unavailable',error);return Response.json({error:'Customer booking history unavailable.'},{status:503});}
}
