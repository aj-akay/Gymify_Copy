import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Check, Sparkles } from 'lucide-react';
import { memberRequest } from '../../../services/memberApi';
import { useAuth } from '../../auth/context/AuthContext';

const discoveryBenefits = ['Browse gyms and verified coaches', 'Save and compare gyms'];

function PlanCard({ premium = false, current, children }) {
  const label = premium ? 'Premium' : 'Free';
  return <article className={'profile-panel support-plan' + (premium ? ' support-plan-premium' : '')}>
    <header><h2>{premium && <Sparkles size={19} aria-hidden="true" />}{label}</h2>
      {current && <span className="support-chip">Current plan</span>}
    </header>
    <p className="support-price"><strong>{premium ? '₱175' : '₱0'}</strong> {premium ? 'for 30 days' : 'ongoing'}</p>
    <p className="support-plan-note">{premium ? 'One-time payment · Renew manually' : 'Free to use whenever you need it'}</p>
    <div className="support-plan-limit"><strong>{premium ? 20 : 5}</strong><span>combined coach connection or session requests per month</span></div>
    <ul>{discoveryBenefits.map((benefit) => <li key={benefit}><Check size={17} aria-hidden="true" />{benefit}</li>)}</ul>
    <div className="support-plan-action">{children}</div>
  </article>;
}

export default function Plans() {
  const { user, subscription, refreshAccount, demo } = useAuth();
  const { search } = useLocation();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const premium = subscription?.tier === 'premium' && ['active', 'trialing'].includes(subscription.status);
  const checkoutStatus = demo ? null : new URLSearchParams(search).get('checkout');

  async function openBilling() {
    if (user?.role !== 'gym_goer' || demo || busy) return;
    setBusy('checkout');
    setError('');
    setNotice('');
    try {
      const { url } = await memberRequest('/billing/checkout', { method: 'POST' });
      window.location.assign(url);
    } catch (requestError) {
      setError(requestError.message || 'Could not open checkout. Try again.');
      setBusy('');
    }
  }

  async function refreshPlan() {
    if (demo || busy) return;
    setBusy('refresh');
    setError('');
    setNotice('');
    try {
      await refreshAccount();
      setNotice('Your plan status was refreshed.');
    } catch (requestError) {
      setError(requestError.message || 'Could not refresh your plan. Try again.');
    } finally {
      setBusy('');
    }
  }

  return <div className="container discovery-page support-page plan-selection">
    <header className="discovery-heading"><h1>Choose your GYMIFY plan</h1><p>Explore for free, or get a 30-day Premium pass for a higher coach request limit.</p></header>
    {import.meta.env.DEV && demo && <p className="form-notice">Development demo · Payments are disabled.</p>}
    {checkoutStatus === 'success' && <div className="discovery-status" role="status">
      <p>{premium ? 'Premium is active. Refresh your plan to see any extension from this payment.' : 'PayMongo is confirming your payment. Premium starts after confirmation.'}</p>
      <button type="button" className="text-link" onClick={refreshPlan} disabled={Boolean(busy)}>{busy === 'refresh' ? 'Refreshing…' : 'Refresh status'}</button>
    </div>}
    {checkoutStatus === 'cancelled' && <p className="form-notice" role="status">You returned from a cancelled checkout. Your current plan is shown below.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="form-success" role="status">{notice}</p>}
    {user && <p className="support-current-plan">Your plan <strong>{premium ? 'Premium' : 'Free'}</strong>
      {premium && subscription.current_period_end && <span>Access through {new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' }).format(new Date(subscription.current_period_end))}</span>}
    </p>}
    <div className="support-plan-grid">
      <PlanCard current={Boolean(user) && !premium}>
        {!user && <Link className="button button-secondary" to="/signup?next=%2Fplans">Create a free account</Link>}
        {user && <Link className="button button-secondary" to="/gyms">Explore gyms</Link>}
      </PlanCard>
      <PlanCard premium current={Boolean(user) && premium}>
        <p className="support-plan-note">Pay via PayMongo with GCash, card, Maya, or QR Ph.</p>
        {!user && <Link className="button" to="/signup?next=%2Fplans">Create an account to continue</Link>}
        {user?.role === 'gym_goer' && <button type="button" className="button" disabled={Boolean(busy) || demo} onClick={openBilling}>
          {busy === 'checkout' ? 'Opening secure checkout…' : premium ? 'Add 30 days · ₱175' : 'Get Premium · ₱175'}
        </button>}
        {user && user.role !== 'gym_goer' && <p className="support-plan-note">Premium passes are available to gym-goer accounts.</p>}
      </PlanCard>
    </div>
    <p className="support-footnote">Premium covers GYMIFY app access. Arrange gym memberships and training fees directly with the gym or coach.</p>
  </div>;
}
