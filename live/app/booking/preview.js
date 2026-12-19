'use client';

import { useEffect, useRef, useState } from 'react';
import { demoCollections, demoTickets } from '../../lib/demo-inventory';

const draftKey = 'lottery-booking-demo-draft';
const legacyKey = 'lottery-booking-demo-v1';
const sampleCodes = new Set(demoTickets.filter(ticket => ticket.status === 'available').map(ticket => ticket.code));

function readDraft() {
  try {
    const value = JSON.parse(sessionStorage.getItem(draftKey) ?? sessionStorage.getItem(legacyKey) ?? '[]');
    return Array.isArray(value) ? [...new Set(value.filter(code => sampleCodes.has(code)))] : [];
  } catch {
    return [];
  }
}

function writeDraft(codes) {
  try { sessionStorage.setItem(draftKey, JSON.stringify(codes)); } catch {}
}

export default function BookingPreview() {
  const [collection, setCollection] = useState(demoCollections[0].id);
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState([]);
  const [saved, setSaved] = useState([]);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [signIn, setSignIn] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [account, setAccount] = useState(undefined);
  const [loadingAccount, setLoadingAccount] = useState(true);
  const [formError, setFormError] = useState('');
  const detailsDialog = useRef(null);
  useEffect(() => {
    const controller = new AbortController();
    setSelected(readDraft());
    fetch('/api/demo-bookings', { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (response.status === 401) {
          setAccount(null);
          return;
        }
        if (!response.ok) throw Error('Saved demo bookings are unavailable.');
        const { bookings, account } = await response.json();
        setAccount(account);
        const codes = bookings.flatMap(booking => booking.tickets.map(ticket => ticket.code));
        setSaved(current => [...new Set([...current, ...codes])]);
        setSelected(current => current.filter(code => !codes.includes(code)));
      }).catch(error => { if (!controller.signal.aborted) setMessage(error.message); })
      .finally(() => { if (!controller.signal.aborted) setLoadingAccount(false); });
    return () => controller.abort();
  }, []);
  const current = demoCollections.find(item => item.id === collection);
  const matches = demoTickets.filter(ticket => ticket.event_id === collection && ticket.code.includes(query.trim().toUpperCase()));
  const start = matches.length ? offset % matches.length : 0;
  const tickets = [...matches.slice(start), ...matches.slice(0, start)];

  function toggle(code) {
    const next = selected.includes(code) ? selected.filter(item => item !== code) : [...selected, code];
    if (next.length > 20 && next.length > selected.length) {
      setMessage('Choose up to 20 sample numbers at a time.');
      return;
    }
    setMessage('');
    setConfirmed(false);
    setSelected(next);
    writeDraft(next);
  }

  function openDetails() {
    if (selected.length > 20) {
      setMessage('Remove some numbers to save up to 20 at a time.');
      return;
    }
    setConfirmed(false);
    if (account === null) {
      setSignIn(true);
      setMessage('Sign in to continue with your selected numbers.');
      return;
    }
    if (!account) {
      setMessage('Your account could not be loaded. Reload the page and try again.');
      return;
    }
    setMessage('');
    setFormError('');
    detailsDialog.current.showModal();
  }

  async function save(event) {
    event.preventDefault();
    const form = event.currentTarget;
    const details = Object.fromEntries(new FormData(form));
    setBusy(true);
    setFormError('');
    try {
      const response = await fetch('/api/demo-bookings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codes: selected, details }),
      });
      const result = await response.json();
      if (response.status === 401) {
        setAccount(null);
        setSignIn(true);
        setMessage(result.error);
        detailsDialog.current.close();
        return;
      }
      if (!response.ok) throw Error(result.error);
      setSaved(current => [...new Set([...current, ...result.codes])]);
      setSelected([]);
      writeDraft([]);
      form.reset();
      detailsDialog.current.close();
      setConfirmed(true);
      setMessage(result.added ? 'Demo booking saved.' : 'These numbers are already saved.');
    } catch (error) {
      setFormError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return <main className="booking-page preview-booking">
    <div className="booking-strip">Sample draw · {current.name}</div>
    <section className="booking-banner">
      {current.prizes.length > 0 && <span aria-hidden="true">♛</span>}
      <h1>Booking demo</h1>
      <p>Choose sample ticket numbers and save a demo booking. No payment is collected, and demo bookings have no draw or prize eligibility.</p>
    </section>
    <section className="section-wrap demo-draw" aria-labelledby="demo-draw">
      <h2 id="demo-draw">Sample collections</h2>
      <div className="demo-collections" role="group" aria-label="Choose a sample collection">
        {demoCollections.map(item => <button type="button" key={item.id}
          aria-pressed={collection === item.id}
          onClick={() => { setCollection(item.id); setQuery(''); setOffset(0); }}>{item.name}</button>)}
      </div>
      <h3>{current.name} · sample draw details</h3>
      {current.prizes.length ? <table>
        <caption>Illustrative prize tiers</caption>
        <thead><tr><th scope="col">Prize tier</th><th scope="col">Sample amount</th></tr></thead>
        <tbody>{current.prizes.map(tier => <tr key={tier.rank}><th scope="row">{tier.label}</th><td>₹{tier.amount}</td></tr>)}</tbody>
      </table> : <p>No sample prize tiers are listed for this collection.</p>}
    </section>
    <section className="ticket-section section-wrap" aria-labelledby="demo-numbers">
      <div className="ticket-heading"><h2 id="demo-numbers">Pick your lucky numbers</h2></div>
      <div className="ticket-toolbar">
        <label>Find a sample number <input value={query} onChange={event => setQuery(event.target.value)} placeholder="Example: KL-103469" /></label>
      </div>
      <h3>{current.name} sample grid</h3>
      <div className="ticket-grid">
        {tickets.map(ticket => {
          const booked = saved.includes(ticket.code);
          const sold = ticket.status === 'sold';
          const picked = selected.includes(ticket.code);
          return <button type="button" key={ticket.code}
            className={'ticket-tile ' + (sold || booked ? 'sold' : picked ? 'selected' : '')}
            disabled={sold || booked || busy} aria-pressed={picked}
            onClick={() => toggle(ticket.code)}>
            <span className="code">{ticket.code}</span>
            {(sold || booked) && <span className="state">{sold ? 'Sold out' : 'Saved'}</span>}
          </button>;
        })}
      </div>
      {tickets.length === 0 && <p>No sample numbers match your search.</p>}
      <div className="ticket-extras">
        <button type="button" className="new-numbers" disabled={matches.length < 2}
          onClick={() => setOffset(value => value + 17)}>↻ Shuffle numbers</button>
        <form onSubmit={event => {
          event.preventDefault();
          const code = query.trim().toUpperCase();
          if (!sampleCodes.has(code) || saved.includes(code)) {
            setConfirmed(false);
            setMessage('Enter an available sample number.');
            return;
          }
          if (!selected.includes(code)) toggle(code);
        }}>
          <label className="sr-only" htmlFor="demo-add-number">Enter a sample number to add</label>
          <input id="demo-add-number" value={query}
            onChange={event => { setQuery(event.target.value); setOffset(0); }} placeholder="Enter a sample number…" />
          <button type="submit" disabled={!query.trim() || busy}>+ Add</button>
        </form>
      </div>
      {selected.length > 0 && <div className="demo-selection"><strong>Selected numbers</strong><ul>
        {selected.map(code => <li key={code}><button type="button" aria-label={'Remove ' + code}
          disabled={busy} onClick={() => toggle(code)}>{code} ×</button></li>)}
      </ul></div>}
      {message && <p role="status">{message} {confirmed && <a href="/status#demo-bookings">View demo bookings</a>}</p>}
    </section>
    <dialog ref={detailsDialog} className="checkout-dialog" aria-labelledby="demo-details-title"
      onCancel={event => { if (busy) event.preventDefault(); }}>
      <form className="booking-form" onSubmit={save} key={account?.email}>
        <p className="checkout-kicker">Demo booking</p>
        <h2 id="demo-details-title">Booking details</h2>
        <p>Enter your details to save your selected sample numbers.</p>
        <p className="checkout-codes">{selected.join(' · ')}</p>
        <label className="form-field"><span>Full name</span>
          <input name="name" autoComplete="name" defaultValue={account?.name ?? ''} minLength={2} maxLength={100} required /></label>
        <label className="form-field"><span>Email</span>
          <input name="email" type="email" autoComplete="email" value={account?.email ?? ''} readOnly /></label>
        <div className="form-row">
          <label className="form-field"><span>Mobile number</span>
            <input name="mobile" type="tel" inputMode="numeric" autoComplete="tel-national"
              pattern="[0-9]{10}" maxLength={10} placeholder="10 digits" required /></label>
          <label className="form-field"><span>Pincode</span>
            <input name="pincode" inputMode="numeric" autoComplete="postal-code"
              pattern="[0-9]{6}" maxLength={6} placeholder="6 digits" required /></label>
        </div>
        <div className="form-row">
          <label className="form-field"><span>State</span>
            <input name="state" autoComplete="address-level1" minLength={2} maxLength={80} required /></label>
          <label className="form-field"><span>City</span>
            <input name="city" autoComplete="address-level2" minLength={2} maxLength={80} required /></label>
        </div>
        {formError && <p className="dash-error" role="alert">{formError}</p>}
        <button type="submit" className="button checkout-primary" disabled={busy}>{busy ? 'Saving…' : 'Confirm demo booking'}</button>
        <button type="button" className="checkout-back" disabled={busy} onClick={() => detailsDialog.current.close()}>
          Back to numbers
        </button>
      </form>
    </dialog>
    <div className="booking-total"><div>
      <span><strong>{selected.length}</strong> selected <small>Demo booking · ₹0</small></span>
      {signIn ? <a className="booking-continue" href="/status?return=booking#dashboard">Sign in to save</a> :
        <button type="button" className="booking-continue" disabled={!selected.length || busy || loadingAccount} onClick={openDetails}>{loadingAccount ? 'Checking account…' : 'Save demo booking'}</button>}
    </div></div>
  </main>;
}
