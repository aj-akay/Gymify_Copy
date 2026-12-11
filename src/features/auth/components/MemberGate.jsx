import { Link, useLocation } from 'react-router-dom';
import { LockKeyhole } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function MemberGate({ children, title = 'Your next move, saved.' }) {
  const { user, loading, enabled, error } = useAuth();
  const { pathname, search } = useLocation();
  const next = encodeURIComponent(pathname + search);
  const description = pathname.startsWith('/admin') ? 'Sign in with an administrator account to access the review queue.'
    : pathname === '/trainer/dashboard' ? 'Sign in with your trainer account to manage your profile and incoming requests.'
    : pathname === '/account' ? 'Sign in to view and manage your Spotter account.'
    : pathname === '/saved' ? 'Sign in to keep and revisit your gym shortlist.'
    : 'Sign in to compare gyms and coaches.';
  if (loading) return <div className="container page empty" role="status">Checking your session...</div>;
  if (user) return children;
  return <section className="container page member-gate">
    <LockKeyhole size={32} aria-hidden="true" />
    <span className="eyebrow">FREE, OPTIONAL ACCOUNT</span>
    <h1>{title}</h1>
    <p>{description}</p>
    {error && <p role="alert" className="form-error">{error}</p>}
    {!enabled && <p className="form-notice">Sign-in is temporarily unavailable.</p>}
    <div className="action-row">
      <Link className="button" to={`/login?next=${next}`}>Sign in</Link>
      <Link className="button dark" to={`/signup?next=${next}`}>Create an account</Link>
      <Link className="text-link" to="/gyms">Keep exploring gyms</Link>
    </div>
  </section>;
}
