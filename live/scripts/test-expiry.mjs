import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import { createHmac } from 'node:crypto';
import vm from 'node:vm';
import assert from 'node:assert/strict';
const db = new PGlite();
await db.exec(`CREATE TABLE tickets(id uuid PRIMARY KEY, code text NOT NULL, event_id uuid, status text NOT NULL, reserved_until timestamptz);
CREATE TABLE events(id uuid PRIMARY KEY, active boolean NOT NULL, price_paise integer NOT NULL, starts_at timestamptz, name text DEFAULT 'Test draw', category text DEFAULT 'daily', venue text);
CREATE TABLE bookings(id uuid PRIMARY KEY DEFAULT gen_random_uuid(), ticket_id uuid NOT NULL, user_id text NOT NULL, student_name text NOT NULL, college text NOT NULL, phone text NOT NULL, email text NOT NULL, amount_paise integer NOT NULL, payment_status text NOT NULL DEFAULT 'pending', created_at timestamptz DEFAULT now(), pincode text, state text, city text, receipt_data bytea, receipt_type text, transaction_id text, coupon_code text, distributed_at timestamptz, redeemed_at timestamptz);
CREATE UNIQUE INDEX one_active_booking_per_ticket ON bookings(ticket_id) WHERE payment_status IN ('pending','paid');
CREATE TABLE audit_log(actor_id text NOT NULL, booking_id uuid, action text);
CREATE TABLE prize_tiers(event_id uuid, rank integer, label text, amount text);
INSERT INTO events(id,active,price_paise,starts_at) VALUES('00000000-0000-4000-8000-000000000099', true, 5000, NULL);
INSERT INTO tickets(id,code,event_id,status) VALUES('00000000-0000-4000-8000-000000000001','KL-123456','00000000-0000-4000-8000-000000000099','available'),('00000000-0000-4000-8000-000000000002','KL-654321','00000000-0000-4000-8000-000000000099','available');`);
await db.exec(await readFile('database/010_reservation_expiry.sql','utf8'));
await db.exec(await readFile('database/011_draw_cutoff.sql','utf8'));
await db.exec(await readFile('database/016_production_fixes.sql','utf8'));
const client={query:(...args)=>db.query(...args),release(){}};
const fakePool={query:(...args)=>db.query(...args),connect:async()=>client};
const context=vm.createContext({Request,Response,URL,Buffer,console,process:{env:{NODE_ENV:'production',PAYMENT_UPI_ID:'test@upi',PAYMENT_UPI_QR_URL:'https://example.com/qr.png'}}});
async function route(path, role='student') {
 const mod=new vm.SourceTextModule(await readFile(path,'utf8'),{context});
 await mod.link(async specifier=>specifier==='node:crypto'?new vm.SyntheticModule(['createHmac'],function(){this.setExport('createHmac',createHmac)},{context}):specifier.includes('/demo-inventory')?new vm.SyntheticModule(['demoTickets','demoCollections'],function(){this.setExport('demoTickets',[]);this.setExport('demoCollections',[])},{context}):specifier.includes('/auth')?new vm.SyntheticModule(['auth'],function(){this.setExport('auth',{})},{context}):new vm.SyntheticModule(['db','identity'],function(){this.setExport('db',()=>fakePool);this.setExport('identity',async()=>({user:{id:'user-1',email:'test@example.com'},role}))},{context}));
 await mod.evaluate();return mod.namespace;
}
const book=await route('app/api/bookings/route.js'), upload=await route('app/api/payment-receipts/route.js'), verify=await route('app/api/verify/route.js','admin'), collections=await route('app/api/collections/route.js');
const post=value=>new Request('http://localhost/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(value)});
let response=await book.POST(post({}));assert.equal(response.status,400);
response=await upload.POST(post({}));assert.equal(response.status,410);
await db.exec(`UPDATE tickets SET status='reserved',reserved_until=clock_timestamp()-interval '1 second';
INSERT INTO bookings(ticket_id,user_id,student_name,college,phone,email,amount_paise)
 SELECT id,'user-1','Test User','','9876543210','test@example.com',5000 FROM tickets;
UPDATE bookings SET receipt_data=decode('25504446','hex'),receipt_type='application/pdf' WHERE ticket_id='00000000-0000-4000-8000-000000000002';
UPDATE tickets SET reserved_until=NULL WHERE code='KL-654321';`);
response=await verify.POST(post({code:'KL-123456'}));assert.equal(response.status,404);
let current=await db.query("SELECT t.status,b.payment_status,b.expired_at,b.receipt_type FROM tickets t JOIN bookings b ON b.ticket_id=t.id ORDER BY t.code");
assert.equal(current.rows[0].status,'available');assert.equal(current.rows[0].payment_status,'cancelled');assert(current.rows[0].expired_at);
assert.equal(current.rows[1].status,'reserved');assert.equal(current.rows[1].payment_status,'pending');assert.equal(current.rows[1].receipt_type,'application/pdf');
await db.exec(`INSERT INTO events(id,active,price_paise,starts_at) VALUES('00000000-0000-4000-8000-000000000098',true,5000,clock_timestamp()-interval '1 minute');
INSERT INTO tickets(id,code,event_id,status,reserved_until) VALUES('00000000-0000-4000-8000-000000000003','KL-333333','00000000-0000-4000-8000-000000000098','reserved',clock_timestamp()+interval '10 minutes');
INSERT INTO bookings(ticket_id,user_id,student_name,college,phone,email,amount_paise)
 VALUES('00000000-0000-4000-8000-000000000003','user-1','Test User','','9876543210','test@example.com',5000);`);
response=await verify.POST(post({code:'KL-333333'}));assert.equal(response.status,404);
current=await db.query("SELECT status FROM tickets WHERE code='KL-333333'");assert.equal(current.rows[0].status,'available');
response=await collections.GET();const publicCollections=await response.json();assert(!publicCollections.collections.some(e=>e.id==='00000000-0000-4000-8000-000000000098'));
console.log('Historical reservation expiry, receipt preservation and draw cutoff passed.');await db.close();
