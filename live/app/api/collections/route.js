import { db,identity } from '../../../lib/db';
import { auth } from '../../../lib/auth';
export const dynamic='force-dynamic';
export async function GET(){
 try {
  const {rows}=await db().query(`SELECT e.id,e.name,e.category,e.price_paise,e.starts_at,e.venue,
    COALESCE((SELECT json_agg(json_build_object('rank',p.rank,'label',p.label,'amount',p.amount) ORDER BY p.rank) FROM prize_tiers p WHERE p.event_id=e.id),'[]'::json) AS prizes
    FROM events e WHERE e.active=true AND (e.starts_at IS NULL OR e.starts_at > clock_timestamp()) ORDER BY e.name`);
  return Response.json({collections:rows});
 } catch(e){console.error('Collections unavailable',e);return Response.json({error:'Collections are unavailable.'},{status:503})}
}
export async function POST(request){
 try {
  const me=await identity(auth);if(!me||!['admin','superadmin'].includes(me.role))return Response.json({error:'Organizer access required'},{status:403});
  const {eventId,rank,label,amount}=await request.json();
  if(typeof eventId!=='string'||!Number.isInteger(rank)||rank<1||rank>100||typeof label!=='string'||label.trim().length<1||label.length>100||typeof amount!=='string'||amount.trim().length<1||amount.length>100)return Response.json({error:'Enter valid prize details.'},{status:400});
  const event=await db().query('SELECT id FROM events WHERE id::text=$1',[eventId]);
  if(!event.rows.length)return Response.json({error:'Collection not found.'},{status:404});
  await db().query('INSERT INTO prize_tiers(event_id,rank,label,amount) VALUES($1,$2,$3,$4) ON CONFLICT(event_id,rank) DO UPDATE SET label=EXCLUDED.label,amount=EXCLUDED.amount',[eventId,rank,label.trim(),amount.trim()]);
  return Response.json({ok:true});
 }catch(e){console.error('Prize update failed',e);return Response.json({error:'Unable to save prize.'},{status:500})}
}
