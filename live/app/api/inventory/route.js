import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';
export async function POST(request) {
 try {
  const me=await identity(auth);
  if(!me || !['admin','superadmin'].includes(me.role)) return Response.json({error:'Organizer access required'},{status:403});
  const {eventId,count}=await request.json();
  if(typeof eventId!=='string'||!Number.isInteger(count)||count<1||count>500) return Response.json({error:'Enter a quantity between 1 and 500.'},{status:400});
  const event=await db().query('SELECT id FROM events WHERE id::text=$1 AND active=true',[eventId]);
  if(!event.rows.length) return Response.json({error:'Active event not found'},{status:404});
  const result=await db().query(`INSERT INTO tickets(code,event_id)
    SELECT code,$1 FROM (SELECT n,(ARRAY['KL','AB','A','B','K'])[(n%5)+1]||'-'||(100000+((n*7919+3469)%900000))::text AS code FROM generate_series(0,99999) n) candidates
    WHERE NOT EXISTS (SELECT 1 FROM tickets t WHERE t.code=candidates.code) ORDER BY n LIMIT $2 ON CONFLICT(code) DO NOTHING RETURNING code`,[eventId,count]);
  return Response.json({added:result.rowCount});
 } catch(e){console.error('Inventory update failed',e);return Response.json({error:'Unable to add passes'},{status:500})}
}
