import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';

async function authorized() {
 const me=await identity(auth);
 return me && ['admin','superadmin'].includes(me.role) ? me : null;
}
export async function GET() {
 try {
  if(!await authorized()) return Response.json({error:'Organizer access required'},{status:403});
  const {rows}=await db().query('SELECT id,name,category,price_paise,venue,starts_at,active FROM events ORDER BY name LIMIT 500');
  return Response.json({events:rows});
 } catch(e){console.error('Events error',e);return Response.json({error:'Unable to load events'},{status:500})}
}
export async function POST(request) {
 try {
  if(!await authorized()) return Response.json({error:'Organizer access required'},{status:403});
  const body=await request.json();
  const name=String(body.name||'').trim(), category=String(body.category||'').trim(), venue=String(body.venue||'').trim();
  const price=Number(body.price_paise);
  const startsAt=body.starts_at||null;
  if(name.length<2||name.length>100||category.length<2||category.length>50||venue.length>150||!Number.isSafeInteger(price)||price<0||price>100000000||(startsAt && (typeof startsAt!=='string'||!Number.isFinite(Date.parse(startsAt))))) return Response.json({error:'Enter valid event details.'},{status:400});
  const {rows}=await db().query('INSERT INTO events(name,category,venue,price_paise,starts_at) VALUES($1,$2,$3,$4,$5) RETURNING id',[name,category,venue,price,startsAt]);
  return Response.json({id:rows[0].id},{status:201});
 }catch(e){console.error('Event creation error',e);return Response.json({error:'Unable to create event'},{status:500})}
}
