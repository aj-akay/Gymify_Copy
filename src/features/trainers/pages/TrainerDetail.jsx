import { useCallback, useContext, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Check, Plus, UserRound } from 'lucide-react';
import { fetchApi } from '../../../services/api';
import { memberRequest } from '../../../services/memberApi';
import { useAuth } from '../../auth/context/AuthContext';
import { CompareContext } from '../../gyms/context/CompareContext';
import CoachFavoriteButton from '../components/CoachFavoriteButton';
import { trackBusinessEvent } from '../../../services/businessAnalytics';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function TrainerDetail() {
  const { id } = useParams();
  const { user, subscription } = useAuth();
  return <TrainerProfile key={id + ':' + (user?.id || 'guest')} id={id} user={user} subscription={subscription} />;
}

function TrainerProfile({ id, user, subscription }) {
  const navigate = useNavigate();
  const { selectedCoaches, changeSelection } = useContext(CompareContext);
  const [trainer, setTrainer] = useState(null);
  const [requests, setRequests] = useState([]);
  const [privateDetails, setPrivateDetails] = useState(null);
  const [sessionTime, setSessionTime] = useState('');
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [profileError, setProfileError] = useState('');
  const [revision, setRevision] = useState(0);
  const [requestsLoading, setRequestsLoading] = useState(user?.role === 'gym_goer');

  const refreshRequests = useCallback(async (signal) => {
    if (!user) {
      setRequests([]);
      setPrivateDetails(null);
      return;
    }
    const currentRequests = await memberRequest('/me/trainer-requests', { signal });
    setRequests(currentRequests.filter((request) => request.trainer_id === id));
    const accepted = currentRequests.some((request) => request.kind === 'connection' && request.status === 'accepted' && request.trainer_id === id);
    if (accepted) setPrivateDetails(await memberRequest(`/trainers/${encodeURIComponent(id)}/private`, { signal }));
    else setPrivateDetails(null);
  }, [id, user]);

  useEffect(() => {
    const controller = new AbortController();
    setProfileError('');
    fetchApi(`/trainers/${encodeURIComponent(id)}`, { signal: controller.signal })
      .then(setTrainer)
      .catch((requestError) => {
        if (requestError.name !== 'AbortError') {
          const message = requestError.message || 'Could not load this trainer profile. Please try again.';
          setProfileError(message);
        }
      });
    return () => controller.abort();
  }, [id, revision]);

  useEffect(() => {
    if (trainer) trackBusinessEvent('trainer', trainer.id, 'profile_view');
  }, [trainer?.id]);

  useEffect(() => {
    if (user?.role !== 'gym_goer') return;
    const controller = new AbortController();
    refreshRequests(controller.signal).catch((requestError) => {
        if (requestError.name !== 'AbortError' && requestError.status !== 401) {
          const message = requestError.message || 'Could not load your trainer requests.';
          setError(message);
        }
      }).finally(() => { if (!controller.signal.aborted) setRequestsLoading(false); });
    return () => controller.abort();
  }, [user?.role, refreshRequests]);

  async function submitRequest(kind) {
    if (!user) {
      navigate(`/login?next=${encodeURIComponent(`/trainers/${id}`)}`);
      return;
    }
    if (user.role !== 'gym_goer') {
      const message = 'Trainer connections are available to gym-goer accounts.';
      setError(message);
      return;
    }
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const requestedStart = kind === 'session' ? new Date(sessionTime) : null;
      if (kind === 'session' && (!sessionTime || !Number.isFinite(requestedStart.getTime()))) {
        throw new Error('Choose a valid date and time.');
      }
      await memberRequest(`/trainers/${encodeURIComponent(id)}/requests`, {
        method: 'POST',
        body: {
          kind,
          message: message.trim(),
          requestedStart: requestedStart?.toISOString(),
          requestedEnd: requestedStart ? new Date(requestedStart.getTime() + 60 * 60 * 1000).toISOString() : undefined,
        },
      });
      if (kind === 'connection') trackBusinessEvent('trainer', id, 'contact_click');
      setMessage('');
      setSessionTime('');
      setError('');
      try {
        await refreshRequests();
      } catch (refreshError) {
        const refreshMessage = `Your request was sent, but its status could not be refreshed. ${refreshError.message || 'Reload the page to check its status.'}`;
        setError(refreshMessage);
      }
    } catch (requestError) {
      const message = requestError.message || 'Could not send this request. Please try again.';
      setError(message);
    } finally {
      setBusy(false);
    }
  }

  if (profileError && !trainer) return <div className="container discovery-page"><div className="discovery-status" role="alert">
    <p>{profileError}</p><button className="text-link" type="button" onClick={() => setRevision((value) => value + 1)}>Try again</button>
  </div><Link className="text-link" to="/trainers">Back to coaches</Link></div>;
  if (!trainer) return <div className="container discovery-page" role="status">Loading coach…</div>;

  const connection = requests.find((request) => request.kind === 'connection');
  const connected = connection?.status === 'accepted';
  const connectionPending = connection?.status === 'pending';
  const sessionRequests = requests.filter((request) => request.kind === 'session');
  const monthlyCap = subscription?.tier === 'premium' && ['active', 'trialing'].includes(subscription.status) ? 20 : 5;

  const compared = selectedCoaches.includes(id);
  return <div className="container discovery-page profile-page trainer-profile-page">
    <Link className="text-link profile-back" to="/trainers"><ArrowLeft size={16} /> All coaches</Link>
    <header className="profile-panel coach-profile-heading discovery-heading">
      {trainer.avatarUrl
        ? <img className="trainer-profile-avatar" src={trainer.avatarUrl} alt="" />
        : <div className="trainer-profile-avatar trainer-avatar-placeholder" aria-hidden="true"><UserRound size={40} /></div>}
      <div>
        <span className="profile-category">Verified coach</span>
        <h1>{trainer.name}</h1>
        {trainer.tagline && <p className="business-tagline">{trainer.tagline}</p>}
        {trainer.serviceAreas?.length > 0 && <p>{trainer.serviceAreas.join(' · ')}</p>}
      </div>
      <div className="profile-actions">
        <CoachFavoriteButton coach={trainer} />
        <button className="button button-secondary" type="button" aria-pressed={compared}
          onClick={() => changeSelection('coach', id, trainer.name)}>
          {compared ? <Check size={17} /> : <Plus size={17} />} {compared ? 'Remove from comparison' : 'Add to comparison'}
        </button>
        {compared && <Link className="text-link" to="/compare?tab=coaches">View comparison <ArrowUpRight size={15} /></Link>}
      </div>
    </header>
    <div className="profile-layout">
      <div className="profile-stack">
        <section className="profile-panel"><h2>Biography</h2><p>{trainer.bio || 'This coach hasn’t added a biography yet.'}</p></section>
        {trainer.programs?.length > 0 && <section className="profile-panel business-showcase"><h2>Training programs</h2><div className="business-showcase-grid">{trainer.programs.map((item) => <article key={item.name}><h3>{item.name}</h3>{item.description && <p>{item.description}</p>}</article>)}</div></section>}
        {trainer.services?.length > 0 && <section className="profile-panel business-showcase"><h2>Coaching services</h2><div className="business-showcase-grid">{trainer.services.map((item) => <article key={item.name}><h3>{item.name}</h3>{item.description && <p>{item.description}</p>}{item.price && <strong>{item.price}</strong>}</article>)}</div></section>}
        {trainer.portfolio?.length > 0 && <section className="profile-panel business-portfolio"><h2>Portfolio</h2><div className="business-portfolio-grid">{trainer.portfolio.map((item) => <figure key={item.url}><img src={item.url} alt={item.caption || trainer.name} /><figcaption>{item.caption}</figcaption></figure>)}</div></section>}
        {trainer.promotions?.length > 0 && <section className="profile-panel business-promotions"><h2>Current offers</h2>{trainer.promotions.map((promo) => <article key={promo.id}><strong>{promo.title}</strong><p>{promo.description}</p>{promo.promo_code && <span>Use code <b>{promo.promo_code}</b></span>}</article>)}</section>}
        <section className="profile-panel"><h2>Specializations and qualifications</h2>
          {trainer.specialties?.length > 0 ? <ul className="profile-tags">{trainer.specialties.map((tag) => <li key={tag}>{tag}</li>)}</ul> : <p>Specializations aren’t listed.</p>}
          <p className="detail-muted">Qualifications are not listed separately.</p>
        </section>
        <section className="profile-panel"><h2>Associated gyms</h2>
          {trainer.gyms?.length > 0 ? <ul className="detail-feature-list">{trainer.gyms.map((gym) => <li key={gym.name + gym.area}>{[gym.name, gym.area].filter(Boolean).join(' · ')}</li>)}</ul>
            : <p>No associated gyms listed.</p>}
        </section>
      </div>
      <div className="profile-stack coach-request-stack">

    {user?.id === id && <p className="form-notice">This is your public profile. Edit your trainer profile and availability in the <Link to="/trainer/dashboard">trainer dashboard</Link>.</p>}
    {error && <p className="form-error" role="alert">{error}</p>}

    {!user && <section className="form-panel"><h2>Request a private connection</h2><p>Sign in as a gym-goer to request a connection. A trainer must accept before their contact information and schedule are shared.</p><Link className="button" to={`/login?next=${encodeURIComponent(`/trainers/${id}`)}`}>Sign in to connect</Link><p className="trainer-meta">Free accounts can send 5 trainer connection or session requests per month. Premium accounts can send 20.</p></section>}

    {requestsLoading && <p className="discovery-status" role="status">Checking your connection…</p>}
    {user?.role === 'gym_goer' && !requestsLoading && !connectionPending && !connected && <section className="form-panel"><h2>Connect with {trainer.name}</h2><p>Your note goes to the trainer privately. If accepted, you can view their contact details and request a time.</p><label className="trainer-message">Message <textarea value={message} maxLength={1000} rows={3} onChange={(event) => setMessage(event.target.value)} placeholder="Tell the trainer what you are looking for." /></label><button className="button" disabled={busy} onClick={() => submitRequest('connection')}>{busy ? 'Sending...' : 'Request connection'}</button><p className="trainer-meta">Your plan allows up to {monthlyCap} combined connection and session requests per month. <Link to="/plans">Compare plans</Link>.</p></section>}
    {connectionPending && <p className="form-notice">Connection request sent. The trainer’s contact details and availability remain private until they accept.</p>}
    {connection?.status === 'declined' && <p className="form-notice">This trainer declined the connection request. You can try again next month if you still have requests available.</p>}

    {connected && <section className="trainer-private-panel">
      <h2>You’re connected</h2>
      <p>The trainer accepted your request. Their contact details and weekly availability are now visible to you.</p>
      {privateDetails?.contact && <div className="trainer-contact">
        <h3>Contact {trainer.name}</h3>
        {privateDetails.contact.contact_preference !== 'phone' && privateDetails.contact.contact_email && <p>Email: <a href={`mailto:${privateDetails.contact.contact_email}`}>{privateDetails.contact.contact_email}</a></p>}
        {privateDetails.contact.contact_preference !== 'email' && privateDetails.contact.contact_phone && <p>Phone: <a href={`tel:${privateDetails.contact.contact_phone}`}>{privateDetails.contact.contact_phone}</a></p>}
      </div>}
      <h3>Weekly availability (Asia/Manila)</h3>
      {privateDetails?.availability?.length
        ? <ul className="availability-list">{privateDetails.availability.map((slot) => <li key={slot.id || `${slot.weekday}-${slot.starts_at}`}>{weekdays[slot.weekday]} · {slot.starts_at.slice(0, 5)}–{slot.ends_at.slice(0, 5)}</li>)}</ul>
        : <p>The trainer has not added availability yet. Contact them to arrange a time.</p>}
      <h3>Request a training session</h3>
      <p>Session requests are requests only—not confirmed appointments or payments. The trainer will respond to you.</p>
      <form className="stack-form" onSubmit={(event) => { event.preventDefault(); submitRequest('session'); }}>
        <label>Proposed start time (your local time)<input type="datetime-local" value={sessionTime} onChange={(event) => setSessionTime(event.target.value)} required /></label>
        <label>Note <textarea value={message} maxLength={1000} rows={3} onChange={(event) => setMessage(event.target.value)} placeholder="Optional details for the trainer." /></label>
        <button className="button" disabled={busy}>{busy ? 'Sending...' : 'Request 1-hour session'}</button>
      </form>
      {sessionRequests.length > 0 && <div><h3>Your session requests</h3><ul className="availability-list">{sessionRequests.map((request) => <li key={request.id}>{new Date(request.requested_start).toLocaleString()} · {request.status}</li>)}</ul></div>}
      <p className="trainer-footnote">You arrange and pay the trainer directly. Spotter Premium is an app pass that only changes your monthly request limit.</p>
    </section>}
      </div>
    </div>
  </div>;
}
