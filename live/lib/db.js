import pg from 'pg';
const { Pool } = pg;
let pool;
export function db() { if (!process.env.DATABASE_URL) throw new Error('DATABASE_URL is missing'); return pool ||= new Pool({connectionString: process.env.DATABASE_URL}); }
export async function identity(auth) {
 const {data} = await auth.getSession(); if (!data?.user?.id) return null;
 const result = await db().query('SELECT role FROM app_roles WHERE user_id = $1',[data.user.id]);
 return {user:data.user, role:result.rows[0]?.role || 'student'};
}
