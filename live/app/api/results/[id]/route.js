import {db} from '../../../../lib/db';
export const dynamic='force-dynamic';
export async function GET(request,{params}){
 try{
  const {id}=await params;
  const {rows}=await db().query('SELECT id,title,draw_date,winning_number,details,published_at FROM draw_results WHERE id::text=$1',[id]);
  return rows.length?Response.json({result:rows[0]}):Response.json({error:'Result not found.'},{status:404});
 }catch(e){console.error('Result unavailable',e);return Response.json({error:'Result is currently unavailable.'},{status:503})}
}
