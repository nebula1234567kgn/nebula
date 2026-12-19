import {auth} from '../../../lib/auth';
import {db,identity} from '../../../lib/db';
export const dynamic='force-dynamic';
export async function GET(request){
 try{
  const me=await identity(auth);
  if(!me)return Response.json({error:'Sign in required.'},{status:401});
  if(!['admin','superadmin'].includes(me.role))return Response.json({error:'Admin access required.'},{status:403});
  const url=new URL(request.url), rawQuery=(url.searchParams.get('q')||'').trim(), pageText=url.searchParams.get('page')||'0';
  if(rawQuery.length>100||!/^\d{1,5}$/.test(pageText))return Response.json({error:'Invalid search or page.'},{status:400});
  const query=rawQuery.replace(/[\\%_]/g,'\\$&');
  const page=Number(pageText), pageSize=25;
  const {rows}=await db().query(`WITH matching_users AS (
   SELECT u.id,u.name,u.email,u."emailVerified",u."createdAt" FROM neon_auth."user" u
   WHERE ($1='' OR u.name ILIKE '%'||$1||'%' OR u.email ILIKE '%'||$1||'%' OR u.id::text ILIKE '%'||$1||'%'
      OR EXISTS(SELECT 1 FROM bookings sb WHERE sb.user_id=u.id::text AND (sb.phone ILIKE '%'||$1||'%' OR sb.student_name ILIKE '%'||$1||'%' OR sb.email ILIKE '%'||$1||'%')))
   ORDER BY u."createdAt" DESC,u.id DESC LIMIT $2 OFFSET $3
  ) SELECT u.id::text AS user_id,u.name,u.email,u."emailVerified" AS email_verified,u."createdAt" AS registered_at,
   COALESCE(r.role,'student') AS role, COALESCE(stats.booking_count,0)::int AS booking_count,
   COALESCE(stats.paid_count,0)::int AS paid_count,COALESCE(stats.paid_paise,0)::bigint AS paid_paise,stats.latest_booking_at,
   latest.phone,latest.city,latest.state,latest.pincode
   FROM matching_users u
   LEFT JOIN app_roles r ON r.user_id=u.id::text
   LEFT JOIN LATERAL (SELECT count(*)::int AS booking_count,count(*) FILTER (WHERE b.payment_status='paid')::int AS paid_count,
      COALESCE(sum(b.amount_paise) FILTER (WHERE b.payment_status='paid'),0)::bigint AS paid_paise,max(b.created_at) AS latest_booking_at
      FROM bookings b WHERE b.user_id=u.id::text) stats ON true
   LEFT JOIN LATERAL (SELECT b.phone,b.city,b.state,b.pincode FROM bookings b WHERE b.user_id=u.id::text ORDER BY b.created_at DESC,b.id DESC LIMIT 1) latest ON true
   ORDER BY u."createdAt" DESC,u.id DESC`,[query,pageSize+1,page*pageSize]);
  return Response.json({customers:rows.slice(0,pageSize),page,hasMore:rows.length>pageSize},{headers:{'Cache-Control':'private, no-store'}});
 }catch(error){console.error('Customer directory unavailable',error);return Response.json({error:'Customer directory unavailable. Check Neon Auth database access.'},{status:503});}
}
