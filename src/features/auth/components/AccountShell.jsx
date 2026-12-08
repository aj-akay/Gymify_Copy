import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import SpotterWordmark from '../../../shared/components/SpotterWordmark';
import { useAuth } from '../context/AuthContext';
import { completeOnboarding } from '../onboarding';
import '../account.css';

export default function AccountShell({ title, children, welcome = false }) {
  const { demo } = useAuth();
  return <div className={'account-view' + (welcome ? ' account-welcome' : '')}>
    <aside className="account-scene" aria-label="Spotter">
      <Link to="/" className="account-desktop-logo" aria-label="Spotter homepage"><SpotterWordmark /></Link>
      <div><p>Naga City, Camarines Sur</p><strong>Find your gym.<br />Build your <em>momentum.</em></strong></div>
    </aside>
    <div className="account-pane">
      <Link to="/" className="account-guest" onClick={() => completeOnboarding(demo)}><ArrowLeft size={16} aria-hidden="true" /> Continue as guest</Link>
      {import.meta.env.DEV && demo && <p className="account-demo-label">Development demo · Simulated authentication</p>}
      <div className="account-content">
        {welcome
          ? <h1 className="account-welcome-title">
            <span className="account-welcome-icon" aria-hidden="true"><img src="/spotter-mark.png" alt="" /></span>
            Welcome to
            <SpotterWordmark className="account-welcome-wordmark" />
          </h1>
          : <>
            <Link to="/welcome" className="account-mobile-logo" aria-label="Spotter account options"><SpotterWordmark /></Link>
            <h1 className="account-title">{title}</h1>
          </>}
        {children}
      </div>
    </div>
  </div>;
}
