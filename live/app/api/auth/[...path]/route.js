import { getAuth } from '../../../../lib/auth';
export const dynamic='force-dynamic';
async function handle(request, context) {
  if (!process.env.NEON_AUTH_BASE_URL || !process.env.NEON_AUTH_COOKIE_SECRET) return Response.json({error:'Sign-in service is not configured yet.'},{status:503});
  try { return await getAuth().handler()[request.method](request,context); }
  catch(error) { console.error('Auth service failed',error); return Response.json({error:'Sign-in service is unavailable.'},{status:503}); }
}
export const GET=handle, POST=handle, PUT=handle, DELETE=handle, PATCH=handle;
