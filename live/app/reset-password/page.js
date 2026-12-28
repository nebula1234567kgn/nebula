'use client';

import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import Link from 'next/link';

function ResetPasswordForm() {
  const searchParams = useSearchParams();
  const token = searchParams.get('token') || '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);

  async function onSubmit(e) {
    e.preventDefault();
    setError('');
    if (password.length < 8) {
      setError('Password must be at least 8 characters.');
      return;
    }
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      const response = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, password }),
      });
      const data = await response.json();
      if (!response.ok) throw Error(data.error || 'Unable to reset password.');
      setDone(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="section-wrap" style={{ paddingBlock: '64px', maxWidth: '480px', marginInline: 'auto' }}>
      <div className="dash-box dash-auth" style={{ marginInline: 'auto' }}>
        <div className="dash-auth-brand">
          <img src="https://keralakinglottery.online/assets/uploads/1768986864_kerala%20lottery.png" alt="" />
          <span>
            KERALA LOTTERY<small>RESET PASSWORD</small>
          </span>
        </div>
        {!token ? (
          <>
            <p className="dash-error" role="alert">Missing password reset token. Request a new recovery link from the sign-in page.</p>
            <Link href="/status" className="button button-dark">Back to sign in →</Link>
          </>
        ) : done ? (
          <>
            <p className="dash-success" role="status">Your password has been updated. You can now sign in with your new password.</p>
            <Link href="/status" className="button button-dark">Sign in now →</Link>
          </>
        ) : (
          <form onSubmit={onSubmit}>
            <label>
              New password
              <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
                <input
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  autoComplete="new-password"
                  minLength={8}
                  maxLength={128}
                  required
                  style={{ paddingRight: '64px', marginBottom: 0 }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword(v => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  style={{ position: 'absolute', right: '8px', background: 'none', border: 0, fontSize: '12px', fontWeight: 700, color: '#15543c', cursor: 'pointer', padding: '6px 8px' }}
                >
                  {showPassword ? 'Hide' : 'Show'}
                </button>
              </div>
            </label>
            <label>
              Confirm new password
              <input
                type={showPassword ? 'text' : 'password'}
                value={confirm}
                onChange={e => setConfirm(e.target.value)}
                autoComplete="new-password"
                minLength={8}
                maxLength={128}
                required
              />
            </label>
            {error && <p className="dash-error" role="alert">{error}</p>}
            <button type="submit" className="button button-dark" disabled={busy}>
              {busy ? 'Updating password…' : 'Update password'}
            </button>
            <p className="dash-auth-help">
              <Link href="/status">Back to sign in</Link>
            </p>
          </form>
        )}
      </div>
    </main>
  );
}

export default function ResetPasswordPage() {
  return (
    <Suspense fallback={<main className="section-wrap" style={{ paddingBlock: '64px', textAlign: 'center' }}>Loading…</main>}>
      <ResetPasswordForm />
    </Suspense>
  );
}
