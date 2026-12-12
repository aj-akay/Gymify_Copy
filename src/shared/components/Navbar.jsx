import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Bell, Bookmark, ChevronLeft, ChevronRight, Columns2, Compass, Dumbbell, Heart, House, Menu, CircleUserRound, User, X } from 'lucide-react';
import { useAuth } from '../../features/auth/context/AuthContext';
import { useToast } from '../contexts/ToastContext';
import Brand from './Brand';

const secondaryDestinations = [
  { path: '/saved', label: 'Saved Gyms', Icon: Bookmark },
  { path: '/trainers?tab=favorites', label: 'Coach Favorites', Icon: Heart },
  { path: '/plans', label: 'My Plans', Icon: Dumbbell },
];
const primaryDestinations = [
  { path: '/', label: 'Explore', Icon: Compass },
  { path: '/trainers', label: 'Coach', Icon: User },
  { path: '/gyms', label: 'Gym', Icon: Dumbbell },
  { path: '/compare', label: 'Compare', Icon: Columns2 },
];
const roleDestinations = {
  trainer: [{ path: '/trainer/dashboard', label: 'Trainer Dashboard', Icon: Dumbbell }],
  gym_partner: [{ path: '/gym/dashboard', label: 'Gym Management', Icon: House }],
};
const roleLabels = { gym_goer: 'Gym-goer', trainer: 'Trainer', gym_partner: 'Gym partner', admin: 'Administrator' };

export default function Navbar({ children }) {
  const [panel, setPanel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const header = useRef(null);
  const mobileToggle = useRef(null);
  const { user, loading, login, logout, demo } = useAuth();
  const notify = useToast();
  const location = useLocation();
  const navigate = useNavigate();

  useEffect(() => {
    setPanel(null);
    setMobileOpen(false);
  }, [location]);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    document.body.classList.add('app-nav-locked');
    return () => document.body.classList.remove('app-nav-locked');
  }, [mobileOpen]);

  useEffect(() => {
    if (!panel && !mobileOpen) return undefined;
    function onPointer(event) {
      if (panel && !header.current?.contains(event.target)) setPanel(null);
    }
    function onKey(event) {
      if (event.key !== 'Escape') return;
      if (mobileOpen) {
        setMobileOpen(false);
        mobileToggle.current?.focus();
      }
      if (panel) {
        header.current?.querySelector('[aria-expanded="true"]')?.focus();
        setPanel(null);
      }
    }
    document.addEventListener('pointerdown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [panel, mobileOpen]);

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

  function renderDestination({ path, label, Icon }) {
    const active = isDestinationActive(path);
    return <Link
      key={path}
      to={path}
      title={collapsed ? label : undefined}
      aria-label={label}
      aria-current={active ? 'page' : undefined}
      onClick={() => setMobileOpen(false)}
      className={`app-sidebar-link${active ? ' active' : ''}`}
    >
      <Icon size={19} aria-hidden="true" />
      <span>{label}</span>
    </Link>;
  }

  function isDestinationActive(path) {
    const [pathname, query = ''] = path.split('?');
    const requiredParams = new URLSearchParams(query);
    const matchesPath = pathname === '/'
      ? location.pathname === '/'
      : location.pathname === pathname || location.pathname.startsWith(`${pathname}/`);
    const matchesQuery = [...requiredParams].every(([key, value]) => new URLSearchParams(location.search).get(key) === value);
    const onCoachFavorites = pathname === '/trainers' && !query && location.pathname === '/trainers'
      && new URLSearchParams(location.search).get('tab') === 'favorites';
    return matchesPath && matchesQuery && !onCoachFavorites;
  }

  function renderMobileDestination({ path, label, Icon }) {
    const active = isDestinationActive(path);
    return <Link
      key={path}
      to={path}
      aria-current={active ? 'page' : undefined}
      className={`app-bottom-nav-link${active ? ' active' : ''}`}
    >
      <span className="app-bottom-nav-icon"><Icon size={23} strokeWidth={2} aria-hidden="true" /></span>
      <span className="app-bottom-nav-label">{label}</span>
    </Link>;
  }

  const roleLinks = roleDestinations[user?.role] || [];

  return <div className={`app-shell${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-nav-open' : ''}`}>
    <a href="#main" className="skip" onClick={(event) => {
      event.preventDefault();
      const main = document.getElementById('main');
      main?.focus({ preventScroll: true });
      main?.scrollIntoView();
    }}>Skip to content</a>
    <header className="app-header" ref={header}>
      <div className="app-header-inner">
        <button
          ref={mobileToggle}
          type="button"
          className="app-mobile-nav-toggle"
          aria-label={mobileOpen ? 'Close navigation' : 'Open navigation'}
          aria-expanded={mobileOpen}
          aria-controls="app-sidebar"
          onClick={() => {
            setMobileOpen((open) => !open);
            setPanel(null);
          }}
        >
          {mobileOpen ? <X size={21} aria-hidden="true" /> : <Menu size={21} aria-hidden="true" />}
        </button>
        <Brand />
        <div className="app-header-actions">
          <button type="button" aria-label="Notifications" aria-expanded={panel === 'notifications'}
            onClick={() => {
              setMobileOpen(false);
              setPanel(panel === 'notifications' ? null : 'notifications');
            }}>
            <Bell size={20} aria-hidden="true" />
          </button>
          <button type="button" aria-label="Account" aria-expanded={panel === 'account'}
            aria-controls={panel === 'account' ? 'app-account-menu' : undefined}
            onClick={() => {
              setMobileOpen(false);
              setPanel(panel === 'account' ? null : 'account');
            }}>
            <CircleUserRound size={21} aria-hidden="true" />
          </button>
        </div>
        {panel === 'notifications' && <div className="app-menu"><p>Notifications are unavailable.</p></div>}
        {panel === 'account' && <nav className="app-menu" id="app-account-menu" aria-label="Account navigation">
          {user ? <>
            <div className="account-menu-identity">
              <strong>{user.name || 'Your account'}</strong>
              <small>{roleLabels[user.role] || 'Spotter member'}</small>
            </div>
            <Link to="/account">View Profile</Link>
            <Link to="/account?tab=settings">Account Settings</Link>
            <div className="app-menu-divider" />
            <Link to="/terms">Terms and Conditions</Link>
            <Link to="/privacy">Privacy Policy</Link>
            <button type="button" disabled={busy} onClick={signOut}>{busy ? 'Signing out…' : 'Sign Out'}</button>
          </> : <>
            {loading ? <p role="status">Checking session…</p> : <>
              <Link to="/login">Sign In</Link>
              <Link to="/signup">Create an Account</Link>
            </>}
            <div className="app-menu-divider" />
            <Link to="/terms">Terms and Conditions</Link>
            <Link to="/privacy">Privacy Policy</Link>
          </>}
        </nav>}
      </div>
      {import.meta.env.DEV && demo && <div className="demo-mode-banner">
        <div className="container">
          <span><strong>Development demo</strong> · Fictional listings and simulated account</span>
          {!user && <button className="text-link" type="button" onClick={login}>Use demo account</button>}
        </div>
      </div>}
    </header>
    <aside className="app-sidebar" id="app-sidebar" aria-label="Primary navigation">
      <nav className="app-sidebar-nav" aria-label="Main navigation">
        <div className="app-sidebar-group app-sidebar-primary-group">
          <span className="app-sidebar-group-label">Main</span>
          {primaryDestinations.map(renderDestination)}
        </div>
        <div className="app-sidebar-group">
          <span className="app-sidebar-group-label">More</span>
          {secondaryDestinations.map(renderDestination)}
        </div>
        {roleLinks.length > 0 && <div className="app-sidebar-group">
          <span className="app-sidebar-group-label">Workspace</span>
          {roleLinks.map(renderDestination)}
        </div>}
      </nav>
      <button
        type="button"
        className="app-sidebar-collapse"
        aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        onClick={() => setCollapsed((value) => !value)}
      >
        {collapsed ? <ChevronRight size={18} aria-hidden="true" /> : <ChevronLeft size={18} aria-hidden="true" />}
        <span>{collapsed ? 'Expand sidebar' : 'Collapse sidebar'}</span>
      </button>
    </aside>
    {mobileOpen && <button className="app-nav-overlay" type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} />}
    <nav className="app-bottom-nav" aria-label="Mobile primary navigation">
      {primaryDestinations.map(renderMobileDestination)}
    </nav>
    <div className="app-content">
      {children}
    </div>
  </div>;
}
