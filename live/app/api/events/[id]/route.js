import {auth} from '../../../../lib/auth';
import {db,identity} from '../../../../lib/db';
export async function PATCH(request,{params}) {
 try {
  const me=await identity(auth);
  if(!me||!['admin','superadmin'].includes(me.role)) return Response.json({error:'Organizer access required'},{status:403});
  const {id}=await params;
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) return Response.json({error:'Invalid event ID'},{status:400});
  const body=await request.json();
  let result;
  if (typeof body.active==='boolean') {
   result=await db().query('UPDATE events SET active=$1 WHERE id::text=$2 RETURNING id',[body.active,id]);
  } else {
   const name=typeof body.name==='string'?body.name.trim():'';
   const category=typeof body.category==='string'?body.category.trim():'';
   const venue=typeof body.venue==='string'?body.venue.trim():'';
   const price=body.price_paise, startsAt=body.starts_at||null;
   if(name.length<2||name.length>100||category.length<2||category.length>50||venue.length>150||!Number.isSafeInteger(price)||price<0||price>100000000||(startsAt&&(typeof startsAt!=='string'||!Number.isFinite(Date.parse(startsAt))))) return Response.json({error:'Enter valid collection details.'},{status:400});
   result=await db().query('UPDATE events SET name=$1,category=$2,venue=$3,price_paise=$4,starts_at=$5 WHERE id::text=$6 RETURNING id',[name,category,venue,price,startsAt,id]);
  }
  if(!result.rows.length) return Response.json({error:'Event not found'},{status:404});
  return Response.json({ok:true});
 }catch(e){console.error('Event status update failed',e);return Response.json({error:'Unable to update event'},{status:500})}
}
