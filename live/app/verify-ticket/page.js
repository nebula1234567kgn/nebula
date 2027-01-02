'use client';

import { Suspense, useEffect, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  downloadTicketPng,
  downloadTicketPdf,
  downloadCertificatePng,
  downloadCertificatePdf,
} from '../../lib/download-ticket';

function VerifyTicketContent() {
  const searchParams = useSearchParams();
  const code = (searchParams.get('code') || '').trim().toUpperCase();
  const ref = (searchParams.get('ref') || '').trim();
  const [ticket, setTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!code) {
      setError('No ticket code found in QR link.');
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    const qs = new URLSearchParams({ code });
    if (ref) qs.set('ref', ref);
    fetch(`/api/verify-ticket?${qs.toString()}`, { signal: controller.signal, cache: 'no-store' })
      .then(async res => {
        const data = await res.json();
        if (!res.ok) throw Error(data.error || 'Ticket not found.');
        setTicket(data.ticket);
      })
      .catch(err => {
        if (err.name !== 'AbortError') setError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [code, ref]);

  const ticketOpts = ticket
    ? {
        codes: [ticket.ticket_code],
        collectionName: ticket.collection_name || 'Kerala Lottery',
        name: ticket.holder_name || '',
        mobile: ticket.phone || ticket.phone_masked || '',
        location: ticket.location || '',
        amount: (Number(ticket.amount_paise || 0) / 100).toFixed(2),
        reference: ticket.verification_code || '',
        status: ticket.won
          ? 'WINNER'
          : ticket.result_expired
          ? 'EXPIRED'
          : ticket.payment_status === 'paid'
          ? 'PAYMENT VERIFIED'
          : ticket.payment_submitted
          ? 'PAYMENT SUBMITTED'
          : ticket.payment_status.toUpperCase(),
        bookingId: ticket.booking_id || '',
        dateText: ticket.booked_at,
      }
    : null;

  const certOpts = ticket?.won
    ? {
        winnerName: ticket.result.winner_name || ticket.holder_name || 'Winner',
        mobile: ticket.phone || ticket.phone_masked || '',
        ticketCode: ticket.ticket_code,
        winningAmount: ticket.result.prize_label || 'Prize Confirmed',
        drawDate: ticket.result.draw_date,
        collectionName: ticket.result.title || ticket.collection_name || 'Kerala Lottery',
        bookingId: ticket.booking_id || '',
      }
    : null;

  return (
    <main className="section-wrap" style={{ paddingBlock: '48px', maxWidth: '760px', marginInline: 'auto' }}>
      <div className="dash-box">
        <div className="dash-auth-brand" style={{ marginBottom: '16px' }}>
          <img src="https://keralakinglottery.online/assets/uploads/1768986864_kerala%20lottery.png" alt="" />
          <span>
            KERALA LOTTERY<small>QR TICKET &amp; WINNER VERIFICATION</small>
          </span>
        </div>

        {loading && <p role="status">Verifying scanned ticket…</p>}
        {!loading && error && (
          <>
            <p className="dash-error" role="alert">{error}</p>
            <Link href="/results" className="button button-dark">Check Result by Mobile Number →</Link>
          </>
        )}

        {!loading && ticket && (
          <>
            {ticket.won && (
              <article className="winner-congrats-banner" style={{ marginBottom: '18px' }}>
                <div className="winner-congrats-confetti" aria-hidden="true" />
                <div className="winner-congrats-top">
                  <span className="winner-congrats-badge">★ CONGRATS · WINNER</span>
                  <span className="winner-congrats-draw">{ticket.result.title}</span>
                </div>
                <div className="winner-congrats-hero">
                  <div className="winner-trophy" aria-hidden="true">🏆</div>
                  <div>
                    <p className="winner-congrats-kicker">VERIFIED WINNER CERTIFICATE READY</p>
                    <h1 className="winner-congrats-title">Congratulations, {certOpts.winnerName}!</h1>
                    <p className="winner-congrats-prize">{certOpts.winningAmount}</p>
                  </div>
                </div>
                <dl className="winner-congrats-grid">
                  <div><dt>FULL NAME</dt><dd>{certOpts.winnerName}</dd></div>
                  <div><dt>MOBILE</dt><dd>{ticket.phone_masked || ticket.phone}</dd></div>
                  <div><dt>TICKET NUMBER</dt><dd className="winner-ticket-code">{ticket.ticket_code}</dd></div>
                </dl>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginTop: '12px', position: 'relative', zIndex: 1 }}>
                  <button type="button" className="winner-congrats-link" onClick={() => downloadCertificatePdf(certOpts)}>
                    ↓ Download Certificate (PDF)
                  </button>
                  <button type="button" className="winner-congrats-link" onClick={() => downloadCertificatePng(certOpts)}>
                    ↓ Download Certificate (PNG)
                  </button>
                </div>
              </article>
            )}

            <div style={{ border: '1px solid #d5e2da', borderRadius: '14px', padding: '18px', background: '#f8fbf9', marginBottom: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <strong style={{ fontSize: '22px', fontFamily: '"Courier New", monospace', color: '#075239' }}>
                  {ticket.ticket_code}
                </strong>
                <span className="dash-badge" style={ticket.disabled || ticket.payment_status === 'disabled' ? { background: '#b42318', color: '#fff' } : undefined}>
                  {ticket.disabled || ticket.payment_status === 'disabled'
                    ? '⊘ DISABLED'
                    : ticket.won
                    ? '★ WINNER'
                    : ticket.result_expired
                    ? 'EXPIRED'
                    : ticket.pending_announcement
                    ? 'PENDING 2 PM IST'
                    : ticket.payment_status.toUpperCase()}
                </span>
              </div>
              <dl style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '10px 14px', margin: '14px 0 0', fontSize: '14px' }}>
                <div><dt style={{ fontSize: '11px', color: '#5b6c61', fontWeight: 700 }}>NAME</dt><dd style={{ margin: 0, fontWeight: 700 }}>{ticket.holder_name}</dd></div>
                <div><dt style={{ fontSize: '11px', color: '#5b6c61', fontWeight: 700 }}>COLLECTION</dt><dd style={{ margin: 0 }}>{ticket.collection_name}</dd></div>
                <div><dt style={{ fontSize: '11px', color: '#5b6c61', fontWeight: 700 }}>AMOUNT</dt><dd style={{ margin: 0, fontWeight: 700 }}>₹{(Number(ticket.amount_paise || 0) / 100).toFixed(2)}</dd></div>
                <div><dt style={{ fontSize: '11px', color: '#5b6c61', fontWeight: 700 }}>BOOKED</dt><dd style={{ margin: 0 }}>{new Date(ticket.booked_at).toLocaleDateString('en-IN')}</dd></div>
              </dl>
              {!ticket.won && (
                <p style={{ marginTop: '12px', fontSize: '13px', color: '#4f5d50' }}>
                  {ticket.disabled || ticket.payment_status === 'disabled'
                    ? `This ticket has been disabled by admin${ticket.disabled_reason ? `: ${ticket.disabled_reason}` : '.'}`
                    : ticket.result_expired
                    ? 'Expired — results older than 7 days are automatically removed.'
                    : ticket.pending_announcement
                    ? 'Results are announced at 2:00 PM IST. Please scan again after 2:00 PM IST.'
                    : ticket.payment_status === 'paid'
                    ? 'Ticket verified & active. No winning match announced for this ticket.'
                    : ticket.payment_submitted
                    ? 'Payment submitted · awaiting staff verification.'
                    : 'Pending payment confirmation.'}
                </p>
              )}
            </div>

            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '16px' }}>
              <button type="button" className="button button-dark" onClick={() => downloadTicketPdf(ticketOpts)}>
                ↓ Download Ticket (PDF)
              </button>
              <button type="button" className="button button-dark" onClick={() => downloadTicketPng(ticketOpts)}>
                ↓ Download Ticket (PNG)
              </button>
            </div>
            <Link href="/results" className="dash-plain">← Check another ticket by mobile number</Link>
          </>
        )}
      </div>
    </main>
  );
}

export default function VerifyTicketPage() {
  return (
    <Suspense fallback={<main className="section-wrap" style={{ paddingBlock: '64px', textAlign: 'center' }}>Loading…</main>}>
      <VerifyTicketContent />
    </Suspense>
  );
}
