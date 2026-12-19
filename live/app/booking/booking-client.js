'use client';

import { useEffect, useRef, useState } from 'react';

const draftKey = 'lottery-booking-draft';

function readDraft() {
  try {
    const value = JSON.parse(sessionStorage.getItem(draftKey) ?? '[]');
    return Array.isArray(value) ? [...new Set(value.filter(code => typeof code === 'string'))] : [];
  } catch {
    return [];
  }
}

function writeDraft(codes) {
  try { sessionStorage.setItem(draftKey, JSON.stringify(codes)); } catch {}
}

export default function BookingClient() {
  const [collections, setCollections] = useState([]);
  const [allTickets, setAllTickets] = useState([]);
  const [collection, setCollection] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [query, setQuery] = useState('');
  const [offset, setOffset] = useState(0);
  const [selected, setSelected] = useState([]);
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

    Promise.all([
      fetch('/api/collections', { signal: controller.signal, cache: 'no-store' }).then(async r => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error || 'Collections are unavailable.');
        return d.collections || [];
      }),
      fetch('/api/tickets', { signal: controller.signal, cache: 'no-store' }).then(async r => {
        const d = await r.json();
        if (!r.ok) throw Error(d.error || 'Tickets are unavailable.');
        return d.tickets || [];
      }),
    ])
      .then(([cols, tix]) => {
        setCollections(cols);
        setAllTickets(tix);
        if (cols.length > 0) setCollection(cols[0].id);
        const availableSet = new Set(tix.filter(t => t.status === 'available').map(t => t.code));
        setSelected(curr => {
          const filtered = curr.filter(code => availableSet.has(code));
          writeDraft(filtered);
          return filtered;
        });
      })
      .catch(err => {
        if (!controller.signal.aborted) setLoadError(err.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    fetch('/api/bookings', { signal: controller.signal, cache: 'no-store' })
      .then(async response => {
        if (response.status === 401) {
          setAccount(null);
          return;
        }
        if (!response.ok) throw Error('Account check unavailable.');
        const data = await response.json();
        setAccount(data.account);
      })
      .catch(error => {
        if (!controller.signal.aborted) setMessage(error.message);
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoadingAccount(false);
      });

    return () => controller.abort();
  }, []);

  const current = collections.find(item => item.id === collection) || null;
  const matches = allTickets.filter(
    ticket => ticket.event_id === collection && ticket.code.includes(query.trim().toUpperCase())
  );
  const start = matches.length ? offset % matches.length : 0;
  const tickets = [...matches.slice(start), ...matches.slice(0, start)];
  const availableCodes = new Set(allTickets.filter(t => t.status === 'available').map(t => t.code));
  const selectedTotalPaise = selected.reduce((sum, code) => {
    const t = allTickets.find(item => item.code === code);
    return sum + (t ? Number(t.price_paise || 0) : 0);
  }, 0);

  function toggle(code) {
    const next = selected.includes(code) ? selected.filter(item => item !== code) : [...selected, code];
    if (next.length > 20 && next.length > selected.length) {
      setMessage('Choose up to 20 tickets at a time.');
      return;
    }
    setMessage('');
    setConfirmed(false);
    setSelected(next);
    writeDraft(next);
  }

  function openDetails() {
    if (selected.length > 20) {
      setMessage('Remove some numbers to reserve up to 20 at a time.');
      return;
    }
    setConfirmed(false);
    if (account === null) {
      setSignIn(true);
      setMessage('Sign in to continue with your selected tickets.');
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
    const fd = new FormData(form);
    const details = {
      name: fd.get('name'),
      email: fd.get('email'),
      mobile: fd.get('mobile'),
      pincode: fd.get('pincode'),
      state: fd.get('state'),
      city: fd.get('city'),
      ageDeclared: fd.get('ageDeclared') === 'on',
    };
    setBusy(true);
    setFormError('');
    try {
      const response = await fetch('/api/bookings', {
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
      const reservedSet = new Set(result.codes || selected);
      setAllTickets(curr =>
        curr.map(t => (reservedSet.has(t.code) ? { ...t, status: 'reserved' } : t))
      );
      setSelected([]);
      writeDraft([]);
      form.reset();
      detailsDialog.current.close();
      setConfirmed(true);
      setMessage('Tickets reserved for 15 minutes. View your booking in My Tickets.');
    } catch (error) {
      setFormError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="booking-page">
      <div className="booking-strip">{current ? `Live Draw · ${current.name}` : 'Ticket Booking'}</div>
      <section className="booking-banner">
        {current?.prizes?.length > 0 && <span aria-hidden="true">♛</span>}
        <h1>Book your tickets</h1>
        <p>Select available ticket numbers from active draws. Reservations are held for 15 minutes while payment is completed.</p>
      </section>

      {loading && (
        <section className="section-wrap">
          <p role="status">Loading active collections and tickets…</p>
        </section>
      )}
      {!loading && loadError && (
        <section className="section-wrap">
          <p className="dash-error" role="alert">{loadError}</p>
        </section>
      )}
      {!loading && !loadError && collections.length === 0 && (
        <section className="section-wrap">
          <p>No active lottery collections are open for booking right now. Please check back soon.</p>
        </section>
      )}

      {!loading && !loadError && current && (
        <>
          <section className="section-wrap demo-draw" aria-labelledby="live-draw">
            <h2 id="live-draw">Active collections</h2>
            <div className="demo-collections" role="group" aria-label="Choose a collection">
              {collections.map(item => (
                <button
                  type="button"
                  key={item.id}
                  aria-pressed={collection === item.id}
                  onClick={() => {
                    setCollection(item.id);
                    setQuery('');
                    setOffset(0);
                  }}
                >
                  {item.name} · ₹{(item.price_paise / 100).toFixed(0)}
                </button>
              ))}
            </div>
            <h3>{current.name} · Draw details</h3>
            {current.starts_at && (
              <p className="dash-muted">
                Draw time: {new Intl.DateTimeFormat('en-IN', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Kolkata' }).format(new Date(current.starts_at))} IST
                {current.venue ? ` · ${current.venue}` : ''}
              </p>
            )}
            {current.prizes?.length ? (
              <table>
                <caption>Official prize tiers</caption>
                <thead>
                  <tr>
                    <th scope="col">Prize tier</th>
                    <th scope="col">Prize amount</th>
                  </tr>
                </thead>
                <tbody>
                  {current.prizes.map(tier => (
                    <tr key={tier.rank}>
                      <th scope="row">{tier.label}</th>
                      <td>₹{tier.amount}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p>Prize tier details will be announced for this collection.</p>
            )}
          </section>

          <section className="ticket-section section-wrap" aria-labelledby="pick-numbers">
            <div className="ticket-heading">
              <h2 id="pick-numbers">Pick your lucky numbers</h2>
            </div>
            <div className="ticket-toolbar">
              <label>
                Find a ticket number{' '}
                <input
                  value={query}
                  onChange={event => setQuery(event.target.value)}
                  placeholder="Example: KL-103469"
                />
              </label>
            </div>
            <h3>{current.name} available tickets</h3>
            <div className="ticket-grid">
              {tickets.map(ticket => {
                const unavailable = ticket.status !== 'available';
                const picked = selected.includes(ticket.code);
                return (
                  <button
                    type="button"
                    key={ticket.code}
                    className={'ticket-tile ' + (unavailable ? 'sold' : picked ? 'selected' : '')}
                    disabled={unavailable || busy}
                    aria-pressed={picked}
                    onClick={() => toggle(ticket.code)}
                  >
                    <span className="code">{ticket.code}</span>
                    {unavailable && (
                      <span className="state">{ticket.status === 'reserved' ? 'Reserved' : 'Sold'}</span>
                    )}
                  </button>
                );
              })}
            </div>
            {tickets.length === 0 && <p>No tickets match your search in this collection.</p>}
            <div className="ticket-extras">
              <button
                type="button"
                className="new-numbers"
                disabled={matches.length < 2}
                onClick={() => setOffset(value => value + 17)}
              >
                ↻ Shuffle numbers
              </button>
              <form
                onSubmit={event => {
                  event.preventDefault();
                  const code = query.trim().toUpperCase();
                  if (!availableCodes.has(code)) {
                    setConfirmed(false);
                    setMessage('Enter an available ticket number.');
                    return;
                  }
                  if (!selected.includes(code)) toggle(code);
                }}
              >
                <label className="sr-only" htmlFor="add-ticket-number">
                  Enter a ticket number to add
                </label>
                <input
                  id="add-ticket-number"
                  value={query}
                  onChange={event => {
                    setQuery(event.target.value);
                    setOffset(0);
                  }}
                  placeholder="Enter a ticket number…"
                />
                <button type="submit" disabled={!query.trim() || busy}>
                  + Add
                </button>
              </form>
            </div>
            {selected.length > 0 && (
              <div className="demo-selection">
                <strong>Selected numbers</strong>
                <ul>
                  {selected.map(code => (
                    <li key={code}>
                      <button
                        type="button"
                        aria-label={'Remove ' + code}
                        disabled={busy}
                        onClick={() => toggle(code)}
                      >
                        {code} ×
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            )}
            {message && (
              <p role="status">
                {message} {confirmed && <a href="/status#bookings-list">View my bookings →</a>}
              </p>
            )}
          </section>
        </>
      )}

      <dialog
        ref={detailsDialog}
        className="checkout-dialog"
        aria-labelledby="booking-details-title"
        onCancel={event => {
          if (busy) event.preventDefault();
        }}
      >
        <form className="booking-form" onSubmit={save} key={account?.email}>
          <p className="checkout-kicker">Ticket reservation</p>
          <h2 id="booking-details-title">Booking details</h2>
          <p>Enter your details to reserve your selected tickets.</p>
          <p className="checkout-codes">{selected.join(' · ')}</p>
          <label className="form-field">
            <span>Full name</span>
            <input
              name="name"
              autoComplete="name"
              defaultValue={account?.name ?? ''}
              minLength={2}
              maxLength={100}
              required
            />
          </label>
          <label className="form-field">
            <span>Email</span>
            <input
              name="email"
              type="email"
              autoComplete="email"
              value={account?.email ?? ''}
              readOnly
            />
          </label>
          <div className="form-row">
            <label className="form-field">
              <span>Mobile number</span>
              <input
                name="mobile"
                type="tel"
                inputMode="numeric"
                autoComplete="tel-national"
                pattern="[0-9]{10}"
                maxLength={10}
                placeholder="10 digits"
                required
              />
            </label>
            <label className="form-field">
              <span>Pincode</span>
              <input
                name="pincode"
                inputMode="numeric"
                autoComplete="postal-code"
                pattern="[0-9]{6}"
                maxLength={6}
                placeholder="6 digits"
                required
              />
            </label>
          </div>
          <div className="form-row">
            <label className="form-field">
              <span>State</span>
              <input name="state" autoComplete="address-level1" minLength={2} maxLength={80} required />
            </label>
            <label className="form-field">
              <span>City</span>
              <input name="city" autoComplete="address-level2" minLength={2} maxLength={80} required />
            </label>
          </div>
          <label className="form-field" style={{ flexDirection: 'row', alignItems: 'center', gap: '0.5rem' }}>
            <input type="checkbox" name="ageDeclared" required style={{ width: 'auto' }} />
            <span>I confirm that I am 18 years of age or older.</span>
          </label>
          {formError && (
            <p className="dash-error" role="alert">
              {formError}
            </p>
          )}
          <button type="submit" className="button checkout-primary" disabled={busy}>
            {busy ? 'Reserving…' : 'Confirm reservation'}
          </button>
          <button
            type="button"
            className="checkout-back"
            disabled={busy}
            onClick={() => detailsDialog.current.close()}
          >
            Back to numbers
          </button>
        </form>
      </dialog>

      <div className="booking-total">
        <div>
          <span>
            <strong>{selected.length}</strong> selected{' '}
            <small>Total · ₹{(selectedTotalPaise / 100).toFixed(2)}</small>
          </span>
          {signIn ? (
            <a className="booking-continue" href="/status?return=booking#dashboard">
              Sign in to reserve
            </a>
          ) : (
            <button
              type="button"
              className="booking-continue"
              disabled={!selected.length || busy || loadingAccount}
              onClick={openDetails}
            >
              {loadingAccount ? 'Checking account…' : 'Reserve tickets'}
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
