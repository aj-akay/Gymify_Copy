import { useState } from 'react';
import { BadgeCheck, Building2, Check, X } from 'lucide-react';
import { memberRequest } from '../../../services/memberApi';

const emptyApplication = {
  gymName: '', contactName: '', email: '', phone: '', location: '',
  tier: 'better', paymentReference: '',
};

function formatDate(value) {
  if (!value) return 'Date unavailable';
  return new Date(value).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' });
}

function isActive(subscription) {
  return subscription?.status === 'active' && new Date(subscription.current_period_end) > new Date();
}

export default function AdminGymApplications({ applications, loading, loadError, onRefresh, onCreateProfile }) {
  const [values, setValues] = useState(emptyApplication);
  const [showForm, setShowForm] = useState(false);
  const [busyKey, setBusyKey] = useState('');
  const [error, setError] = useState('');

  function update(name, value) {
    setValues((current) => ({ ...current, [name]: value }));
  }

  async function recordApplication(event) {
    event.preventDefault();
    setBusyKey('new-application');
    setError('');
    try {
      await memberRequest('/admin/gym-applications', {
        method: 'POST',
        body: { ...values, paymentReference: values.paymentReference.trim() },
      });
      setValues(emptyApplication);
      setShowForm(false);
      await onRefresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not record this gym application.');
    } finally {
      setBusyKey('');
    }
  }

  async function reviewPayment(request, status) {
    const key = `payment:${request.id}`;
    setBusyKey(key);
    setError('');
    try {
      await memberRequest(`/admin/gym-plan-requests/${encodeURIComponent(request.id)}`, {
        method: 'PATCH', body: { status },
      });
      await onRefresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not review this gym payment.');
    } finally {
      setBusyKey('');
    }
  }

  async function recordRenewal(event, application) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const key = `renewal:${application.id}`;
    setBusyKey(key);
    setError('');
    try {
      await memberRequest(`/admin/gym-applications/${encodeURIComponent(application.id)}/plan-requests`, {
        method: 'POST',
        body: { tier: form.tier, paymentReference: form.paymentReference.trim() },
      });
      await onRefresh();
    } catch (requestError) {
      setError(requestError.message || 'Could not record this renewal payment.');
    } finally {
      setBusyKey('');
    }
  }

  return <section className="admin-ops-section admin-gym-applications" aria-labelledby="admin-gym-applications-title">
    <div className="admin-section-heading">
      <div>
        <h2 id="admin-gym-applications-title">Gym applications</h2>
        <p>After the external Google Form is completed, manually record the application and GCash reference here. Verify payment before building and publishing its profile. Gym owners do not need Spotter accounts.</p>
      </div>
      <button className="button button-secondary" type="button" onClick={() => setShowForm((open) => !open)} aria-expanded={showForm}>
        {showForm ? 'Close form' : 'Record application'}
      </button>
    </div>

    {showForm && <form className="profile-panel stack-form" onSubmit={recordApplication} aria-busy={busyKey === 'new-application'}>
      <h3>Record an external application</h3>
      <div className="form-grid">
        <label>Gym name<input required maxLength={120} value={values.gymName} onChange={(event) => update('gymName', event.target.value)} /></label>
        <label>Contact person<input required maxLength={80} value={values.contactName} onChange={(event) => update('contactName', event.target.value)} /></label>
        <label>Email address<input required type="email" maxLength={254} value={values.email} onChange={(event) => update('email', event.target.value)} /></label>
        <label>Phone number <span className="optional">(optional)</span><input type="tel" maxLength={30} value={values.phone} onChange={(event) => update('phone', event.target.value)} /></label>
      </div>
      <label>Gym location<input required maxLength={250} value={values.location} onChange={(event) => update('location', event.target.value)} /></label>
      <div className="form-grid">
        <label>Paid plan
          <select value={values.tier} onChange={(event) => update('tier', event.target.value)}>
            <option value="better">Better · ₱1,500/month</option>
            <option value="best">Best · ₱2,500/month</option>
          </select>
        </label>
        <label>GCash reference number<input required minLength={4} maxLength={100} value={values.paymentReference} onChange={(event) => update('paymentReference', event.target.value)} /></label>
      </div>
      {error && <p className="form-error" role="alert">{error}</p>}
      {loadError && <p className="form-error" role="alert">{loadError}</p>}
      <button className="button" type="submit" disabled={Boolean(busyKey)}>{busyKey === 'new-application' ? 'Recording…' : 'Save application for payment review'}</button>
    </form>}

    {error && !showForm && <p className="form-error" role="alert">{error}</p>}
    {loadError && !showForm && <p className="form-error" role="alert">{loadError}</p>}
    {loading ? <p role="status">Loading gym applications…</p>
      : !applications.length ? <div className="admin-review-empty"><h3>No gym applications recorded.</h3><p>Manually add one after reviewing the external form and payment details.</p></div>
        : <div className="admin-review-list">{applications.map((application) => {
          const request = application.latestRequest;
          const active = isActive(application.subscription);
          const pendingRequest = request?.status === 'pending';
          const canBuildProfile = application.application_status === 'approved' && active && !application.gym_id;
          const canRecordPayment = !pendingRequest && ['pending', 'approved'].includes(application.application_status);
          return <article className="admin-review-card" key={application.id}>
            <div className="admin-review-heading">
              <div className="admin-review-avatar"><Building2 size={23} aria-hidden="true" /></div>
              <div>
                <span className={`admin-review-status status-${application.application_status}`}>{application.application_status}</span>
                <h3>{application.gym_name}</h3>
                <p>Recorded {formatDate(application.created_at)}</p>
              </div>
            </div>
            <div className="admin-review-details">
              <div><strong>Contact</strong><span>{application.contact_name}</span></div>
              <div><strong>Email</strong><a href={`mailto:${application.email}`}>{application.email}</a></div>
              <div><strong>Phone</strong><span>{application.phone || 'Not provided'}</span></div>
              <div><strong>Location</strong><span>{application.location}</span></div>
              {request && <div><strong>Payment</strong><span>{request.tier} · ₱{Number(request.amount).toLocaleString()} · {request.status}</span></div>}
              {request && <div><strong>GCash reference</strong><span>{request.payment_reference}</span></div>}
              {application.subscription && <div><strong>Paid through</strong><span>{formatDate(application.subscription.current_period_end)}</span></div>}
              {application.gym_id && <div><strong>Gym profile</strong><span>{application.gym_id}</span></div>}
            </div>
            {pendingRequest && <div className="admin-review-actions">
              <button className="button" type="button" disabled={Boolean(busyKey)} onClick={() => reviewPayment(request, 'approved')}>
                <BadgeCheck size={16} aria-hidden="true" />{busyKey === `payment:${request.id}` ? 'Updating…' : 'Verify & approve'}
              </button>
              <button className="button button-secondary" type="button" disabled={Boolean(busyKey)} onClick={() => reviewPayment(request, 'declined')}>
                <X size={16} aria-hidden="true" />Decline payment
              </button>
            </div>}
            {canBuildProfile && <div className="admin-review-actions">
              <button className="button" type="button" onClick={() => onCreateProfile(application)}><Check size={16} aria-hidden="true" />Build and publish profile</button>
            </div>}
            {application.gym_id && <p className="form-success" role="status">Gym profile linked. {active ? 'Listing is active.' : 'Listing is hidden until a Better or Best renewal is verified.'}</p>}
            {canRecordPayment && <form className="stack-form" onSubmit={(event) => recordRenewal(event, application)}>
              <h4>{application.gym_id ? 'Record a renewal' : request?.status === 'declined' ? 'Resubmit payment for review' : 'Record plan payment'}</h4>
              <div className="form-grid">
                <label>Plan<select name="tier" defaultValue={application.subscription?.tier || request?.tier || 'better'}>
                  <option value="better">Better · ₱1,500/month</option><option value="best">Best · ₱2,500/month</option>
                </select></label>
                <label>GCash reference<input name="paymentReference" required minLength={4} maxLength={100} /></label>
              </div>
              <button className="button button-secondary" type="submit" disabled={Boolean(busyKey)}>
                {busyKey === `renewal:${application.id}` ? 'Recording…' : 'Record renewal for review'}
              </button>
            </form>}
          </article>;
        })}</div>}
  </section>;
}
