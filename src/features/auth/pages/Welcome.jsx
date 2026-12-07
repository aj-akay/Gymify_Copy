import { Link, useSearchParams } from 'react-router-dom';
import AccountShell from '../components/AccountShell';
import { safeReturnPath } from '../../../services/memberApi';
import googleMark from '../assets/google.png';
import appleMark from '../assets/apple.png';
import emailMark from '../assets/email.png';

export default function Welcome() {
  const [params] = useSearchParams();
  const next = encodeURIComponent(safeReturnPath(params.get('next')));
  return <AccountShell welcome>
    <div className="account-welcome-actions">
      <p className="account-welcome-tagline">Find your gym.<br />Build your momentum.</p>
      <div className="account-social-options" aria-label="Social sign-in options">
        <button type="button" disabled><img src={googleMark} alt="" /> Sign in with Google</button>
        <button type="button" disabled><img src={appleMark} alt="" /> Sign in with Apple</button>
        <p>Google and Apple sign-in are currently unavailable.</p>
      </div>
      <Link className="account-email-action" to={'/signup?next=' + next}><img src={emailMark} alt="" /> Create an account with email</Link>
      <p className="account-links">Already have an account? <Link to={'/login?next=' + next}>Sign in</Link></p>
    </div>
  </AccountShell>;
}
