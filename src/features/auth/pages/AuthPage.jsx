import { useState } from 'react';
import { Link, Navigate, useLocation, useSearchParams } from 'react-router-dom';
import { Eye, EyeOff, MailCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AccountShell from '../components/AccountShell';
import { safeReturnPath } from '../../../services/memberApi';
import googleMark from '../assets/google.png';
import appleMark from '../assets/apple.png';
import { initialLogin, initialVerification, initialRecovery, initialEmailLinkError, readEmailReturn } from '../authLinks';

const labels = {
  login: ['Sign in', 'Sign in'],
  signup: ['Create an account', 'Create account'],
  recovery: ['Forgot your password?', 'Send reset instructions'],
  'new-password': ['Choose a new password', 'Update password'],
};

function invalidEmailLink(params, hash) {
  const fragment = new URLSearchParams(hash.slice(1));
  return ['error', 'error_code', 'error_description'].some((key) => params.has(key) || fragment.has(key));
}

export default function AuthPage({ mode = 'login' }) {
  const { user, loading, enabled, login, loginWithProvider, register, recoverPassword, updatePassword, logout, demo: demoAccount } = useAuth();
  const demo = import.meta.env.DEV && demoAccount;
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const oauthCallback = params.get('oauth') === 'true';
  const verificationLink = mode === 'login' && initialVerification && !oauthCallback;
  const recoveryLink = mode === 'new-password' && initialRecovery;
  const requestedNext = params.get('next') ?? (verificationLink ? readEmailReturn('verification') : recoveryLink ? readEmailReturn('recovery') : null);
  const next = user?.role === 'admin' && !requestedNext ? '/admin' : safeReturnPath(requestedNext);
  const returnQuery = '?next=' + encodeURIComponent(next);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [showPassword, setShowPassword] = useState(false);
  const [loginFinished, setLoginFinished] = useState(false);
  const signup = mode === 'signup';
  const recovery = mode === 'recovery';
  const newPassword = mode === 'new-password';
  const linkError = (mode === 'login' || newPassword) && (invalidEmailLink(params, hash)
    || ((mode === 'login' ? initialLogin : recoveryLink) && initialEmailLinkError));
  const canReset = !linkError && Boolean(user || demo);
  const [title, submitLabel] = labels[mode];

  if (loading) return <AccountShell title={title}><p role="status">Checking your session…</p></AccountShell>;
  if (user && !result && (loginFinished || (!demo && !verificationLink && !linkError && (mode === 'login' || signup)))) {
    return <Navigate to={next} replace />;
  }

  async function useDemoAccount() {
    await login();
    setLoginFinished(true);
  }

  async function signInWithProvider(provider) {
    if (!enabled || busy) return;
    setError(''); setBusy(true);
    try { await loginWithProvider(provider, requestedNext || undefined); }
    catch (requestError) { setError(requestError.message || `Could not sign in with ${provider}.`); setBusy(false); }
  }

  async function submit(event) {
    event.preventDefault();
    if (!enabled || busy || (newPassword && !canReset)) return;
    setError('');
    const form = event.currentTarget;
    const values = Object.fromEntries(new FormData(form));
    const email = values.email?.trim();
    if (signup && !values.name.trim()) {
      setError('Enter your name.');
      form.elements.name.focus();
      return;
    }
    setBusy(true);
    try {
      if (recovery) {
        await recoverPassword(email, next);
        setResult('recovery');
      } else if (newPassword) {
        await updatePassword(values.password);
        setResult('updated');
        await logout();
      } else if (signup) {
        await register({ name: values.name.trim(), email, password: values.password, role: values.role, next });
        setResult('verification');
      } else {
        await login(email, values.password);
        setLoginFinished(true);
      }
    } catch (requestError) {
      setError(requestError.message || 'Could not complete your request. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  if (result || (verificationLink && user && !demo && !linkError)) {
    let heading;
    let description;
    if (result === 'verification') {
      heading = 'Check your email';
      description = demo ? 'This previews the email verification step. The demo did not send an email.'
        : 'Open the verification link in your email to finish creating your Spotter account.';
    } else if (result === 'recovery') {
      heading = 'Check your email';
      description = demo ? 'This previews the recovery email step. The demo did not send an email.'
        : 'If an account exists for that address, you’ll receive a link to reset your password.';
    } else if (result === 'updated') {
      heading = demo ? 'Demo reset complete' : 'Password updated';
      description = demo ? 'The preview did not change a real password.' : 'Sign in with your new password.';
    } else {
      heading = 'Email verification complete';
      description = 'You’re signed in and ready to continue.';
    }
    const verified = !result;
    return <AccountShell title={heading}>
      <div className="account-result" role="status"><MailCheck size={31} aria-hidden="true" /><p>{description}</p></div>
      {error && <p className="account-error" role="alert">{error}</p>}
      {import.meta.env.DEV && demo && result === 'recovery' && <Link className="account-primary button" to={'/reset-password' + returnQuery}>Preview reset password</Link>}
      <Link className="account-links account-result-link" to={verified ? next : '/login' + returnQuery}>{verified ? 'Continue to Spotter' : 'Back to sign in'}</Link>
    </AccountShell>;
  }

  return <AccountShell title={title}>
    {!enabled && <p className="account-notice">Account services are temporarily unavailable.</p>}
    {linkError && <p className="account-error" role="alert">{oauthCallback ? 'Social sign-in could not be completed. Check that the provider is enabled, then try again.' : 'This email link is invalid or has expired.'} {newPassword
      ? <Link to={'/forgot-password' + returnQuery}>Request a new reset link.</Link>
      : 'Sign in or create an account to continue.'}</p>}
    {verificationLink && !user && !linkError && <p className="account-notice">Sign in after confirming your email address.</p>}
    {recovery && <p className="account-notice">Enter the email address for your Spotter account.</p>}
    {newPassword && !canReset && !linkError && <p className="account-notice">Open the link from your recovery email or <Link to={'/forgot-password' + returnQuery}>request a new one</Link>.</p>}
    <form onSubmit={submit} className="account-form" aria-busy={busy}>
      {signup && <>
        <label>Name<input name="name" autoComplete="name" placeholder="Enter full name" required maxLength={80} /></label>
        <label>Account type<select name="role" defaultValue="gym_goer" required>
          <option value="gym_goer">Gym-goer</option><option value="trainer">Trainer</option>
        </select></label>
      </>}
      {!newPassword && <label>Email<input type="email" name="email" autoComplete="email" placeholder="Enter email" required maxLength={254} /></label>}
      {!recovery && <label>{newPassword ? 'New password' : 'Password'}
        <span className="account-password">
          <input type={showPassword ? 'text' : 'password'} name="password" autoComplete={signup || newPassword ? 'new-password' : 'current-password'}
            placeholder={newPassword ? 'Enter new password' : 'Enter password'} required minLength={signup || newPassword ? 8 : undefined} maxLength={128} />
          <button type="button" aria-label={showPassword ? 'Hide password' : 'Show password'} aria-pressed={showPassword}
            onClick={() => setShowPassword((visible) => !visible)}>
            {showPassword ? <EyeOff size={19} aria-hidden="true" /> : <Eye size={19} aria-hidden="true" />}
          </button>
        </span>
        {(signup || newPassword) && <small>Use at least 8 characters.</small>}
      </label>}
      {error && <p className="account-error" role="alert">{error}</p>}
      <button className="account-primary button" disabled={busy || !enabled || (newPassword && !canReset)} type="submit">
        {busy ? 'Please wait…' : submitLabel}
      </button>
    </form>
    {(mode === 'login' || signup) && <div className="account-social-options account-social-inline" aria-label="Social sign-in options">
      <button type="button" disabled={busy || !enabled || demo} onClick={() => signInWithProvider('google')}><img src={googleMark} alt="" />Continue with Google</button>
      <button type="button" disabled={busy || !enabled || demo} onClick={() => signInWithProvider('apple')}><img src={appleMark} alt="" />Continue with Apple</button>
    </div>}
    {import.meta.env.DEV && demo && mode === 'login' && <button type="button" className="account-demo-action" onClick={useDemoAccount}>Use demo account</button>}
    <div className="account-links">
      {signup && <p>Already have an account? <Link to={'/login' + returnQuery}>Sign in</Link></p>}
      {mode === 'login' && <><p>New here? <Link to={'/signup' + returnQuery}>Create an account</Link></p><Link to={'/forgot-password' + returnQuery}>Forgot password?</Link></>}
      {(recovery || newPassword) && <Link to={'/login' + returnQuery}>Back to sign in</Link>}
      {signup && <p>Gym owner? <Link to="/partners#partner-inquiry">Partner with Spotter</Link></p>}
    </div>
  </AccountShell>;
}
