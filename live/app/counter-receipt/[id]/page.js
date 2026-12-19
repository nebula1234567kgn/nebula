import { notFound, redirect } from 'next/navigation';
import { auth } from '../../../lib/auth';
import { db, identity } from '../../../lib/db';
import PrintButton from '../../ticket/[id]/print-button';
import styles from '../../ticket/[id]/ticket.module.css';

export const dynamic = 'force-dynamic';
export const metadata = { title: 'Counter sales receipt', robots: { index: false, follow: false } };

export default async function CounterReceipt({ params }) {
  const staff = await identity(auth);
  if (!staff) redirect('/status');
  const { id } = await params;
  if (!['admin', 'superadmin'].includes(staff.role) ||
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) notFound();
  const { rows: [sale] } = await db().query('SELECT *, draw_date::text AS draw_day FROM counter_sales WHERE id=$1', [id]);
  if (!sale) notFound();
  const price = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(sale.amount_paise / 100);
  const confirmedAt = new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(sale.confirmed_at);

  return <main className={`${styles.page} ticket-print-page`}>
    <div className={styles.toolbar}><a href="/status">← Dashboard</a><PrintButton /></div>
    <div className={styles.intro}><h1>Counter sales receipt</h1></div>
    <article className={styles.ticket} aria-label="Counter sales receipt">
      <header className={styles.head}><strong>COUNTER SALES RECEIPT</strong><span className={styles.paid}>PAYMENT VERIFIED</span></header>
      <div className={styles.mainCopy}>
        <div className={styles.details}>
          <div><small>DRAW</small><strong>{sale.draw_name} · {sale.draw_number}</strong></div>
          <div><small>DRAW DATE</small><strong>{sale.draw_day}</strong></div>
          <div><small>PAPER TICKET REFERENCE</small><strong>{sale.paper_number}</strong></div>
          <div><small>AMOUNT PAID</small><strong>{price} · {sale.method.replaceAll('_', ' ')}</strong></div>
          <div><small>PAYMENT VERIFIED (IST)</small><strong>{confirmedAt}</strong></div>
          <div><small>RECEIPT ID</small><strong>{sale.id}</strong></div>
        </div>
      </div>
      <footer className={styles.foot}>SALES RECEIPT ONLY · KEEP THE ORIGINAL PAPER TICKET FOR PRIZE CLAIMS</footer>
    </article>
  </main>;
}
