import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, Camera, Check, Plus, ShieldCheck, X } from 'lucide-react';
import { memberRequest } from '../../../services/memberApi';
import { supabase } from '../../../lib/supabase';
import { useAuth } from '../../auth/context/AuthContext';
import BusinessGrowthTools from '../../membership/components/BusinessGrowthTools';

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const timezone = 'Asia/Manila';
const validTime = /^(?:[01]\d|2[0-3]):[0-5]\d$/;
const formatSession = new Intl.DateTimeFormat('en-PH', { dateStyle: 'medium', timeStyle: 'short', timeZone: timezone });
const formatEnd = new Intl.DateTimeFormat('en-PH', { timeStyle: 'short', timeZone: timezone });

const trimZeroSeconds = (value) => value.replace(/^(\d{2}:\d{2}):00(?:\.0+)?$/, '$1');
const loadSlots = (profile) => profile.availability.map((slot, index) => ({
  key: slot.id ?? 'saved-' + index,
  weekday: slot.weekday,
  startsAt: trimZeroSeconds(slot.starts_at),
  endsAt: trimZeroSeconds(slot.ends_at),
  timezone: slot.timezone || timezone,
}));
const slotFields = ({ weekday, startsAt, endsAt, timezone: zone }) => ({ weekday, startsAt, endsAt, timezone: zone });
const scheduleSignature = (slots) => JSON.stringify(slots.map((slot) => JSON.stringify(slotFields(slot))).sort());
const toList = (value, previous = []) => value === previous.join(', ')
  ? previous : [...new Set(value.split(',').map((item) => item.trim()).filter(Boolean))];
const parseShowcase = (value) => value.split('\n').map((line) => line.split('|').map((part) => part.trim())).filter(([name]) => name)
  .map(([name, description = '', price = '']) => ({ name, description, price }));
const formatShowcase = (items = []) => items.map((item) => [item.name, item.description, item.price].filter(Boolean).join(' | ')).join('\n');
const parsePortfolio = (value) => value.split('\n').map((line) => line.split('|').map((part) => part.trim())).filter(([url]) => url)
  .map(([url, caption = '']) => ({ url, caption }));
const formatPortfolio = (items = []) => items.map((item) => [item.url, item.caption].filter(Boolean).join(' | ')).join('\n');

function Feedback({ result, section }) {
  if (result?.section !== section) return null;
  return <p className={result.error ? 'form-error' : 'form-success'} role={result.error ? 'alert' : 'status'}>{result.message}</p>;
}

export default function TrainerDashboard() {
  const { user, demo } = useAuth();
  if (user?.role !== 'trainer') return <div className="container discovery-page support-page">
    <header className="discovery-heading"><h1>Trainer account required</h1><p>This dashboard is available to trainer accounts.</p></header>
    <Link className="button support-action" to="/signup">Create a trainer account</Link>
  </div>;
  return <Dashboard key={user.id} user={user} demo={demo} />;
}

function Dashboard({ user, demo }) {
  const [profile, setProfile] = useState(null);
  const [requests, setRequests] = useState([]);
  const [slots, setSlots] = useState([]);
  const [loadError, setLoadError] = useState('');
  const [requestError, setRequestError] = useState('');
  const [requestsLoading, setRequestsLoading] = useState(true);
  const [revision, setRevision] = useState(0);
  const [requestRevision, setRequestRevision] = useState(0);
  const [result, setResult] = useState(null);
  const [busy, setBusy] = useState('');
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState('');
  const [removeAvatar, setRemoveAvatar] = useState(false);
  const lock = useRef(false);
  const nextSlotKey = useRef(0);
  const fileInput = useRef(null);

  useEffect(() => {
    if (!avatarFile) { setAvatarPreview(''); return; }
    const url = URL.createObjectURL(avatarFile);
    setAvatarPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [avatarFile]);

  useEffect(() => {
    const controller = new AbortController();
    setLoadError('');
    memberRequest('/me/trainer-profile', { signal: controller.signal }).then((data) => {
      if (!data?.user_id || !Array.isArray(data.availability)) throw new Error('Your trainer profile is unavailable.');
      if (controller.signal.aborted) return;
      setSlots(loadSlots(data));
      setProfile(data);
    }).catch((error) => {
      if (!controller.signal.aborted) setLoadError(error.message || 'Could not load your trainer profile.');
    });
    return () => controller.abort();
  }, [revision]);

  useEffect(() => {
    const controller = new AbortController();
    setRequestsLoading(true);
    setRequestError('');
    memberRequest('/me/trainer-requests', { signal: controller.signal }).then((data) => {
      if (!Array.isArray(data)) throw new Error('Your requests are unavailable.');
      if (!controller.signal.aborted) setRequests(data.filter((item) => item.trainer_id === user.id));
    }).catch((error) => {
      if (!controller.signal.aborted) setRequestError(error.message || 'Could not load your requests.');
    }).finally(() => {
      if (!controller.signal.aborted) setRequestsLoading(false);
    });
    return () => controller.abort();
  }, [user.id, requestRevision]);

  async function runUpdate(section, update) {
    if (lock.current) return;
    lock.current = true;
    setBusy(section);
    setResult(null);
    try {
      const message = await update();
      setResult({ section, message });
    } catch (error) {
      setResult({ section, error: true, message: error.message || 'Could not save these changes. Try again.' });
    } finally {
      lock.current = false;
      setBusy('');
    }
  }

  async function latestProfile() {
    const current = await memberRequest('/me/trainer-profile');
    if (current?.user_id !== user.id) throw new Error('Your trainer profile is unavailable. Your edits were kept.');
    return current;
  }

  function choosePhoto(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    let message;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) message = 'Choose a JPG, PNG, or WebP image.';
    else if (file.size > 5 * 1024 * 1024) message = 'Profile photos must be 5 MB or smaller.';
    if (message) {
      setResult({ section: 'profile', error: true, message });
      event.target.value = '';
      return;
    }
    setResult(null);
    setRemoveAvatar(false);
    setAvatarFile(file);
  }

  function saveProfile(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    return runUpdate('profile', async () => {
      const specialties = toList(form.specialties, profile.specialties);
      const serviceAreas = toList(form.serviceAreas, profile.service_areas);
      if (specialties.length > 20 || specialties.some((item) => item.length > 60)) {
        throw new Error('Enter up to 20 specialties with 60 characters or fewer each.');
      }
      if (serviceAreas.length > 20 || serviceAreas.some((item) => item.length > 80)) {
        throw new Error('Enter up to 20 service areas with 80 characters or fewer each.');
      }
      const latest = await latestProfile();
      if (['bio', 'specialties', 'service_areas', 'avatar_url'].some((key) => JSON.stringify(latest[key]) !== JSON.stringify(profile[key]))) {
        throw new Error('Your profile changed elsewhere. Copy your edits and reload before saving again.');
      }
      let avatarUrl = removeAvatar ? '' : profile.avatar_url || '';
      if (avatarFile) {
        if (!supabase) throw new Error('Photo uploads are temporarily unavailable.');
        const bucket = supabase.storage.from('trainer-avatars');
        const path = user.id + '/avatar';
        const { error } = await bucket.upload(path, avatarFile, { upsert: true, contentType: avatarFile.type, cacheControl: '3600' });
        if (error) {
          if (import.meta.env.DEV) console.warn('Trainer photo upload failed', error);
          throw new Error('We couldn’t upload your profile photo. Try again.');
        }
        avatarUrl = bucket.getPublicUrl(path).data.publicUrl;
      }
      const saved = await memberRequest('/me/trainer-profile', { method: 'PUT', body: {
        bio: form.bio.trim(), specialties, serviceAreas, avatarUrl,
        ...(profile.businessPlan?.tier !== 'free' ? {
          tagline: form.tagline.trim(), programs: parseShowcase(form.programs), services: parseShowcase(form.services), portfolio: parsePortfolio(form.portfolio),
        } : {}),
      } });
      setProfile((old) => ({ ...old, ...saved }));
      setAvatarFile(null);
      setRemoveAvatar(false);
      if (fileInput.current) fileInput.current.value = '';
      return 'Public profile saved.';
    });
  }

  function saveContact(event) {
    event.preventDefault();
    const form = Object.fromEntries(new FormData(event.currentTarget));
    const { contactPreference } = form;
    const contactEmail = form.contactEmail.trim();
    const contactPhone = form.contactPhone.trim();
    return runUpdate('contact', async () => {
      if (contactPreference === 'email' ? !contactEmail : contactPreference === 'phone' ? !contactPhone : !contactEmail && !contactPhone) {
        throw new Error('Enter contact details for your selected preference.');
      }
      const latest = await latestProfile();
      if (['contact_email', 'contact_phone', 'contact_preference'].some((key) => latest.contact?.[key] !== profile.contact?.[key])) {
        throw new Error('Your contact details changed elsewhere. Copy your edits and reload before saving again.');
      }
      await memberRequest('/me/trainer-contact', { method: 'PUT', body: { contactEmail, contactPhone, contactPreference } });
      setProfile((old) => ({ ...old, contact: { contact_email: contactEmail || null, contact_phone: contactPhone || null, contact_preference: contactPreference } }));
      return 'Private contact details saved.';
    });
  }

  function saveSchedule(event) {
    event.preventDefault();
    return runUpdate('availability', async () => {
      if (slots.length > 42 || slots.some((slot) => !validTime.test(slot.startsAt) || !validTime.test(slot.endsAt) || slot.endsAt <= slot.startsAt || slot.timezone !== timezone)) {
        throw new Error('Use a start and later end time in Asia/Manila for every interval. Times must be precise to the minute. Remove any unused interval.');
      }
      if (new Set(slots.map((slot) => JSON.stringify(slotFields(slot)))).size !== slots.length) throw new Error('Remove duplicate intervals before saving.');
      const original = scheduleSignature(loadSlots(profile));
      if (scheduleSignature(slots) === original) return 'Your weekly availability hasn’t changed.';
      const latest = await latestProfile();
      if (!Array.isArray(latest.availability) || scheduleSignature(loadSlots(latest)) !== original) {
        throw new Error('Your schedule changed elsewhere. Copy your edits and reload before saving again.');
      }
      await memberRequest('/me/trainer-availability', { method: 'PUT', body: { slots: slots.map(slotFields) } });
      setProfile((old) => ({ ...old, availability: slots.map(({ key, weekday, startsAt, endsAt, timezone: zone }) => ({
        id: key, weekday, starts_at: startsAt, ends_at: endsAt, timezone: zone,
      })) }));
      return 'Weekly availability saved.';
    });
  }

  function updateRequest(request, status) {
    return runUpdate(request.kind, async () => {
      await memberRequest('/me/trainer-requests/' + encodeURIComponent(request.id), { method: 'PATCH', body: { status } });
      setRequests((current) => current.map((item) => item.id === request.id ? { ...item, status } : item));
      return 'Request ' + status + '.';
    });
  }

  if (!profile) return <div className="container discovery-page support-page">
    <header className="discovery-heading"><h1>Trainer dashboard</h1></header>
    {loadError ? <div className="discovery-status" role="alert"><p>{loadError}</p><button type="button" className="text-link" onClick={() => setRevision((value) => value + 1)}>Try again</button></div>
      : <p className="discovery-status" role="status">Loading your trainer dashboard…</p>}
  </div>;

  const availabilityChanged = scheduleSignature(slots) !== scheduleSignature(loadSlots(profile));
  const avatar = avatarPreview || (!removeAvatar && profile.avatar_url);
  const approval = profile.verification_status || 'pending';
  const hasPaidPlan = ['better', 'best'].includes(profile.businessPlan?.tier);
  const isListed = approval === 'approved' && profile.is_active !== false && hasPaidPlan;
  const visibilityStatus = isListed ? 'Approved · listed'
    : approval === 'rejected' ? 'Profile rejected'
      : approval === 'approved' && !hasPaidPlan ? 'Approved · Good · private'
        : hasPaidPlan ? 'Paid · awaiting approval'
          : 'Good · private draft';

  return <div className="container discovery-page support-page trainer-workspace">
    <header className="discovery-heading support-heading"><div><h1>Trainer dashboard</h1><p>Manage your profile, weekly availability, and incoming requests.</p></div>
      <div className="support-status"><ShieldCheck size={18} aria-hidden="true" /><span>{profile.display_name || 'Trainer account'}</span>
        <strong>{visibilityStatus}</strong>
      </div>
    </header>
    <nav className="support-anchors" aria-label="Trainer dashboard sections">
      <Link to="#trainer-profile">Profile</Link><Link to="#trainer-contact">Contact</Link><Link to="#trainer-availability">Availability</Link>
      <Link to="#trainer-connections">Connections</Link><Link to="#trainer-sessions">Sessions</Link>
    </nav>

    <div className="trainer-workspace-grid">
      <div className="support-stack">
        <form className="profile-panel support-form" id="trainer-profile" onSubmit={saveProfile}>
          <fieldset disabled={Boolean(busy)}>
            <legend>Public profile</legend>
            <p>{isListed
              ? 'Your approved profile is visible in coach discovery while your paid plan is active.'
              : !hasPaidPlan
                ? 'Good is free for drafting your profile, but it stays private. Choose Better or Best, then Spotter will verify payment and review your profile before listing it.'
                : approval === 'approved'
                  ? 'Your profile is approved, but its public listing is hidden because there is no active paid plan.'
                  : 'Your paid plan is active. Spotter must approve your profile before it appears in coach discovery.'}</p>
            {!hasPaidPlan && <Link className="button button-secondary" to="/plans">Choose Better or Best</Link>}
            <label>Biography<textarea name="bio" rows={4} maxLength={2000} defaultValue={profile.bio || ''} /></label>
            <label>Specialties <small>Separate specialties with commas.</small><input name="specialties" maxLength={1200} defaultValue={profile.specialties?.join(', ') || ''} /></label>
            <label>Service areas <small>Separate areas with commas.</small><input name="serviceAreas" maxLength={1200} defaultValue={profile.service_areas?.join(', ') || ''} /></label>
            {profile.businessPlan?.tier !== 'free' && <div className="business-enhanced-editor">
              <h2>Enhanced profile <span>{profile.businessPlan?.tier === 'best' ? 'Best' : 'Better'}</span></h2>
              <label>Profile headline<input name="tagline" maxLength={180} defaultValue={profile.tagline || ''} placeholder="Strength coaching for busy professionals" /></label>
              <label>Programs <small>One per line: name | description | price (optional)</small><textarea name="programs" rows={4} defaultValue={formatShowcase(profile.programs)} /></label>
              <label>Services <small>One per line: name | description | price (optional)</small><textarea name="services" rows={4} defaultValue={formatShowcase(profile.services)} /></label>
              <label>Portfolio links <small>One per line: https://photo-url | caption</small><textarea name="portfolio" rows={3} defaultValue={formatPortfolio(profile.portfolio)} /></label>
            </div>}
            <div className="trainer-photo-section">
              <h2>Profile photo</h2>
              <div className="trainer-photo-row">
                {avatar ? <img src={avatar} alt="Profile photo preview" /> : <span className="trainer-photo-placeholder"><Camera size={23} aria-hidden="true" /></span>}
                <div><label>{avatarFile ? 'Choose a different photo' : 'Choose a photo'}<input ref={fileInput} disabled={demo}
                  type="file" accept="image/jpeg,image/png,image/webp" onChange={choosePhoto} /></label>
                  <small>{demo ? 'Photo uploads are disabled in the development demo.' : 'JPG, PNG, or WebP · Up to 5 MB'}</small>
                </div>
              </div>
              {(avatarFile || profile.avatar_url) && <button type="button" className="text-link" onClick={() => {
                setAvatarFile(null); setRemoveAvatar(!removeAvatar && Boolean(profile.avatar_url));
                if (fileInput.current) fileInput.current.value = '';
              }}>{removeAvatar ? 'Keep saved photo' : 'Remove photo'}</button>}
              {removeAvatar && <p>Save the profile to remove the photo.</p>}
            </div>
            <Feedback result={result} section="profile" />
            <button className="button support-action" type="submit">{busy === 'profile' ? 'Saving…' : 'Save profile'}</button>
          </fieldset>
        </form>

        <form className="profile-panel support-form" id="trainer-contact" onSubmit={saveContact}>
          <fieldset disabled={Boolean(busy)}>
            <legend>Private contact</legend>
            <p>Only gym-goers with an accepted connection can see these details.</p>
            <label>Preferred contact<select name="contactPreference" defaultValue={profile.contact?.contact_preference || 'email'}>
              <option value="email">Email</option><option value="phone">Phone</option><option value="either">Email or phone</option>
            </select></label>
            <label>Contact email<input type="email" name="contactEmail" maxLength={254} defaultValue={profile.contact?.contact_email || ''} /></label>
            <label>Contact phone<input type="tel" name="contactPhone" maxLength={30} defaultValue={profile.contact?.contact_phone || ''} /></label>
            <Feedback result={result} section="contact" />
            <button className="button support-action" type="submit">{busy === 'contact' ? 'Saving…' : 'Save contact details'}</button>
          </fieldset>
        </form>

        <form className="profile-panel support-form" id="trainer-availability" onSubmit={saveSchedule}>
          <fieldset disabled={Boolean(busy)}>
            <legend>Weekly availability</legend>
            <p>Set one or more intervals per day in Philippine time (Asia/Manila). Only accepted connections can see your schedule.</p>
            {weekdays.map((day, weekday) => {
              const intervals = slots.filter((slot) => slot.weekday === weekday);
              return <fieldset className="support-schedule-day" key={day}>
                <legend>{day}</legend>
                {intervals.length === 0 && <p>No intervals set.</p>}
                {intervals.map((slot, index) => <div className="support-interval" key={slot.key}>
                  {[['From', 'startsAt'], ['To', 'endsAt']].map(([label, field]) => <label key={field}>{label}
                    <input type="time" aria-label={day + ' interval ' + (index + 1) + ' ' + label.toLowerCase()} required
                      step={slot[field].length > 5 ? 'any' : undefined} value={slot[field]}
                      onChange={(event) => setSlots((current) => current.map((item) => item.key === slot.key ? { ...item, [field]: event.target.value } : item))} />
                  </label>)}
                  <button className="button button-secondary" type="button" aria-label={'Remove ' + day + ' interval ' + (index + 1)}
                    onClick={() => setSlots((current) => current.filter((item) => item.key !== slot.key))}><X size={17} aria-hidden="true" /></button>
                </div>)}
                <button className="text-link" type="button" disabled={slots.length >= 42} aria-label={'Add ' + day + ' interval'} onClick={() => {
                  const key = 'new-' + nextSlotKey.current++;
                  setSlots((current) => [...current, { key, weekday, startsAt: '', endsAt: '', timezone }]);
                }}><Plus size={16} aria-hidden="true" /> Add interval</button>
              </fieldset>;
            })}
            {slots.length >= 42 && <p>You’ve reached the 42-interval limit.</p>}
            {availabilityChanged && slots.length === 0 && <p className="form-notice">Saving now removes all weekly availability.</p>}
            <Feedback result={result} section="availability" />
            <button className="button support-action" disabled={!availabilityChanged} type="submit"><CalendarClock size={17} aria-hidden="true" />{busy === 'availability' ? 'Saving…' : 'Save weekly availability'}</button>
          </fieldset>
        </form>
      </div>

      <aside className="support-stack" aria-label="Trainer requests">
        <BusinessGrowthTools entityType="trainer" entities={[{ id: user.id, name: profile.display_name || 'Trainer profile' }]} plan={profile.businessPlan} />
        {requestError && <div className="discovery-status" role="alert"><p>{requestError}</p><button type="button" className="text-link" onClick={() => setRequestRevision((value) => value + 1)}>Retry requests</button></div>}
        {['connection', 'session'].map((kind) => {
          const items = requests.filter((item) => item.kind === kind);
          return <section className="profile-panel support-request-panel" id={kind === 'connection' ? 'trainer-connections' : 'trainer-sessions'} key={kind}>
            <h2>{kind === 'connection' ? 'Connection requests' : 'Session requests'}</h2>
            <Feedback result={result} section={kind} />
            {requestsLoading ? <p role="status">Loading requests…</p> : !requestError && !items.length && <p>No {kind} requests yet.</p>}
            {items.map((request) => <article className="support-request" key={request.id}>
              <div><h3>{request.requesterName || 'Gym-goer'}</h3><span className="support-chip">{request.status}</span></div>
              {request.message && <p>{request.message}</p>}
              {request.requested_start && <p>{formatSession.format(new Date(request.requested_start))}
                {request.requested_end && ' – ' + formatEnd.format(new Date(request.requested_end))} (Manila time)</p>}
              {request.status === 'pending' && <div className="request-actions">
                <button type="button" className="button" disabled={Boolean(busy)} onClick={() => updateRequest(request, 'accepted')}><Check size={16} aria-hidden="true" /> Accept</button>
                <button type="button" className="button button-secondary" disabled={Boolean(busy)} onClick={() => updateRequest(request, 'declined')}>Decline</button>
              </div>}
            </article>)}
          </section>;
        })}
      </aside>
    </div>
  </div>;
}
