import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { Check, Sparkles, X } from 'lucide-react';
import { memberRequest } from '../../../services/memberApi';
import { useAuth } from '../../auth/context/AuthContext';

const coachTiers = [
  {
    name: 'Good', audience: 'Free · profile draft', price: '₱0', period: 'forever', action: 'signup',
    description: 'Create your coach account and work on a private profile draft.',
    features: ['Free coach account and profile editing', 'Profile stays private on Good', 'No public listing until Better or Best is paid and verified'],
  },
  {
    name: 'Better', audience: 'For growing businesses', price: '₱1,500', period: 'per month', featured: true,
    description: 'Get an approved public listing and build your coaching presence.',
    features: ['Public coach listing after payment verification and profile approval', 'Enhanced profile with programs and services', 'Priority visibility in search and discovery', 'Profile performance and engagement analytics', 'Promotional opportunities'],
  },
  {
    name: 'Best', audience: 'For established teams', price: '₱2,500', period: 'per month',
    description: 'More visibility and room to showcase your coaching business.',
    features: ['Everything in Better', 'Premium featured placement', 'Advanced profile analytics', 'Expanded portfolio and service showcases', 'Priority promotional visibility'],
  },
];

const gymTiers = [
  {
    name: 'Good', audience: 'Free · browse and inquire', price: '₱0', period: 'forever', action: 'inquiry',
    description: 'Browse Spotter and ask about partnering with no account or fee.',
    features: ['Browse gyms and coaches for free', 'Send a free gym partnership inquiry', 'No gym profile is built or listed on Good', 'Pay Better or Best to create and display a gym profile'],
  },
  {
    name: 'Better', audience: 'For growing gyms', price: '₱1,500', period: 'per month', action: 'inquiry', featured: true,
    description: 'A paid, admin-managed gym listing for local discovery.',
    features: ['Gym profile built after payment verification', 'Public listing while the plan is active', 'Show facilities, rates, services, and hours', 'Profile performance and engagement analytics'],
  },
  {
    name: 'Best', audience: 'For established gyms', price: '₱2,500', period: 'per month', action: 'inquiry',
    description: 'More room to showcase your gym and stand out.',
    features: ['Everything in Better', 'Premium featured placement', 'Expanded profile showcases', 'Advanced profile analytics and promotional visibility'],
  },
];

function GcashDialog({ tier, user, onClose, onSubmit, busy, error, canSubmit }) {
  if (!tier) return null;
  const qrImage = import.meta.env.VITE_GCASH_QR_IMAGE || '/gcash-qr.png';
  const recipient = import.meta.env.VITE_GCASH_RECIPIENT_NAME || 'AR**N F.';
  const number = import.meta.env.VITE_GCASH_RECIPIENT_NUMBER || '';
  return <div className="plan-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="plan-payment-modal" role="dialog" aria-modal="true" aria-labelledby="gcash-title">
      <button className="plan-modal-close" type="button" onClick={onClose} aria-label="Close payment instructions"><X size={19} /></button>
      <span className="plan-modal-kicker">GCash · monthly plan</span>
      <h2 id="gcash-title">Pay for {tier.name}</h2>
      <p className="plan-modal-amount">{tier.price}<span> / month</span></p>
      {qrImage && canSubmit ? <img className="gcash-qr" src={qrImage} alt="Spotter GCash payment QR code" /> : !qrImage ?
        <div className="gcash-qr-empty" role="status"><strong>GCash QR not configured</strong><span>Add your GCash QR image to enable scanning.</span></div> : null}
      {canSubmit && (recipient || number) && <div className="gcash-recipient"><span>Send payment to</span><strong>{recipient || 'Spotter'}</strong>{number && <span>{number}</span>}</div>}
      {qrImage && canSubmit ? <>
        <ol className="gcash-steps"><li>Scan the QR code in GCash and pay the monthly amount above.</li><li>Keep your payment confirmation and reference number.</li><li>Send the confirmation to Spotter support to request plan activation.</li></ol>
        <form className="stack-form" onSubmit={(event) => { event.preventDefault(); onSubmit(tier, new FormData(event.currentTarget).get('paymentReference')); }}>
          <label>GCash reference number<input name="paymentReference" required minLength={6} maxLength={100} autoComplete="off" /></label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <button className="button" type="submit" disabled={busy}>{busy ? 'Sending for review…' : 'Submit payment for review'}</button>
        </form>
        <p className="plan-payment-note">Your plan activates for 30 days after Spotter verifies the payment. GCash plans renew manually; there is no automatic charge. Keep your GCash receipt in case we need to confirm it.</p>
      </> : qrImage ? <p className="plan-payment-note">Coach subscriptions require a coach account. <Link to="/signup?role=trainer">{user ? 'Create a coach account' : 'Create a free coach account'}</Link> to continue.</p>
        : <p className="plan-payment-note">Payment is unavailable until a real GCash QR image and recipient details are configured by Spotter.</p>}
    </section>
  </div>;
}

function BusinessPlanCard({ tier, onChoose }) {
  return <article className={'profile-panel business-plan-card' + (tier.featured ? ' business-plan-featured' : '')}>
    {tier.featured && <span className="business-plan-badge">Most popular</span>}
    <header><div><span className="business-plan-audience">{tier.audience}</span><h2>{tier.name}</h2></div>{tier.featured && <Sparkles size={21} aria-hidden="true" />}</header>
    <p className="business-plan-price"><strong>{tier.price}</strong><span>{tier.period}</span></p>
    <p className="business-plan-description">{tier.description}</p>
    <ul>{tier.features.map((feature) => <li key={feature}><Check size={17} aria-hidden="true" />{feature}</li>)}</ul>
    {tier.action === 'signup'
      ? <Link className="button button-secondary" to="/signup?role=trainer&next=%2Ftrainer%2Fdashboard">Start a free coach profile</Link>
      : tier.action === 'inquiry'
        ? <Link className="button button-secondary" to="/partners#partner-inquiry">{tier.name === 'Good' ? 'Send a free inquiry' : `Apply for ${tier.name}`}</Link>
        : <button className="button" type="button" onClick={() => onChoose(tier)}>Pay with GCash</button>}
  </article>;
}

export default function Plans() {
  const { user, subscription, refreshAccount, demo } = useAuth();
  const { search } = useLocation();
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [selectedTier, setSelectedTier] = useState(null);
  const [businessPlan, setBusinessPlan] = useState(null);
  const [audience, setAudience] = useState(user?.role === 'trainer' ? 'coach' : 'gym');
  const [paymentBusy, setPaymentBusy] = useState(false);
  const premium = subscription?.tier === 'premium' && ['active', 'trialing'].includes(subscription.status);
  const checkoutStatus = demo ? null : new URLSearchParams(search).get('checkout');

  useEffect(() => {
    if (user?.role === 'trainer') setAudience('coach');
  }, [user?.role]);

  useEffect(() => {
    if (!user || user.role !== 'trainer' || demo) return;
    memberRequest('/me/business-plan').then(setBusinessPlan).catch((e) => setError(e.message || 'Could not load business plan status.'));
  }, [user?.id, user?.role, demo]);

  async function submitBusinessPayment(tier, paymentReference) {
    if (demo || !user || user.role !== 'trainer') {
      setError('Sign in with a coach account before requesting a public listing plan.'); return;
    }
    setPaymentBusy(true); setError(''); setNotice('');
    try {
      await memberRequest('/me/business-plan-requests', { method: 'POST', body: { tier: tier.name.toLowerCase(), paymentReference: String(paymentReference || '').trim() } });
      const latest = await memberRequest('/me/business-plan'); setBusinessPlan(latest); setSelectedTier(null);
      setNotice('Payment reference sent. Spotter will review it and email you when your plan is approved or declined.');
    } catch (e) { setError(e.message || 'Could not submit your payment for review.'); }
    finally { setPaymentBusy(false); }
  }

  async function openBilling() {
    if (user?.role !== 'gym_goer' || demo || busy) return;
    setBusy('checkout'); setError(''); setNotice('');
    try {
      const { url } = await memberRequest('/billing/checkout', { method: 'POST' });
      window.location.assign(url);
    } catch (requestError) {
      setError(requestError.message || 'Could not open checkout. Try again.'); setBusy('');
    }
  }

  async function refreshPlan() {
    if (demo || busy) return;
    setBusy('refresh'); setError(''); setNotice('');
    try { await refreshAccount(); setNotice('Your plan status was refreshed.'); }
    catch (requestError) { setError(requestError.message || 'Could not refresh your plan. Try again.'); }
    finally { setBusy(''); }
  }

  const visibleTiers = audience === 'coach' ? coachTiers : gymTiers;

  return <div className="container discovery-page support-page plan-selection">
    <header className="discovery-heading"><span className="business-plan-eyebrow">Spotter FOR FITNESS BUSINESSES</span><h1>Plans for coaches and gyms</h1><p>Gym-goers browse Spotter for free. Coaches and gym owners have separate paths to public business listings.</p></header>
    <aside className="profile-panel plan-audience-note">
      <strong>For gym-goers</strong>
      <p>You can browse gyms and coaches with Spotter for free. Gym-goer Premium is optional and separate from coach and gym-owner plans.</p>
    </aside>
    <div className="business-plan-audience-switch" role="group" aria-label="Choose business plan audience">
      <button type="button" className={audience === 'coach' ? 'active' : ''} aria-pressed={audience === 'coach'} onClick={() => setAudience('coach')}>Coach plans</button>
      <button type="button" className={audience === 'gym' ? 'active' : ''} aria-pressed={audience === 'gym'} onClick={() => setAudience('gym')}>Gym Owner plans</button>
    </div>
    <p className="plan-audience-description">{audience === 'coach'
      ? 'Coaches can create a private profile for free. A Better or Best plan must be verified and the profile approved before it is listed.'
      : 'Gym owners can browse and send inquiries for free without an account. A paid Better or Best plan is required before Spotter builds and publishes a gym profile.'}</p>
    <div className="business-plan-grid">{visibleTiers.map((tier) => <BusinessPlanCard key={tier.name} tier={tier} onChoose={setSelectedTier} />)}</div>
    {user?.role === 'trainer' && <section className="profile-panel business-plan-status"><h2>Your business plan</h2>
      <p>{businessPlan?.plan?.tier ? `${businessPlan.plan.tier} is active through ${new Date(businessPlan.plan.current_period_end).toLocaleDateString('en-PH')}.${businessPlan.plan.cancel_at_period_end ? ' Cancellation is scheduled; access remains active until then.' : ''}` : 'Good · Free plan'}</p>
      {businessPlan?.latestRequest && <p>Latest payment request: <strong>{businessPlan.latestRequest.tier}</strong> · <span className={`support-chip status-${businessPlan.latestRequest.status}`}>{businessPlan.latestRequest.status}</span>{businessPlan.latestRequest.status === 'pending' && ' — awaiting admin review'}</p>}
    </section>}
    <p className="business-plan-arpu"><strong>Better is ₱1,500 per month</strong> — our main plan for growing gyms and coaches.</p>
    {error && <p className="form-error" role="alert">{error}</p>}
    {notice && <p className="form-success" role="status">{notice}</p>}
    {user && user.role === 'gym_goer' && <section className="consumer-plan-panel">
      <div><h2>Optional gym-goer Premium</h2><p>Your gym-goer account can stay on the free plan. Premium is a separate, optional upgrade from the business tiers above.</p></div>
      <div className="consumer-plan-status"><strong>{premium ? 'Premium · ₱175 / 30 days' : 'Free · ₱0'}</strong>{premium && subscription.current_period_end && <span>Access through {new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeZone: 'Asia/Manila' }).format(new Date(subscription.current_period_end))}</span>}</div>
      {checkoutStatus === 'success' && <p role="status">{premium ? 'Premium is active. Refresh your plan to see any extension from this payment.' : 'PayMongo is confirming your payment. Premium starts after confirmation.'}</p>}
      {checkoutStatus === 'cancelled' && <p role="status">You returned from a cancelled checkout.</p>}
      <div className="consumer-plan-actions"><button type="button" className="button button-secondary" onClick={refreshPlan} disabled={Boolean(busy) || demo}>{busy === 'refresh' ? 'Refreshing…' : 'Refresh plan status'}</button>{!premium && <button type="button" className="button" onClick={openBilling} disabled={Boolean(busy) || demo}>{busy === 'checkout' ? 'Opening secure checkout…' : 'Get Premium · ₱175'}</button>}</div>
      {demo && import.meta.env.DEV && <small>Development demo · Payments are disabled.</small>}
    </section>}
    <p className="support-footnote">Monthly business plans are for gym owners and fitness coaches. Gym memberships and coaching fees are arranged directly between businesses and their customers.</p>
    <GcashDialog tier={selectedTier} user={user} onClose={() => setSelectedTier(null)} onSubmit={submitBusinessPayment} busy={paymentBusy} error={error}
      canSubmit={!demo && user?.role === 'trainer'} />
  </div>;
}
