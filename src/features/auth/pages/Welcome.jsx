import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import AccountShell from '../components/AccountShell';
import { safeReturnPath } from '../../../services/memberApi';
import { useAuth } from '../context/AuthContext';
import googleMark from '../assets/google.png';
import appleMark from '../assets/apple.png';
import emailMark from '../assets/email.png';

export default function Welcome() {
  const [params] = useSearchParams();
  const { loginWithProvider, enabled, demo } = useAuth();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const requestedNext = params.get('next');
  const next = requestedNext ? safeReturnPath(requestedNext) : null;
  const nextQuery = next ? '?next=' + encodeURIComponent(next) : '';

  async function signIn(provider) {
    setBusy(provider); setError('');
    try { await loginWithProvider(provider, next); }
    catch (requestError) { setError(requestError.message || `Could not sign in with ${provider}.`); setBusy(''); }
  }

  return <AccountShell welcome>
    <div className="account-welcome-actions">
      <p className="account-welcome-tagline">Find your gym.<br />Build your momentum.</p>
      <div className="account-social-options" aria-label="Social sign-in options">
        <button type="button" disabled={Boolean(busy) || !enabled || demo} onClick={() => signIn('google')}><img src={googleMark} alt="" />{busy === 'google' ? 'Connecting to Google…' : 'Continue with Google'}</button>
        <button type="button" disabled={Boolean(busy) || !enabled || demo} onClick={() => signIn('apple')}><img src={appleMark} alt="" />{busy === 'apple' ? 'Connecting to Apple…' : 'Continue with Apple'}</button>
        {error && <p className="account-error" role="alert">{error}</p>}
        {demo && <p>Social sign-in is unavailable in the local demo.</p>}
      </div>
      <Link className="account-email-action" to={'/signup' + nextQuery}><img src={emailMark} alt="" /> Create an account with email</Link>
      <p className="account-links">Already have an account? <Link to={'/login' + nextQuery}>Sign in</Link></p>
    </div>
  </AccountShell>;
}
