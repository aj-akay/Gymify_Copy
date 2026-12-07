import { useEffect, useMemo, useState } from 'react';
import { BarChart3, Megaphone, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import { memberRequest } from '../../../services/memberApi';

function defaultEnd() {
  const value = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  value.setMinutes(value.getMinutes() - value.getTimezoneOffset());
  return value.toISOString().slice(0, 16);
}

export default function BusinessGrowthTools({ entityType, entities, plan }) {
  const tier = plan?.tier || 'free';
  const entityOptions = useMemo(() => entities || [], [entities]);
  const [selectedId, setSelectedId] = useState(entityOptions[0]?.id || '');
  const [analytics, setAnalytics] = useState(null);
  const [promotions, setPromotions] = useState([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [promoCode, setPromoCode] = useState('');
  const [endsAt, setEndsAt] = useState(defaultEnd);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');

  useEffect(() => {
    if (!entityOptions.some((item) => item.id === selectedId)) setSelectedId(entityOptions[0]?.id || '');
  }, [entityOptions, selectedId]);

  async function loadPromotions() {
    const result = await memberRequest('/me/business-promotions');
    setPromotions(Array.isArray(result) ? result : []);
  }

  useEffect(() => {
    let active = true;
    if (tier === 'free' || !selectedId) { setAnalytics(null); return () => { active = false; }; }
    setError('');
    memberRequest(`/me/business-analytics?entityType=${entityType}&entityId=${encodeURIComponent(selectedId)}`)
      .then((result) => { if (active) setAnalytics(result); })
      .catch((requestError) => { if (active) setError(requestError.message || 'Could not load profile analytics.'); });
    return () => { active = false; };
  }, [entityType, selectedId, tier]);

  useEffect(() => {
    let active = true;
    if (tier === 'free') { setPromotions([]); return () => { active = false; }; }
    memberRequest('/me/business-promotions').then((result) => { if (active) setPromotions(Array.isArray(result) ? result : []); })
      .catch((requestError) => { if (active) setError(requestError.message || 'Could not load promotions.'); });
    return () => { active = false; };
  }, [tier]);

  async function createPromotion(event) {
    event.preventDefault();
    if (!selectedId) return;
    setBusy('create'); setError(''); setNotice('');
    try {
      await memberRequest('/me/business-promotions', { method: 'POST', body: {
        entityType, entityId: selectedId, title: title.trim(), description: description.trim(),
        promoCode: promoCode.trim(), endsAt: new Date(endsAt).toISOString(),
      } });
      setTitle(''); setDescription(''); setPromoCode(''); setEndsAt(defaultEnd());
      await loadPromotions();
      setNotice('Promotion published on your public profile.');
    } catch (requestError) {
      setError(requestError.message || 'Could not publish this promotion.');
    } finally { setBusy(''); }
  }

  async function removePromotion(id) {
    setBusy(id); setError(''); setNotice('');
    try {
      await memberRequest(`/me/business-promotions/${id}`, { method: 'DELETE' });
      setPromotions((items) => items.filter((item) => item.id !== id));
      setNotice('Promotion removed.');
    } catch (requestError) { setError(requestError.message || 'Could not remove this promotion.'); }
    finally { setBusy(''); }
  }

  if (tier === 'free') return <section className="profile-panel business-growth-tools">
    <h2><BarChart3 size={19} aria-hidden="true" /> Grow your profile</h2>
    <p>Better adds profile views, contact-click analytics, and a public promotion. Best adds a 90-day trend and more promotion slots.</p>
    <Link className="button button-secondary" to="/plans">Compare business plans</Link>
  </section>;

  const maxDaily = Math.max(1, ...(analytics?.daily || []).map((item) => item.views + item.contactClicks));
  const activePromotions = promotions.filter((item) => new Date(item.ends_at) > new Date()).length;
  const promotionCap = tier === 'best' ? 3 : 1;
  return <div className="business-growth-tools">
    <section className="profile-panel">
      <h2><BarChart3 size={19} aria-hidden="true" /> Profile performance</h2>
      <p>Unique browser sessions that viewed your profile or clicked its contact action in the last {analytics?.periodDays || (tier === 'best' ? 90 : 30)} days.</p>
      {entityOptions.length > 1 && <label>Profile to measure<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>{entityOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
      {analytics && <div className="business-metric-grid">
        <article><span>Profile views</span><strong>{analytics.views}</strong></article>
        <article><span>Contact clicks</span><strong>{analytics.contactClicks}</strong></article>
        <article><span>Click rate</span><strong>{analytics.contactRate}%</strong></article>
      </div>}
      {tier === 'best' && analytics?.daily?.length > 0 && <div className="business-analytics-chart" role="img" aria-label="Daily profile views and contact clicks for the last 90 days">
        {analytics.daily.slice(-30).map((item) => <span key={item.date} title={`${item.date}: ${item.views} views, ${item.contactClicks} contact clicks`} style={{ height: `${Math.max(4, (item.views + item.contactClicks) / maxDaily * 100)}%` }} />)}
      </div>}
      {tier === 'best' && analytics && <div className="business-analytics-comparison"><span>Previous {analytics.periodDays} days</span><strong>{analytics.previousViews} views · {analytics.previousContactClicks} contact clicks</strong></div>}
    </section>

    <section className="profile-panel business-promotion-manager">
      <h2><Megaphone size={19} aria-hidden="true" /> Promotions</h2>
      <p>{activePromotions} of {promotionCap} promotion slots in use. Offers show publicly on the selected profile until their end date.</p>
      {error && <p className="form-error" role="alert">{error}</p>}{notice && <p className="form-success" role="status">{notice}</p>}
      {activePromotions < promotionCap && <form className="stack-form" onSubmit={createPromotion}>
        {entityOptions.length > 1 && <label>Show this offer on<select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>{entityOptions.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>}
        <label>Offer title<input required maxLength={80} value={title} onChange={(event) => setTitle(event.target.value)} placeholder="New member offer" /></label>
        <label>Offer details<textarea required maxLength={300} rows={3} value={description} onChange={(event) => setDescription(event.target.value)} placeholder="What customers get and any conditions." /></label>
        <label>Promo code <span className="optional">(optional)</span><input maxLength={40} value={promoCode} onChange={(event) => setPromoCode(event.target.value)} /></label>
        <label>Ends at<input required type="datetime-local" value={endsAt} onChange={(event) => setEndsAt(event.target.value)} /></label>
        <button className="button" type="submit" disabled={Boolean(busy) || !selectedId}>{busy === 'create' ? 'Publishing…' : 'Publish promotion'}</button>
      </form>}
      {promotions.length > 0 && <div className="business-promotion-list">{promotions.map((promo) => <article key={promo.id}>
        <div><strong>{promo.title}</strong><span>{new Date(promo.ends_at).toLocaleDateString('en-PH')}</span></div>
        <p>{promo.description}</p>
        <button type="button" className="text-link" disabled={Boolean(busy)} onClick={() => removePromotion(promo.id)}><Trash2 size={15} aria-hidden="true" />{busy === promo.id ? 'Removing…' : 'Remove'}</button>
      </article>)}</div>}
    </section>
  </div>;
}
