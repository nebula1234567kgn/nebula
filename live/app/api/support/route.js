import {auth} from '../../../lib/auth';
import {db,identity} from '../../../lib/db';
export async function POST(request){
 try{
  const me=await identity(auth);if(!me)return Response.json({error:'Please sign in to contact support.'},{status:401});
  const {message,name,phone}=await request.json();const text=String(message||'').trim(), contactName=String(name||'').trim(), contactPhone=String(phone||'').trim();
  if(text.length<10||text.length>2000||contactName.length<2||contactName.length>100||(contactPhone&&!/^[\d+() -]{8,18}$/.test(contactPhone)))return Response.json({error:'Enter a valid name, optional phone number, and message.'},{status:400});
  const recent=await db().query("SELECT count(*)::int AS count FROM support_messages WHERE user_id=$1 AND created_at>now()-interval '1 hour'",[me.user.id]);
  if(recent.rows[0].count>=5)return Response.json({error:'Message limit reached. Please try later.'},{status:429});
  await db().query('INSERT INTO support_messages(user_id,name,email,phone,message) VALUES($1,$2,$3,$4,$5)',[me.user.id,contactName,me.user.email||'',contactPhone||null,text]);
  return Response.json({ok:true});
 }catch(e){console.error('Support request failed',e);return Response.json({error:'Unable to submit your message.'},{status:500})}
}
export async function GET(){
 try{const me=await identity(auth);if(!me||!['admin','superadmin'].includes(me.role))return Response.json({error:'Organizer access required'},{status:403});const {rows}=await db().query('SELECT id,name,email,phone,message,created_at FROM support_messages ORDER BY created_at DESC LIMIT 100');return Response.json({messages:rows})}
 catch(e){console.error('Support listing failed',e);return Response.json({error:'Unable to load messages.'},{status:500})}
}
