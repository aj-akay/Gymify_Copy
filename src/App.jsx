import GymDataState from './features/gyms/components/GymDataState';
import { GymsProvider } from './features/gyms/context/GymsContext';
import { lazy, Suspense, useState } from 'react';
import { BrowserRouter, HashRouter, Routes, Route, Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { ArrowRight, Compass } from 'lucide-react';
import { CompareContext } from './features/gyms/context/CompareContext';
import { CoachFavoritesProvider } from './features/trainers/CoachFavorites';
import { SavedProvider } from './features/gyms/context/SavedContext';
import { AuthProvider, useAuth } from './features/auth/context/AuthContext';
import ScrollTop from './shared/components/ScrollTop';
import Navbar from './shared/components/Navbar';
import Footer from './shared/components/Footer';
import MemberGate from './features/auth/components/MemberGate';
import Home from './features/gyms/pages/Home';
import Directory from './features/gyms/pages/Directory';
import Detail from './features/gyms/pages/Detail';
import GymPartnerDashboard from './features/gyms/pages/GymPartnerDashboard';
import Compare from './features/gyms/pages/Compare';
import Saved from './features/gyms/pages/Saved';
import Partners from './features/partners/pages/Partners';
import AuthPage from './features/auth/pages/AuthPage';
import Welcome from './features/auth/pages/Welcome';
import IntroSplash from './features/auth/components/IntroSplash';
import { hasCompletedOnboarding } from './features/auth/onboarding';
import { initialAuthCallback } from './features/auth/authLinks';
import Trainers from './features/trainers/pages/Trainers';
import TrainerDetail from './features/trainers/pages/TrainerDetail';
import TrainerDashboard from './features/trainers/pages/TrainerDashboard';
import AdminDashboard from './features/admin/pages/AdminDashboard';
import Plans from './features/membership/pages/Plans';
import TermsPage from './features/legal/TermsPage';
import PrivacyPage from './features/legal/PrivacyPage';
import AccountPage from './features/auth/pages/AccountPage';
import { ToastProvider, useToast } from './shared/contexts/ToastContext';
import { useGyms } from './features/gyms/context/GymsContext';

const AppRouter = import.meta.env.VITE_GITHUB_PAGES === 'true' ? HashRouter : BrowserRouter;
const Onboarding = lazy(() => import('./features/auth/pages/Onboarding'));
const accountRoutes = new Set(['/onboarding', '/welcome', '/login', '/signup', '/forgot-password', '/reset-password']);

function AppRoutes() {
  const navigate = useNavigate();
  const { user, loading, demo } = useAuth();
  const location = useLocation();
  const adminRoute = location.pathname.startsWith('/admin');
  const legalRoute = ['/terms', '/privacy'].includes(location.pathname.replace(/\/$/, ''));
  const [mobileEntry] = useState(() => location.pathname === '/' && !location.search && !location.hash
    && !initialAuthCallback && window.matchMedia('(max-width: 767px)').matches);
  const accountRoute = accountRoutes.has(location.pathname.replace(/\/$/, ''));
  const startIntro = mobileEntry && location.pathname === '/' && !location.search && !location.hash
    && !loading && !user && !hasCompletedOnboarding(demo);
  const applicationNavigation = !accountRoute && !startIntro && !adminRoute && !legalRoute;
  const { gyms } = useGyms();
  const notify = useToast();
  const [comparison, setComparison] = useState({ owner: null, gym: [], coach: [] });
  const ownedSelection = comparison.owner === user?.id ? comparison : { gym: [], coach: [] };
  const limit = 3;

  function changeSelection(type, id, name, previousId) {
    if (!user) {
      notify('Sign in to compare ' + (type === 'gym' ? 'gyms' : 'coaches') + '.', 'info');
      const next = type === 'gym' ? '/compare' : '/compare?tab=coaches';
      navigate('/login?next=' + encodeURIComponent(next));
      return;
    }
    const current = ownedSelection[type];
    const removing = !previousId && current.includes(id);
    if (previousId && (!current.includes(previousId) || current.includes(id))) return;
    if (!removing && !previousId && current.length >= limit) {
      notify('You can compare up to 3 ' + (type === 'gym' ? 'gyms' : 'coaches') + '. Remove or replace a selection to continue.', 'error');
      return;
    }
    setComparison((existing) => {
      const owned = existing.owner === user.id ? existing : { owner: user.id, gym: [], coach: [] };
      const ids = owned[type];
      if (previousId && (!ids.includes(previousId) || ids.includes(id))) return owned;
      if (!removing && !previousId && (ids.includes(id) || ids.length >= limit)) return owned;
      const next = previousId ? ids.map((entry) => entry === previousId ? id : entry)
        : removing ? ids.filter((entry) => entry !== id) : [...ids, id];
      return { ...owned, [type]: next };
    });
    notify(name + (removing ? ' removed from comparison.' : ' added to comparison.'), removing ? 'info' : 'success');
  }

  function toggle(id) {
    changeSelection('gym', id, gyms.find((gym) => gym.id === id)?.name || 'Gym');
  }

  const routes = <Routes>
    <Route path="/" element={user?.role === 'admin' ? <Navigate to="/admin" replace /> : startIntro ? <Navigate to="/onboarding" replace /> : <Home />} />
    <Route path="/onboarding" element={<Suspense fallback={<IntroSplash />}><Onboarding /></Suspense>} />
    <Route path="/welcome" element={<Welcome />} />
    <Route path="/gyms" element={<GymDataState><Directory /></GymDataState>} />
    <Route path="/gyms/:id" element={<GymDataState><Detail /></GymDataState>} />
    <Route path="/compare" element={<MemberGate title="Compare your next chapter."><Compare /></MemberGate>} />
    <Route path="/saved" element={<MemberGate title="Save your favorite gyms"><Saved /></MemberGate>} />
    <Route path="/trainers" element={<Trainers />} />
    <Route path="/trainers/:id" element={<TrainerDetail />} />
    <Route path="/trainer/dashboard" element={<MemberGate title="Your trainer space."><TrainerDashboard /></MemberGate>} />
    <Route path="/gym/dashboard" element={<MemberGate title="Your gym business space."><GymPartnerDashboard /></MemberGate>} />
    <Route path="/admin" element={<MemberGate title="Admin dashboard."><AdminDashboard /></MemberGate>} />
    <Route path="/admin/trainers" element={<MemberGate title="Admin dashboard."><AdminDashboard initialSection="trainers" /></MemberGate>} />
    <Route path="/admin/inquiries" element={<MemberGate title="Admin dashboard."><AdminDashboard initialSection="inquiries" /></MemberGate>} />
    <Route path="/admin/gyms" element={<MemberGate title="Admin dashboard."><AdminDashboard initialSection="gyms" /></MemberGate>} />
    <Route path="/plans" element={<Plans />} />
    <Route path="/terms" element={<TermsPage />} />
    <Route path="/privacy" element={<PrivacyPage />} />
    <Route path="/login" element={<AuthPage key="login" />} />
    <Route path="/signup" element={<AuthPage key="signup" mode="signup" />} />
    <Route path="/forgot-password" element={<AuthPage key="recovery" mode="recovery" />} />
    <Route path="/reset-password" element={<AuthPage key="new-password" mode="new-password" />} />
    <Route path="/account" element={<MemberGate title="Your Spotter account."><AccountPage /></MemberGate>} />
    <Route path="/partners" element={<Partners />} />
    <Route path="*" element={<div className="container discovery-page support-page">
      <section className="profile-panel support-empty support-not-found">
        <Compass size={32} aria-hidden="true" /><h1>Page not found</h1>
        <p>This page may have moved. Return to Explore or browse the gym directory.</p>
        <div className="action-row"><Link className="button" to="/">Back to Explore <ArrowRight size={16} aria-hidden="true" /></Link>
          <Link className="button button-secondary" to="/gyms">Browse gyms</Link></div>
      </section>
    </div>} />
  </Routes>;

  return <CompareContext.Provider value={{
    selected: ownedSelection.gym, selectedCoaches: ownedSelection.coach, toggle, limit, changeSelection,
  }}>
    <ScrollTop />
    {applicationNavigation
      ? <Navbar>
        <main id="main" tabIndex={-1}>{routes}</main>
        <Footer />
      </Navbar>
      : <>
        <main id="main" tabIndex={-1}>{routes}</main>
        {!accountRoute && !startIntro && !adminRoute && !legalRoute && <Footer />}
      </>}
  </CompareContext.Provider>;
}

export default function App() {
  return <ToastProvider><GymsProvider><AuthProvider><SavedProvider><CoachFavoritesProvider><AppRouter><AppRoutes /></AppRouter></CoachFavoritesProvider></SavedProvider></AuthProvider></GymsProvider></ToastProvider>;
}
