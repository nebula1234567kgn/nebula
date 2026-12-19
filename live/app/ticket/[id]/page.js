import { notFound, redirect } from 'next/navigation';
import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';
import PrintButton from './print-button';
import styles from './ticket.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Past booking receipt | Kerala Lottery', robots: { index: false, follow: false } };

export default async function TicketPage({ params }) {
  const me = await identity(auth);
  if (!me) redirect('/status');
  const { id } = await params;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const result = await db().query(`SELECT b.id,b.user_id,b.student_name,b.amount_paise,b.payment_status,b.coupon_code,b.created_at,
    t.code,e.name AS collection_name,e.starts_at FROM bookings b JOIN tickets t ON t.id=b.ticket_id
    JOIN events e ON e.id=t.event_id WHERE b.id=$1`, [id]);
  const ticket = result.rows[0];
  if (!ticket || (ticket.user_id !== me.user.id && !['admin','superadmin'].includes(me.role)) || ticket.payment_status !== 'paid' || !ticket.coupon_code) notFound();
  const date = value => value ? new Intl.DateTimeFormat('en-IN', {day:'2-digit',month:'short',year:'numeric',timeZone:'Asia/Kolkata'}).format(new Date(value)) : 'To be announced';
  const price = new Intl.NumberFormat('en-IN', {style:'currency',currency:'INR'}).format(ticket.amount_paise/100);
  return <main className={`${styles.page} ticket-print-page`}>
    <div className={styles.toolbar}><a href="/status">← Back to dashboard</a><PrintButton /></div>
    <div className={styles.intro}><span>PAST PAYMENT RECORD</span><h1>Past booking receipt</h1><p>You can print or save this payment record.</p></div>
    <article className={styles.ticket} aria-label="Past booking receipt">
      <header className={styles.head}><div className={styles.brand}><span className={styles.seal}>✦</span><div><strong>KERALA LOTTERY</strong><small>PAST BOOKING RECEIPT</small></div></div><span className={styles.paid}>● PAYMENT VERIFIED</span></header>
      <div className={styles.main}><div className={styles.mainCopy}><span className={styles.kicker}>YOUR SELECTED NUMBER</span><h2>{ticket.code}</h2><p className={styles.collection}>{ticket.collection_name}</p><div className={styles.details}><div><small>BOOKED FOR</small><strong>{ticket.student_name}</strong></div><div><small>BOOKING DATE</small><strong>{date(ticket.created_at)}</strong></div><div><small>DRAW DATE</small><strong>{date(ticket.starts_at)}</strong></div><div><small>AMOUNT PAID</small><strong>{price}</strong></div></div></div><aside className={styles.stub}><strong>VERIFICATION CODE</strong><code>{ticket.coupon_code}</code></aside></div>
      <footer className={styles.foot}><span>PAYMENT RECORD ONLY · KEEP THE ORIGINAL PAPER TICKET</span><span>18+ · PLAY RESPONSIBLY</span></footer>
    </article>
    <p className={styles.note}>Prize claims require the original paper ticket.</p>
  </main>;
}
