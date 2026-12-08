import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { memberRequest } from '../../../services/memberApi';
import { useAuth } from '../../auth/context/AuthContext';
import BusinessGrowthTools from '../../membership/components/BusinessGrowthTools';

const formatItems = (items = []) => items.map((item) => [item.name, item.description, item.price].filter(Boolean).join(' | ')).join('\n');
const parseItems = (value) => value.split('\n').map((line) => line.split('|').map((part) => part.trim())).filter(([name]) => name)
  .map(([name, description = '', price = '']) => ({ name, description, price }));
const formatPortfolio = (items = []) => items.map((item) => [item.url, item.caption].filter(Boolean).join(' | ')).join('\n');
const parsePortfolio = (value) => value.split('\n').map((line) => line.split('|').map((part) => part.trim())).filter(([url]) => url)
  .map(([url, caption = '']) => ({ url, caption }));

export default function GymPartnerDashboard() {
  const { user } = useAuth();
  const [gyms, setGyms] = useState([]);
  const [plan, setPlan] = useState({ tier: 'free' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  useEffect(() => {
    let active = true;
    memberRequest('/me/partner-gyms').then((data) => { if (active) { setGyms(data.gyms || []); setPlan(data.plan || { tier: 'free' }); } })
      .catch((e) => { if (active) setError(e.message || 'Could not load your gym profiles.'); });
    return () => { active = false; };
  }, []);
  if (user?.role !== 'gym_partner') return <div className="container discovery-page support-page"><h1>Gym partner account required</h1><Link to="/partners">For gym owners</Link></div>;
  async function save(event, gym) {
    event.preventDefault(); const form = Object.fromEntries(new FormData(event.currentTarget)); setBusy(true); setError(''); setNotice('');
    try {
      const body = { description: form.description.trim(), hours: form.hours.trim(), contact_url: form.contact_url.trim() || null };
      if (plan.tier !== 'free') Object.assign(body, { tagline: form.tagline.trim(), programs: parseItems(form.programs), services: parseItems(form.services), portfolio: parsePortfolio(form.portfolio) });
      const saved = await memberRequest(`/me/partner-gyms/${encodeURIComponent(gym.id)}`, { method: 'PATCH', body });
      setGyms((items) => items.map((item) => item.id === gym.id ? { ...item, ...saved } : item)); setNotice(`${gym.name} profile saved.`);
    } catch (e) { setError(e.message || 'Could not save this profile.'); } finally { setBusy(false); }
  }
  return <div className="container discovery-page support-page trainer-workspace">
    <header className="discovery-heading"><div><h1>Gym owner dashboard</h1><p>Keep your approved gym information current and see how customers engage with your listing.</p></div><span className="support-chip">{plan.tier === 'free' ? 'Good · Free' : `${plan.tier} plan`}</span></header>
    {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
    {!gyms.length && <section className="profile-panel"><h2>No gym profile assigned yet</h2><p>Spotter admins create and assign approved gym profiles after reviewing your submission.</p><Link to="/partners">Gym partnership information</Link></section>}
    {gyms.map((gym) => <form className="profile-panel support-form" key={gym.id} onSubmit={(event) => save(event, gym)}>
      <fieldset disabled={busy}><legend>{gym.name}</legend><p>Basic listing details are available on every plan. Admin-managed identity, pricing, location, and approval stay protected.</p>
        <label>Description<textarea name="description" rows={4} maxLength={4000} defaultValue={gym.description || ''} /></label>
        <label>Hours<input name="hours" maxLength={250} defaultValue={gym.hours || ''} /></label>
        <label>Contact link<input name="contact_url" type="url" maxLength={500} defaultValue={gym.contact_url || ''} placeholder="https://..." /></label>
        {plan.tier !== 'free' && <div className="business-enhanced-editor"><h2>Enhanced profile <span>{plan.tier}</span></h2>
          <label>Profile headline<input name="tagline" maxLength={180} defaultValue={gym.tagline || ''} /></label>
          <label>Programs <small>One per line: name | description | price (optional)</small><textarea name="programs" rows={4} defaultValue={formatItems(gym.programs)} /></label>
          <label>Services <small>One per line: name | description | price (optional)</small><textarea name="services" rows={4} defaultValue={formatItems(gym.services)} /></label>
          <label>Portfolio links <small>One per line: https://photo-url | caption</small><textarea name="portfolio" rows={3} defaultValue={formatPortfolio(gym.portfolio)} /></label>
        </div>}
        <button className="button" type="submit">{busy ? 'Saving…' : 'Save gym profile'}</button>
      </fieldset>
    </form>)}
    {gyms.length > 0 && <BusinessGrowthTools entityType="gym" entities={gyms.map(({ id, name }) => ({ id, name }))} plan={plan} />}
    <p className="support-footnote">Your plan applies to the business account. Customers arrange gym memberships and coaching fees directly with you.</p>
  </div>;
}
