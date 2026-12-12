import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, BadgeCheck, Bell, Building2, Check, Clock3, CreditCard, Dumbbell, ExternalLink, Inbox, LayoutDashboard, LogOut, Menu, RefreshCw, X } from 'lucide-react';
import { memberRequest } from '../../../services/memberApi';
import { useAuth } from '../../auth/context/AuthContext';
import { useToast } from '../../../shared/contexts/ToastContext';
import AdminReviewQueue from '../components/AdminReviewQueue';
import AdminGymProfiles from '../components/AdminGymProfiles';

const trainerFilters = [
  { value: 'pending', label: 'Needs review' },
  { value: 'approved', label: 'Approved' },
  { value: 'rejected', label: 'Rejected' },
];
const inquiryFilters = [
  { value: 'pending', label: 'New' },
  { value: 'under_review', label: 'Under review' },
  { value: 'onboarding_invited', label: 'Form sent' },
  { value: 'details_received', label: 'Details received' },
  { value: 'profile_setup', label: 'Profile setup' },
  { value: 'published', label: 'Published' },
  { value: 'declined', label: 'Declined' },
  { value: 'closed', label: 'Closed' },
];
const inquiryStatusLabels = {
  pending: 'New inquiry', under_review: 'Under review', onboarding_invited: 'Onboarding invited',
  details_received: 'Details received', profile_setup: 'Profile setup', published: 'Published',
  declined: 'Declined', closed: 'Closed',
};

function formatDate(value) {
  if (!value) return 'Date unavailable';
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

export default function AdminDashboard({ initialSection = 'overview' }) {
  const { user, demo } = useAuth();
  if (user?.role !== 'admin') {
    return <div className="container discovery-page support-page"><header className="discovery-heading"><h1>Admin access required</h1>
      <p>This page is available to Spotter administrators.</p></header><Link className="button button-secondary support-action" to="/">Return to Spotter</Link></div>;
  }
  return <AdminWorkspace key={user.id} initialSection={initialSection} demo={demo} user={user} />;
}

function AdminWorkspace({ initialSection, demo, user }) {
  const { logout } = useAuth();
  const navigate = useNavigate();
  const notify = useToast();
  const [section, setSection] = useState(initialSection);
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [trainerFilter, setTrainerFilter] = useState('pending');
  const [inquiryFilter, setInquiryFilter] = useState('pending');
  const [trainers, setTrainers] = useState([]);
  const [inquiries, setInquiries] = useState([]);
  const [planRequests, setPlanRequests] = useState([]);
  const [businessSubscriptions, setBusinessSubscriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');
  const [featureError, setFeatureError] = useState('');
  const [lastChecked, setLastChecked] = useState(null);
  const hasLoaded = useRef(false);
  const lastPendingIds = useRef({ trainers: new Set(), inquiries: new Set() });

  useEffect(() => setSection(initialSection), [initialSection]);
  useEffect(() => {
    if (!mobileNavOpen) return undefined;
    function closeOnEscape(event) {
      if (event.key === 'Escape') {
        setMobileNavOpen(false);
        document.getElementById('admin-mobile-nav-toggle')?.focus();
      }
    }
    document.addEventListener('keydown', closeOnEscape);
    return () => document.removeEventListener('keydown', closeOnEscape);
  }, [mobileNavOpen]);

  const load = useCallback(async ({ announce = true } = {}) => {
    const [trainerResult, inquiryResult] = await Promise.all([
      memberRequest('/admin/trainers'),
      memberRequest('/admin/partnership-inquiries'),
    ]);
    const [planState, subscriptionState] = await Promise.allSettled([
      memberRequest('/admin/business-plan-requests'),
      memberRequest('/admin/business-subscriptions'),
    ]);
    const nextPlanRequests = planState.status === 'fulfilled' && Array.isArray(planState.value) ? planState.value : [];
    const nextSubscriptions = subscriptionState.status === 'fulfilled' && Array.isArray(subscriptionState.value) ? subscriptionState.value : [];
    const featureErrors = [planState, subscriptionState].filter((result) => result.status === 'rejected')
      .map((result) => result.reason?.message || 'Could not load business plan tools.');
    const nextTrainers = Array.isArray(trainerResult) ? trainerResult : [];
    const nextInquiries = Array.isArray(inquiryResult) ? inquiryResult : [];
    const pendingTrainerIds = new Set(nextTrainers.filter((item) => item.verification_status === 'pending').map((item) => item.user_id));
    const pendingInquiryIds = new Set(nextInquiries.filter((item) => ['pending', 'under_review'].includes(item.status)).map((item) => item.id));
    if (announce && hasLoaded.current) {
      const newTrainers = [...pendingTrainerIds].filter((id) => !lastPendingIds.current.trainers.has(id)).length;
      const newInquiries = [...pendingInquiryIds].filter((id) => !lastPendingIds.current.inquiries.has(id)).length;
      const messages = [];
      if (newTrainers) messages.push(`${newTrainers} new trainer ${newTrainers === 1 ? 'profile' : 'profiles'}`);
      if (newInquiries) messages.push(`${newInquiries} new gym ${newInquiries === 1 ? 'inquiry' : 'inquiries'}`);
      if (messages.length) notify(`${messages.join(' and ')} need your review.`, 'info');
    }
    hasLoaded.current = true;
    lastPendingIds.current = { trainers: pendingTrainerIds, inquiries: pendingInquiryIds };
    setTrainers(nextTrainers);
    setInquiries(nextInquiries);
    setPlanRequests(nextPlanRequests);
    setBusinessSubscriptions(nextSubscriptions);
    setFeatureError(featureErrors.length ? [...new Set(featureErrors)].join(' ') : '');
    setLastChecked(new Date());
    setError('');
  }, [notify]);

  useEffect(() => {
    let active = true;
    const refresh = async (quiet = false) => {
      try {
        await load({ announce: !quiet });
      } catch (loadError) {
        if (active) setError(loadError.message || 'Could not load admin requests. Please try again.');
      } finally {
        if (active) setLoading(false);
      }
    };
    void refresh(true);
    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') void refresh(false);
    }, 60_000);
    return () => {
      active = false;
      window.clearInterval(timer);
    };
  }, [load]);

  const pendingTrainers = trainers.filter((item) => item.verification_status === 'pending').length;
  const pendingInquiries = inquiries.filter((item) => ['pending', 'under_review', 'onboarding_invited', 'details_received', 'profile_setup'].includes(item.status)).length;
  const newInquiries = inquiries.filter((item) => item.status === 'pending').length;
  const reviewingInquiries = inquiries.filter((item) => item.status === 'under_review').length;
  const pendingPlans = planRequests.filter((item) => item.status === 'pending').length;
  const totalPending = pendingTrainers + pendingInquiries + pendingPlans;
  const visibleTrainers = useMemo(() => trainers.filter((item) => item.verification_status === trainerFilter), [trainers, trainerFilter]);
  const visibleInquiries = useMemo(() => inquiries.filter((item) => item.status === inquiryFilter), [inquiries, inquiryFilter]);

  async function refreshNow() {
    setRefreshing(true);
    try {
      await load({ announce: false });
      notify('Admin requests are up to date.');
    } catch (loadError) {
      const message = loadError.message || 'Could not refresh requests. Please try again.';
      setError(message);
      notify(message, 'error');
    } finally {
      setRefreshing(false);
      setLoading(false);
    }
  }

  async function signOutAdmin() {
    if (!window.confirm('Are you sure you want to sign out?')) return;
    try { await logout(); navigate('/welcome', { replace: true }); }
    catch (e) { setError(e.message || 'Could not sign out. Please try again.'); }
  }

  function goBack() {
    if (section !== 'overview') {
      selectSection('overview');
      return;
    }
    if (window.history.state?.idx > 0) navigate(-1);
    else navigate('/welcome');
  }

  function selectSection(nextSection) {
    setSection(nextSection);
    if (!mobileNavOpen) return;
    setMobileNavOpen(false);
    window.requestAnimationFrame(() => document.getElementById('admin-mobile-nav-toggle')?.focus());
  }

  async function reviewPlanPayment(item, decision) {
    const key = `plan:${item.id}`; setBusyKey(key); setError('');
    try {
      await memberRequest(`/admin/business-plan-requests/${encodeURIComponent(item.id)}`, { method: 'PATCH', body: { status: decision } });
      await load({ announce: false });
      notify(`Payment ${decision}. The business owner was emailed.`, 'success');
    } catch (e) { setError(e.message || 'Could not review this payment.'); }
    finally { setBusyKey(''); }
  }

  async function setSubscriptionCancellation(subscription, cancel) {
    const label = subscription.display_name || subscription.user_id;
    const action = cancel ? 'schedule cancellation at the end of the paid period' : 'resume this subscription';
    if (!window.confirm(`Are you sure you want to ${action} for ${label}?`)) return;
    const key = `subscription:${subscription.user_id}`; setBusyKey(key); setError('');
    try {
      const result = await memberRequest(`/admin/business-subscriptions/${encodeURIComponent(subscription.user_id)}`, {
        method: 'PATCH', body: { action: cancel ? 'cancel_at_period_end' : 'resume' },
      });
      await load({ announce: false });
      notify(result?.emailDelivery ? 'Subscription updated and the business owner was emailed.' : 'Subscription updated. The owner email could not be sent.', result?.emailDelivery ? 'success' : 'info');
    } catch (e) { setError(e.message || 'Could not update this subscription.'); }
    finally { setBusyKey(''); }
  }

  async function reviewTrainer(trainer, status) {
    const key = `trainer:${trainer.user_id}`;
    setBusyKey(key);
    setError('');
    try {
      await memberRequest(`/admin/trainers/${trainer.user_id}`, { method: 'PATCH', body: { status } });
      await load({ announce: false });
      notify(`${trainer.display_name}'s profile was ${status}.`);
    } catch (actionError) {
      const message = actionError.message || 'Could not update this trainer profile.';
      setError(message);
      notify(message, 'error');
    } finally {
      setBusyKey('');
    }
  }

  async function reviewInquiry(inquiry, status) {
    const key = `inquiry:${inquiry.id}`;
    setBusyKey(key);
    setError('');
    try {
      const result = await memberRequest(`/admin/partnership-inquiries/${inquiry.id}`, { method: 'PATCH', body: { status } });
      await load({ announce: false });
      notify(result?.emailDelivery?.owner
        ? `Inquiry from ${inquiry.gym_name} marked ${inquiryStatusLabels[status] || status}. The owner was emailed.`
        : `Inquiry from ${inquiry.gym_name} marked ${inquiryStatusLabels[status] || status}. ${demo ? 'Demo update only. No email was sent.' : 'The email update could not be sent.'}`,
      result?.emailDelivery?.owner ? 'success' : 'info');
    } catch (actionError) {
      const message = actionError.message || 'Could not update this gym inquiry.';
      setError(message);
      notify(message, 'error');
    } finally {
      setBusyKey('');
    }
  }

  return <div className="admin-app-shell">
    <aside className="admin-sidebar">
      <div className="admin-sidebar-top">
        <Link className="admin-brand" to="/admin"><div className="admin-brand-name"><img src="/spotter-mark.png" alt="" /><strong>SPOTTER</strong></div><span>ADMIN CONTROL</span></Link>
        <button
          className="admin-mobile-nav-toggle"
          id="admin-mobile-nav-toggle"
          type="button"
          aria-label={mobileNavOpen ? 'Close navigation menu' : 'Open navigation menu'}
          aria-expanded={mobileNavOpen}
          aria-controls="admin-sidebar-nav"
          onClick={() => setMobileNavOpen((open) => !open)}
        >
          {mobileNavOpen ? <X size={17} aria-hidden="true" /> : <Menu size={17} aria-hidden="true" />}
          <span>{mobileNavOpen ? 'Close' : 'Menu'}</span>
        </button>
        <div className="admin-sidebar-account">
          <span>ADMIN ACCOUNT</span>
          <strong>{user?.name || 'Administrator'}</strong>
          <button type="button" onClick={signOutAdmin} aria-label="Sign out" title="Sign out"><LogOut size={17} aria-hidden="true" /></button>
        </div>
        <button
          className="admin-mobile-refresh-button"
          type="button"
          onClick={refreshNow}
          disabled={refreshing || loading}
          aria-label={refreshing ? 'Refreshing admin data' : 'Refresh admin data'}
          title={refreshing ? 'Refreshing' : 'Refresh'}
        >
          <RefreshCw size={17} className={refreshing ? 'is-spinning' : ''} aria-hidden="true" />
        </button>
      </div>
      <div className="admin-sidebar-label">WORKSPACE</div>
      <nav className={`admin-sidebar-nav${mobileNavOpen ? ' is-open' : ''}`} id="admin-sidebar-nav" aria-label="Admin workspace">
        <button type="button" className={section === 'overview' ? 'active' : ''} aria-current={section === 'overview' ? 'page' : undefined} onClick={() => selectSection('overview')}><LayoutDashboard size={18} aria-hidden="true" />Overview</button>
        <button type="button" className={section === 'gyms' ? 'active' : ''} aria-current={section === 'gyms' ? 'page' : undefined} onClick={() => selectSection('gyms')}><Building2 size={18} aria-hidden="true" />Gym profiles</button>
        <button type="button" className={section === 'inquiries' ? 'active' : ''} aria-current={section === 'inquiries' ? 'page' : undefined} onClick={() => selectSection('inquiries')}><Inbox size={18} aria-hidden="true" />Gym inquiries{pendingInquiries > 0 && <span aria-label={`${pendingInquiries} open inquiries`}>{pendingInquiries}</span>}</button>
        <button type="button" className={section === 'trainers' ? 'active' : ''} aria-current={section === 'trainers' ? 'page' : undefined} onClick={() => selectSection('trainers')}><BadgeCheck size={18} aria-hidden="true" />Coach approvals{pendingTrainers > 0 && <span aria-label={`${pendingTrainers} coach profiles awaiting approval`}>{pendingTrainers}</span>}</button>
        <button type="button" className={section === 'plans' ? 'active' : ''} aria-current={section === 'plans' ? 'page' : undefined} onClick={() => selectSection('plans')}><CreditCard size={18} aria-hidden="true" />Plans & payments{pendingPlans > 0 && <span aria-label={`${pendingPlans} payments awaiting review`}>{pendingPlans}</span>}</button>
        <Link className="admin-sidebar-public-link" to="/gyms" onClick={() => setMobileNavOpen(false)}><ExternalLink size={17} aria-hidden="true" />View public app</Link>
      </nav>
    </aside>
    <div className="admin-main-column">
      <header className="admin-topbar">
        <button type="button" className="admin-back-button" onClick={goBack} aria-label={section === 'overview' ? 'Go back' : 'Back to overview'} title={section === 'overview' ? 'Go back' : 'Back to overview'}>
          <ArrowLeft size={17} aria-hidden="true" /><span>Back</span>
        </button>
        <div className="admin-topbar-title"><span>SPOTTER OPERATIONS</span><h1>{section === 'overview' ? 'Admin dashboard' : section === 'gyms' ? 'Gym profiles' : section === 'inquiries' ? 'Gym inquiries' : section === 'trainers' ? 'Coach approvals' : 'Plans & payments'}</h1>
          {section === 'overview' && <p>Review incoming requests and move each queue forward.</p>}
        </div>
        <div className="admin-topbar-actions">
          <button className="admin-refresh-button" type="button" onClick={refreshNow} disabled={refreshing || loading}>
            <RefreshCw size={15} className={refreshing ? 'is-spinning' : ''} aria-hidden="true" />{refreshing ? 'Refreshing…' : 'Refresh'}
          </button>
        </div>
        <div className="admin-mobile-header-controls">
          <button
            className="admin-mobile-back-button"
            type="button"
            onClick={goBack}
            aria-label={section === 'overview' ? 'Go back' : 'Back to overview'}
            title={section === 'overview' ? 'Go back' : 'Back to overview'}
          >
            <ArrowLeft size={18} aria-hidden="true" />
          </button>
        </div>
        <div className="admin-topbar-info"><span>SPOTTER OPERATIONS</span><h1>{section === 'overview' ? 'Admin dashboard' : section === 'gyms' ? 'Gym profiles' : section === 'inquiries' ? 'Gym inquiries' : section === 'trainers' ? 'Coach approvals' : 'Plans & payments'}</h1>
          {section === 'overview' && <p>Review incoming requests and move each queue forward.</p>}
        </div>
      </header>
      <div className="admin-content admin-reviews">

    {error && <p className="form-error" role="alert">{error}</p>}
    {featureError && <p className="form-error" role="alert">Business plan payment and subscription tools are unavailable: {featureError} Apply the business tier and admin subscription migrations in Supabase, then refresh.</p>}

    {section !== 'overview' && <AdminAttentionBar
      loading={loading}
      error={error}
      featureError={featureError}
      totalPending={totalPending}
      pendingTrainers={pendingTrainers}
      pendingInquiries={pendingInquiries}
      pendingPlans={pendingPlans}
      lastChecked={lastChecked}
    />}

    {section === 'overview' && <section className="admin-overview" aria-labelledby="admin-overview-title">
      <div className="admin-summary-heading">
        <h2 id="admin-overview-title">Queue overview</h2>
        <p>Current items awaiting action across Spotter.</p>
      </div>
      <div className="admin-summary-strip" aria-label="Review queue summary">
        <article className="admin-summary-stat">
          <div className="admin-summary-label"><Dumbbell size={17} aria-hidden="true" /><span>Coach profiles</span></div>
          <div className="admin-summary-value"><strong>{pendingTrainers}</strong><small>{pendingTrainers ? 'Waiting for approval' : 'All reviewed'}</small></div>
          <button type="button" onClick={() => selectSection('trainers')}>Review profiles <span aria-hidden="true">→</span></button>
        </article>
        <article className="admin-summary-stat">
          <div className="admin-summary-label"><Inbox size={17} aria-hidden="true" /><span>Gym inquiries</span></div>
          <div className="admin-summary-value"><strong>{pendingInquiries}</strong><small>{pendingInquiries ? `${newInquiries} new · ${reviewingInquiries} in review` : 'All reviewed'}</small></div>
          <button type="button" onClick={() => selectSection('inquiries')}>View inquiries <span aria-hidden="true">→</span></button>
        </article>
        <article className="admin-summary-stat">
          <div className="admin-summary-label"><CreditCard size={17} aria-hidden="true" /><span>Plan payments</span></div>
          <div className="admin-summary-value"><strong>{pendingPlans}</strong><small>{pendingPlans ? 'Awaiting verification' : 'All reviewed'}</small></div>
          <button type="button" onClick={() => selectSection('plans')}>Review payments <span aria-hidden="true">→</span></button>
        </article>
      </div>
      <AdminAttentionBar
        loading={loading}
        error={error}
        featureError={featureError}
        totalPending={totalPending}
        pendingTrainers={pendingTrainers}
        pendingInquiries={pendingInquiries}
        pendingPlans={pendingPlans}
        lastChecked={lastChecked}
      />
      <AdminReviewQueue trainers={trainers} inquiries={inquiries} planRequests={planRequests} loading={loading} onOpenQueue={selectSection} />
    </section>}

    {section === 'gyms' && <AdminGymProfiles />}

    {section === 'plans' && <section className="admin-ops-section admin-plans-section" aria-labelledby="admin-plan-payments-title"><div className="admin-section-heading"><div><h2 id="admin-plan-payments-title">Coach plan payments and subscriptions</h2><p>Coach profiles stay private until a Better or Best payment is verified and the profile is approved. A verified payment runs for 30 days; cancellation keeps benefits active until the paid-through date.</p></div></div>
      {loading ? <p role="status">Loading payment requests…</p> : featureError && !planRequests.length ? <div className="admin-review-empty"><h2>Payment tools need setup.</h2><p>Run the business plan migrations in Supabase before reviewing these requests.</p></div> : !planRequests.length ? <div className="admin-review-empty"><h2>No business plan payments yet.</h2><p>Submitted requests will appear here for manual review.</p></div> : <div className="admin-review-list">{planRequests.map((item) => <article className="admin-review-card" key={item.id}>
        <div className="admin-review-heading"><div className="admin-review-avatar"><Building2 size={23} aria-hidden="true" /></div><div><span className={`admin-review-status status-${item.status}`}>{item.status}</span><h3>{item.tier} · ₱{Number(item.amount).toLocaleString()}</h3><p>Submitted {formatDate(item.submitted_at)}</p></div></div>
        <div className="admin-review-details"><div><strong>Business account</strong><span>{item.display_name || item.user_id}</span></div><div><strong>Email</strong>{item.email ? <a href={`mailto:${item.email}`}>{item.email}</a> : <span>Unavailable</span>}</div><div><strong>GCash reference</strong><span>{item.payment_reference}</span></div></div>
        {item.status === 'pending' && <div className="admin-review-actions"><button className="button" disabled={Boolean(busyKey)} onClick={() => reviewPlanPayment(item, 'approved')}>{busyKey === `plan:${item.id}` ? 'Updating…' : 'Verify & activate'}</button><button className="button button-secondary" disabled={Boolean(busyKey)} onClick={() => reviewPlanPayment(item, 'declined')}>Decline payment</button></div>}
      </article>)}</div>}
      <div className="admin-section-heading business-subscription-heading"><div><h2>Active business subscriptions</h2><p>Schedule cancellation at the end of a paid period or resume a scheduled cancellation.</p></div></div>
      {loading ? <p role="status">Loading active subscriptions…</p> : featureError && !businessSubscriptions.length ? <div className="admin-review-empty"><h2>Subscription controls need setup.</h2><p>Run the admin subscription migration in Supabase before managing cancellations.</p></div> : !businessSubscriptions.length ? <div className="admin-review-empty"><h2>No active subscriptions.</h2><p>Verified Better and Best plans appear here.</p></div> : <div className="admin-review-list">{businessSubscriptions.map((subscription) => {
        const key = `subscription:${subscription.user_id}`;
        const active = subscription.status === 'active' && new Date(subscription.current_period_end) > new Date();
        return <article className="admin-review-card" key={subscription.user_id}>
          <div className="admin-review-heading"><div className="admin-review-avatar"><Building2 size={23} aria-hidden="true" /></div><div><span className={`admin-review-status ${subscription.cancel_at_period_end ? 'status-pending' : 'status-approved'}`}>{subscription.cancel_at_period_end ? 'Cancellation scheduled' : 'Active'}</span><h3>{subscription.display_name} · {subscription.tier}</h3><p>Paid through {formatDate(subscription.current_period_end)}</p></div></div>
          <div className="admin-review-details"><div><strong>Email</strong>{subscription.email ? <a href={`mailto:${subscription.email}`}>{subscription.email}</a> : <span>Unavailable</span>}</div><div><strong>Renewal</strong><span>{subscription.cancel_at_period_end ? 'Will end after current period' : 'Manual · requires verified payment'}</span></div></div>
          {active && <div className="admin-review-actions">{subscription.cancel_at_period_end
            ? <button className="button" disabled={Boolean(busyKey)} onClick={() => setSubscriptionCancellation(subscription, false)}>{busyKey === key ? 'Updating…' : 'Resume subscription'}</button>
            : <button className="button button-secondary" disabled={Boolean(busyKey)} onClick={() => setSubscriptionCancellation(subscription, true)}>{busyKey === key ? 'Updating…' : 'Cancel at period end'}</button>}</div>}
        </article>;
      })}</div>}
    </section>}

    {section === 'trainers' && <section className="admin-ops-section" aria-labelledby="admin-trainers-title">
      <div className="admin-section-heading"><div><h2 id="admin-trainers-title">Coach profiles</h2><p>Approve a profile only after its Better or Best payment is active. Both payment verification and profile approval are required for public discovery.</p></div></div>
      <div className="admin-review-filters admin-coach-filters" aria-label="Filter trainer profiles">
        {trainerFilters.map((item) => <button type="button" key={item.value} className={trainerFilter === item.value ? 'active' : ''} aria-pressed={trainerFilter === item.value} onClick={() => setTrainerFilter(item.value)}>
          {item.label}{item.value === 'pending' && <span className="admin-review-count">{pendingTrainers}</span>}
        </button>)}
      </div>
      {loading ? <p role="status">Loading trainer profiles…</p> : !visibleTrainers.length ? <div className="admin-review-empty"><h2>{trainerFilter === 'pending' ? 'You’re all caught up.' : `No ${trainerFilter} profiles.`}</h2><p>{trainerFilter === 'pending' ? 'New trainer profiles will appear here.' : 'Profiles with this status will appear here.'}</p></div> :
        <div className="admin-review-list">{visibleTrainers.map((trainer) => {
          const key = `trainer:${trainer.user_id}`;
          return <article className="admin-review-card" key={trainer.user_id}>
            <div className="admin-review-heading">
              {trainer.avatar_url ? <img src={trainer.avatar_url} alt="" /> : <div className="admin-review-avatar" aria-hidden="true">{trainer.display_name.slice(0, 1).toUpperCase()}</div>}
              <div><span className={`admin-review-status status-${trainer.verification_status}`}>{trainer.verification_status}</span><h3>{trainer.display_name}</h3><p>Updated {formatDate(trainer.updated_at)}</p></div>
            </div>
            <p className="admin-review-bio">{trainer.bio || 'No bio provided.'}</p>
            <div className="admin-review-details">
              <div><strong>Specialties</strong><span>{trainer.specialties?.length ? trainer.specialties.join(', ') : 'Not provided'}</span></div>
              <div><strong>Service areas</strong><span>{trainer.service_areas?.length ? trainer.service_areas.join(', ') : 'Not provided'}</span></div>
              <div><strong>Public listing plan</strong><span>{trainer.businessPlan ? `${trainer.businessPlan.tier} · active through ${formatDate(trainer.businessPlan.current_period_end)}` : 'Good · free · not listed'}</span></div>
            </div>
            <div className="admin-review-actions">
              {trainer.verification_status !== 'approved' && <button className="button" disabled={Boolean(busyKey) || !trainer.businessPlan} onClick={() => reviewTrainer(trainer, 'approved')}><Check size={16} />{busyKey === key ? 'Updating…' : trainer.businessPlan ? 'Approve & list profile' : 'Payment required before approval'}</button>}
              {trainer.verification_status !== 'rejected' && <button className="button button-secondary" disabled={Boolean(busyKey)} onClick={() => reviewTrainer(trainer, 'rejected')}><X size={16} />{busyKey === key ? 'Updating…' : 'Reject profile'}</button>}
            </div>
          </article>;
        })}</div>}
    </section>}

    {section === 'inquiries' && <section className="admin-ops-section" aria-labelledby="admin-inquiries-title">
      <div className="admin-section-heading"><div><h2 id="admin-inquiries-title">Gym partnership inquiries</h2><p>Move each free inquiry through review and the external Google Form. Once details and payment are received, manually record the application in Gym profiles; only verified Better or Best applications can be published.</p></div></div>
      <div className="admin-review-filters admin-inquiry-filters" aria-label="Filter gym inquiries">
        {inquiryFilters.map((item) => <button type="button" key={item.value} className={inquiryFilter === item.value ? 'active' : ''} aria-pressed={inquiryFilter === item.value} onClick={() => setInquiryFilter(item.value)}>
          {item.label}{item.value === 'pending' && <span className="admin-review-count">{newInquiries}</span>}{item.value === 'under_review' && <span className="admin-review-count">{reviewingInquiries}</span>}
        </button>)}
      </div>
      {loading ? <p role="status">Loading gym inquiries…</p> : !visibleInquiries.length ? <div className="admin-review-empty"><h2>{inquiryFilter === 'pending' ? 'No new inquiries.' : `No ${inquiryStatusLabels[inquiryFilter]?.toLowerCase() || inquiryFilter} inquiries.`}</h2><p>New gym partnership submissions will appear here.</p></div> :
        <div className="admin-review-list">{visibleInquiries.map((inquiry) => {
          const key = `inquiry:${inquiry.id}`;
          return <article className="admin-review-card admin-inquiry-card" key={inquiry.id}>
            <div className="admin-review-heading">
              <div className="admin-review-avatar"><Building2 size={23} aria-hidden="true" /></div>
              <div><span className={`admin-review-status status-${inquiry.status === 'declined' ? 'rejected' : inquiry.status}`}>{inquiryStatusLabels[inquiry.status] || inquiry.status}</span><h3>{inquiry.gym_name}</h3><p>Received {formatDate(inquiry.created_at)}{inquiry.reviewed_at ? ` · updated ${formatDate(inquiry.reviewed_at)}` : ''}</p></div>
            </div>
            <div className="admin-review-details">
              <div><strong>Contact</strong><span>{inquiry.contact_name}</span></div>
              <div><strong>Email</strong><a href={`mailto:${inquiry.email}`}>{inquiry.email}</a></div>
              <div><strong>Phone</strong><span>{inquiry.phone || 'Not provided'}</span></div>
              <div><strong>Area</strong><span>{inquiry.location}</span></div>
            </div>
            {inquiry.message && <p className="admin-review-bio">{inquiry.message}</p>}
            <div className="admin-review-actions">
              {inquiry.status === 'pending' && <button className="button button-secondary" disabled={Boolean(busyKey)} onClick={() => reviewInquiry(inquiry, 'under_review')}><Clock3 size={16} />{busyKey === key ? 'Updating…' : 'Start review'}</button>}
              {inquiry.status === 'under_review' && <button className="button" disabled={Boolean(busyKey)} onClick={() => reviewInquiry(inquiry, 'onboarding_invited')}><Check size={16} />{busyKey === key ? 'Updating…' : 'Mark form sent'}</button>}
              {inquiry.status === 'onboarding_invited' && <button className="button" disabled={Boolean(busyKey)} onClick={() => reviewInquiry(inquiry, 'details_received')}><Check size={16} />{busyKey === key ? 'Updating…' : 'Mark details received'}</button>}
              {inquiry.status === 'details_received' && <button className="button" disabled={Boolean(busyKey)} onClick={() => reviewInquiry(inquiry, 'profile_setup')}><Check size={16} />{busyKey === key ? 'Updating…' : 'Start profile setup'}</button>}
              {inquiry.status === 'profile_setup' && <button className="button button-secondary" disabled={Boolean(busyKey)} onClick={() => reviewInquiry(inquiry, 'closed')}><Check size={16} />{busyKey === key ? 'Updating…' : 'Close inquiry'}</button>}
              {['pending', 'under_review', 'onboarding_invited', 'details_received', 'profile_setup'].includes(inquiry.status) && <button className="button button-secondary" disabled={Boolean(busyKey)} onClick={() => reviewInquiry(inquiry, 'declined')}><X size={16} />{busyKey === key ? 'Updating…' : 'Decline'}</button>}
              {inquiry.status === 'onboarding_invited' && <button className="button button-secondary" disabled={Boolean(busyKey)} onClick={() => reviewInquiry(inquiry, 'closed')}><X size={16} />{busyKey === key ? 'Updating…' : 'Close inquiry'}</button>}
              {['declined', 'closed'].includes(inquiry.status) && <button className="button button-secondary" disabled={Boolean(busyKey)} onClick={() => reviewInquiry(inquiry, 'under_review')}><Clock3 size={16} />{busyKey === key ? 'Updating…' : 'Reopen review'}</button>}
            </div>
          </article>;
        })}</div>}
    </section>}
      </div>
    </div>
  </div>;
}

function AdminAttentionBar({ loading, error, featureError, totalPending, pendingTrainers, pendingInquiries, pendingPlans, lastChecked }) {
  const title = loading
    ? 'Checking for new requests…'
    : error && !lastChecked
      ? 'Could not check for new requests'
      : featureError
        ? 'Some business queues need setup'
        : totalPending
          ? `${totalPending} ${totalPending === 1 ? 'item needs' : 'items need'} your attention`
          : 'You’re all caught up';
  const description = loading
    ? 'Loading the latest submissions.'
    : `${pendingTrainers} coach profiles · ${pendingInquiries} open gym inquiries${featureError ? ' · business payment queues unavailable' : ` · ${pendingPlans} plan payments`}${lastChecked ? ` · checked ${lastChecked.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : ''}`;
  const needsAttention = Boolean(totalPending || featureError || (error && !lastChecked));

  return <div className={`admin-attention-bar${needsAttention ? ' has-pending' : ' all-clear'}`} role="status" aria-live="polite">
    <span className="admin-attention-icon"><Bell size={18} aria-hidden="true" /></span>
    <div className="admin-attention-copy"><strong>{title}</strong><span>{description}</span></div>
  </div>;
}
