'use client';

import { useEffect, useState } from 'react';

const dateTime = new Intl.DateTimeFormat('en-IN', {
  dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata',
});

export default function DemoBookings({ view }) {
  const [rows, setRows] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/demo-bookings?view=' + view, { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        const result = await response.json();
        if (!response.ok) throw Error(result.error);
        setRows(result.bookings);
      }).catch(error => { if (!controller.signal.aborted) setError(error.message); });
    return () => controller.abort();
  }, [view]);

  return <section className="dash-box event-management" aria-labelledby="demo-bookings">
    <h3 id="demo-bookings">Demo bookings</h3>
    <p>Sample bookings only. No payments or real tickets.</p>
    {error && <p className="dash-error" role="alert">{error}</p>}
    {!rows && !error && <p role="status">Loading demo bookings…</p>}
    {rows?.length === 0 && <p>No demo bookings yet.</p>}
    {rows?.length > 0 && <ul>
      {rows.map(booking => <li key={booking.booking_id}>
        <time dateTime={booking.created_at}>{dateTime.format(new Date(booking.created_at))} IST</time>
        <dl className="demo-customer-details">
          {[
            ['Full name', booking.customer_name], ['Email', booking.customer_email],
            ['Mobile number', booking.mobile], ['Pincode', booking.pincode],
            ['State', booking.state], ['City', booking.city],
          ].map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value ?? 'Not provided'}</dd></div>)}
        </dl>
        <ul>{booking.tickets.map(ticket => <li key={ticket.code}>DEMO · {ticket.code} · {ticket.collection}</li>)}</ul>
      </li>)}
    </ul>}
    {view !== 'student' && rows?.length === 350 && <p>Showing the latest 350 demo bookings.</p>}
    {view === 'student' && <a href="/booking">Open booking demo →</a>}
  </section>;
}
