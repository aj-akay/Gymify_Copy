import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Building2, Edit3, Eye, EyeOff, Plus, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { memberRequest } from '../../../services/memberApi';
import GymCreateForm from './GymCreateForm';

export default function AdminGymProfiles() {
  const [gyms, setGyms] = useState([]);
  const [inquiries, setInquiries] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [inquiryError, setInquiryError] = useState('');
  const [query, setQuery] = useState('');
  const [editingGym, setEditingGym] = useState(null);
  const [selectedInquiry, setSelectedInquiry] = useState(null);
  const [createInquiryId, setCreateInquiryId] = useState('');
  const [busyGymId, setBusyGymId] = useState('');
  const [notice, setNotice] = useState('');
  const [publishError, setPublishError] = useState('');
  const loadGyms = useCallback(async () => {
    setLoading(true);
    setError('');
    setInquiryError('');
    const [gymResult, inquiryResult] = await Promise.allSettled([
      memberRequest('/admin/gyms'),
      memberRequest('/admin/partnership-inquiries'),
    ]);
    if (gymResult.status === 'fulfilled' && Array.isArray(gymResult.value)) {
      setGyms(gymResult.value);
    } else {
      const loadError = gymResult.status === 'rejected' ? gymResult.reason : null;
      setError(loadError?.message || 'Gym profiles are temporarily unavailable.');
    }
    if (inquiryResult.status === 'fulfilled' && Array.isArray(inquiryResult.value)) {
      setInquiries(inquiryResult.value);
    } else {
      const loadError = inquiryResult.status === 'rejected' ? inquiryResult.reason : null;
      setInquiryError(loadError?.message || 'Gym inquiries are temporarily unavailable.');
    }
    setLoading(false);
  }, []);

  useEffect(() => { void loadGyms(); }, [loadGyms]);

  const filteredGyms = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    if (!search) return gyms;
    return gyms.filter((gym) => [gym.name, gym.area, gym.category, gym.id]
      .filter(Boolean)
      .join(' ')
      .toLocaleLowerCase()
      .includes(search));
  }, [gyms, query]);
  const eligibleInquiries = useMemo(() => inquiries.filter((inquiry) => (
    ['details_received', 'profile_setup'].includes(inquiry.status)
    && !gyms.some((gym) => gym.inquiryId === inquiry.id)
  )), [gyms, inquiries]);
  const createInquiry = eligibleInquiries.find((inquiry) => inquiry.id === createInquiryId)
    || eligibleInquiries[0]
    || null;

  async function setPublished(gym, published) {
    setBusyGymId(gym.id);
    setPublishError('');
    setNotice('');
    try {
      const result = await memberRequest(`/admin/gyms/${encodeURIComponent(gym.id)}/published`, {
        method: 'PATCH',
        body: { published },
      });
      setNotice(published
        ? result.emailDelivery?.owner
          ? `${gym.name} is published. The owner was emailed.`
          : `${gym.name} is published, but the owner email could not be sent. Check the email configuration.`
        : `${gym.name} is now hidden from the app.`);
      await loadGyms();
    } catch (requestError) {
      setPublishError(requestError.message || `Could not ${published ? 'publish' : 'hide'} ${gym.name}.`);
    } finally {
      setBusyGymId('');
    }
  }

  return <section className="admin-gym-workspace" aria-labelledby="admin-gym-profiles-title">
    <section className="admin-gym-create-entry" aria-labelledby="admin-gym-create-entry-title">
      <div>
        <h2 id="admin-gym-create-entry-title">Create gym profile</h2>
        <p>After the external form is complete, select the inquiry and save a private draft. Saving it emails the owner that setup has started. Publish it when the profile is ready.</p>
      </div>
      <div className="admin-gym-create-entry-actions">
        {eligibleInquiries.length > 0 && <label>
          Inquiry with form details received
          <select value={createInquiry?.id || ''} onChange={(event) => setCreateInquiryId(event.target.value)}>
            {eligibleInquiries.map((inquiry) => <option key={inquiry.id} value={inquiry.id}>
              {inquiry.gym_name}
            </option>)}
          </select>
        </label>}
        <button
          type="button"
          className="admin-gym-create-toggle"
          disabled={!createInquiry}
          onClick={() => {
            setSelectedInquiry(createInquiry);
            setEditingGym(null);
          }}
        >
          <Plus size={17} aria-hidden="true" />Create gym profile
        </button>
      </div>
      {!createInquiry && <p className="admin-gym-create-entry-empty">
        {inquiryError
          ? `Gym inquiries could not be loaded: ${inquiryError}`
          : loading
            ? 'Loading gym inquiries…'
            : 'No inquiry is ready for profile creation. In Gym inquiries, mark the external form details received first.'}
      </p>}
      {notice && <p className="admin-gym-create-entry-notice" role="status">{notice}</p>}
      {publishError && <p className="form-error admin-gym-create-entry-notice" role="alert">{publishError}</p>}
      {selectedInquiry && <div className="admin-gym-edit-panel admin-gym-create-entry-form"><GymCreateForm
        key={selectedInquiry.id}
        inquiry={selectedInquiry}
        onCreated={(result) => {
          setSelectedInquiry(null);
          setNotice(result.emailDelivery?.owner
            ? 'Draft profile saved. The owner was emailed that profile setup has started.'
            : result.emailDelivery?.alreadyNotified
              ? 'Draft profile saved. The owner was already updated when profile setup started.'
              : 'Draft profile saved, but the owner email could not be sent. Check the email configuration.');
          void loadGyms();
        }}
        onCancel={() => setSelectedInquiry(null)}
      /></div>}
    </section>

    <header className="admin-gym-list-heading">
      <div>
        <h2 id="admin-gym-profiles-title">Existing gym profiles</h2>
        <p>Draft profiles stay private. Use Publish when the profile is ready to appear in the app and notify the gym owner.</p>
      </div>
      <span>{gyms.length} {gyms.length === 1 ? 'profile' : 'profiles'}</span>
    </header>

    <div className="admin-gym-toolbar">
      <label className="admin-gym-search">
        <Search size={16} aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search gyms by name, area, or category" aria-label="Search gym profiles" />
      </label>
    </div>

    {editingGym && <div className="admin-gym-edit-panel"><GymCreateForm
      key={editingGym.id}
      gym={editingGym}
      onUpdated={() => { setEditingGym(null); void loadGyms(); }}
      onCancel={() => setEditingGym(null)}
    /></div>}

    {error && <div className="admin-gym-list-state" role="alert"><p>{error}</p><button type="button" onClick={loadGyms}>Try again</button></div>}
    {loading ? <p className="admin-gym-list-state" role="status">Loading gym profiles…</p>
      : !error && !filteredGyms.length ? <div className="admin-gym-list-state">
        <Building2 size={22} aria-hidden="true" />
        <strong>{gyms.length ? 'No matching gym profiles' : 'No gym profiles yet'}</strong>
        <span>{gyms.length ? 'Try another search.' : 'Gym inquiries with form details received can be used to create draft profiles.'}</span>
      </div>
        : <div className="admin-gym-profile-list">
          {filteredGyms.map((gym) => {
            const publiclyVisible = gym.published;
            return <article className="admin-gym-profile-row" key={gym.id}>
              {gym.image ? <img src={gym.image} alt="" loading="lazy" /> : <span className="admin-gym-profile-icon"><Building2 size={20} aria-hidden="true" /></span>}
              <div className="admin-gym-profile-copy">
                <strong>{gym.name}</strong>
                <span>{[gym.area, gym.category].filter(Boolean).join(' · ') || 'Gym listing'}{gym.sample ? ' · Demo listing' : publiclyVisible ? ' · Published' : ' · Draft'}</span>
              </div>
              <div className="admin-gym-profile-actions">
                <button type="button" onClick={() => { setSelectedInquiry(null); setEditingGym(gym); }} aria-label={`Edit ${gym.name} profile`}><Edit3 size={15} aria-hidden="true" /><span>Edit</span></button>
                {!gym.sample && <button
                  type="button"
                  disabled={busyGymId === gym.id}
                  onClick={() => void setPublished(gym, !gym.published)}
                  aria-label={`${gym.published ? 'Unpublish' : 'Publish'} ${gym.name}`}
                >
                  {gym.published ? <EyeOff size={15} aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />}
                  <span>{busyGymId === gym.id ? 'Updating…' : gym.published ? 'Unpublish' : 'Publish'}</span>
                </button>}
                {publiclyVisible && <Link to={`/gyms/${encodeURIComponent(gym.id)}`} aria-label={`View ${gym.name} profile`}>View <ArrowUpRight size={15} aria-hidden="true" /></Link>}
              </div>
            </article>;
          })}
        </div>}
  </section>;
}
