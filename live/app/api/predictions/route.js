import {auth} from '../../../lib/auth';
import {db,identity} from '../../../lib/db';
export const dynamic='force-dynamic';
export async function GET(request){
 try{
  const eventId=new URL(request.url).searchParams.get('event');
  if(!eventId||eventId.length>100)return Response.json({error:'Choose a collection.'},{status:400});
  const {rows}=await db().query(`SELECT p.choice,count(*)::int AS votes FROM community_predictions p JOIN events e ON e.id=p.event_id WHERE e.id::text=$1 AND e.active=true GROUP BY p.choice ORDER BY votes DESC,p.choice`,[eventId]);
  return Response.json({counts:rows});
 }catch(e){console.error('Prediction summary failed',e);return Response.json({error:'Community choices are unavailable.'},{status:503})}
}
export async function POST(request){
 try{
  const me=await identity(auth);if(!me)return Response.json({error:'Sign in before saving a choice.'},{status:401});
  const {eventId,choice}=await request.json();
  if(typeof eventId!=='string'||eventId.length>100||typeof choice!=='string'||!/^\d{2}$/.test(choice))return Response.json({error:'Choose a collection and a two-digit number.'},{status:400});
  const result=await db().query(`INSERT INTO community_predictions(event_id,user_id,choice) SELECT id,$2,$3 FROM events WHERE id::text=$1 AND active=true ON CONFLICT(event_id,user_id) DO UPDATE SET choice=EXCLUDED.choice,updated_at=now() RETURNING choice`,[eventId,me.user.id,choice]);
  if(!result.rows.length)return Response.json({error:'This collection is not available.'},{status:404});
  return Response.json({ok:true});
 }catch(e){console.error('Prediction save failed',e);return Response.json({error:'Unable to save your choice.'},{status:500})}
}
