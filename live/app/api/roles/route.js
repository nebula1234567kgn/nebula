import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';
export async function POST(request) {
 let client;
 try {
  const me=await identity(auth);
  if(!me || me.role!=='superadmin') return Response.json({error:'Super admin access required'},{status:403});
  const {userId,role}=await request.json();
  if(typeof userId!=='string'||userId.trim().length<1||userId.length>200||!['student','admin','superadmin'].includes(role)) return Response.json({error:'Invalid user ID or role'},{status:400});
  if(userId.trim()===me.user.id && role!=='superadmin') return Response.json({error:'You cannot remove your own super admin access.'},{status:409});
  client=await db().connect(); await client.query('BEGIN');
  // Serialize role changes and recheck the acting user's authority under the lock.
  await client.query('LOCK TABLE app_roles IN SHARE ROW EXCLUSIVE MODE');
  const actor=await client.query("SELECT role FROM app_roles WHERE user_id=$1",[me.user.id]);
  if(actor.rows[0]?.role!=='superadmin'){await client.query('ROLLBACK');return Response.json({error:'Super admin access required'},{status:403});}
  if(role==='student') await client.query('DELETE FROM app_roles WHERE user_id=$1',[userId.trim()]);
  else await client.query('INSERT INTO app_roles(user_id,role) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET role=EXCLUDED.role',[userId.trim(),role]);
  await client.query('INSERT INTO audit_log(actor_id,action) VALUES($1,$2)',[me.user.id,`role:${role}:${userId.trim()}`]);
  await client.query('COMMIT'); return Response.json({ok:true});
 }catch(e){if(client)await client.query('ROLLBACK');console.error('Role change failed',e);return Response.json({error:'Unable to update role'},{status:500})}finally{client?.release()}
}
