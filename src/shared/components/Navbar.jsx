import { useContext, useEffect, useRef, useState } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { CompareContext } from '../../features/gyms/context/CompareContext';
import { useAuth } from '../../features/auth/context/AuthContext';
import { useToast } from '../contexts/ToastContext';
import { resetDemoOnboarding } from '../../features/auth/onboarding';
import Brand from './Brand';
import accountIcon from '../assets/account.png';
import notificationIcon from '../assets/notification.png';
import exploreIcon from '../assets/explore.svg';
import coachIcon from '../assets/coach.svg';
import gymIcon from '../assets/gym.svg';
import compareIcon from '../assets/compare.svg';

const destinations = [
  ['/', 'Explore', exploreIcon],
  ['/trainers', 'Coach', coachIcon],
  ['/gyms', 'Gym', gymIcon],
  ['/compare', 'Compare', compareIcon],
];
const roleLabels = { gym_goer: 'Gym-goer', trainer: 'Trainer', gym_partner: 'Gym partner', admin: 'Administrator' };

export default function Navbar() {
  const [panel, setPanel] = useState(null);
  const [busy, setBusy] = useState(false);
  const header = useRef(null);
  const { selected, selectedCoaches } = useContext(CompareContext);
  const comparisonCount = selected.length + selectedCoaches.length;
  const { user, loading, logout, demo, login, demoRoles, selectDemoRole } = useAuth();
  const notify = useToast();
  const location = useLocation();
  const navigate = useNavigate();
  const navigation = <nav className="app-dock" aria-label="Main navigation">
    <div className="app-dock-inner">
      {destinations.map(([path, label, asset]) => <NavLink key={path} to={path} end={path === '/'}>
        <img className="app-dock-icon" src={asset} alt="" />
        <span>{label}</span>
        {path === '/compare' && comparisonCount > 0 && <span className="dock-count"
          aria-label={comparisonCount + ' comparison selections'}>{comparisonCount}</span>}
      </NavLink>)}
    </div>
  </nav>;

  useEffect(() => setPanel(null), [location]);
  useEffect(() => {
    if (!panel) return;
    function onPointer(event) {
      if (!header.current?.contains(event.target)) setPanel(null);
    }
    function onKey(event) {
      if (event.key !== 'Escape') return;
      header.current?.querySelector('[aria-expanded="true"]')?.focus();
      setPanel(null);
    }
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [panel]);

  async function signOut() {
    setBusy(true);
    try {
      await logout();
      setPanel(null);
      navigate('/welcome', { replace: true });
      notify('You have been signed out.');
    } catch (error) {
      notify(error.message || 'Could not sign out. Please try again.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return <>
    <a href="#main" className="skip" onClick={(event) => {
      event.preventDefault();
      const main = document.getElementById('main');
      main?.focus({ preventScroll: true });
      main?.scrollIntoView();
    }}>Skip to content</a>
    <header className="app-header" ref={header}>
      <div className="container app-header-inner">
        <Brand />
        {navigation}
        <div className="app-header-actions">
          <button type="button" aria-label="Notifications" aria-expanded={panel === 'notifications'}
            onClick={() => setPanel(panel === 'notifications' ? null : 'notifications')}>
            <img src={notificationIcon} alt="" />
          </button>
          <button type="button" aria-label="Account" aria-expanded={panel === 'account'} aria-controls={panel === 'account' ? 'app-account-menu' : undefined}
            onClick={() => setPanel(panel === 'account' ? null : 'account')}>
            <img src={accountIcon} alt="" />
          </button>
        </div>
        {panel === 'notifications' && <div className="app-menu"><p>Notifications are unavailable.</p></div>}
        {panel === 'account' && <nav className="app-menu" id="app-account-menu" aria-label="Account navigation">
          {user && <div className="account-menu-identity"><strong>{user.name || 'Your account'}</strong><small>{roleLabels[user.role]}</small></div>}
          <Link to="/saved">Saved gyms</Link>
          <Link to="/trainers?tab=favorites">Coach favorites</Link>
          <Link to="/plans">Plans</Link>
          {user?.role === 'trainer' && <Link to="/trainer/dashboard">Trainer dashboard</Link>}
          {user?.role === 'gym_partner' && <Link to="/gym/dashboard">Gym owner dashboard</Link>}
          {user?.role === 'admin' && <Link to="/admin">Admin dashboard</Link>}
          <Link to="/partners">{user?.role === 'gym_partner' ? 'Gym partnership information' : 'For gym owners'}</Link>
          {import.meta.env.DEV && demo && <>
            <label className="account-demo-role">Preview role<select value={user?.role || ''} onChange={(event) => selectDemoRole(event.target.value)}>
              <option value="" disabled>Choose a role</option>
              {demoRoles.map(([role, label]) => <option value={role} key={role}>{label}</option>)}
            </select></label>
            <Link to="/welcome">Preview account screens</Link>
            <button type="button" onClick={() => {
              resetDemoOnboarding();
              navigate('/onboarding');
            }}>Reset demo onboarding</button>
          </>}
          {loading ? <p role="status">Checking session…</p> : user
            ? <button type="button" disabled={busy} onClick={signOut}>{busy ? 'Signing out…' : 'Sign out'}</button>
            : <><Link to="/login">Sign in</Link><Link to="/signup">Create an account</Link><Link to="/welcome">Account options</Link></>}
        </nav>}
      </div>
      {import.meta.env.DEV && demo && <div className="demo-mode-banner">
        <div className="container">
          <span><strong>Development demo</strong> · Fictional listings and simulated account</span>
          {!user && <button className="text-link" type="button" onClick={login}>Use demo account</button>}
        </div>
      </div>}
    </header>
  </>;
}
