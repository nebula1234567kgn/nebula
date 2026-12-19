import { createNeonAuth } from '@neon/auth/next/server';
let instance;
export function getAuth() {
  if (!process.env.NEON_AUTH_BASE_URL || !process.env.NEON_AUTH_COOKIE_SECRET) throw new Error('Neon Auth is not configured');
  return instance ||= createNeonAuth({ baseUrl: process.env.NEON_AUTH_BASE_URL, cookies: { secret: process.env.NEON_AUTH_COOKIE_SECRET } });
}
export const auth = { getSession: (...args) => getAuth().getSession(...args) };
