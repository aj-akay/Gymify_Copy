import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Building2, Edit3, Plus, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { memberRequest } from '../../../services/memberApi';
import AdminGymApplications from './AdminGymApplications';
import GymCreateForm from './GymCreateForm';

function subscriptionIsActive(subscription) {
  return subscription?.status === 'active' && new Date(subscription.current_period_end) > new Date();
}

export default function AdminGymProfiles() {
  const [gyms, setGyms] = useState([]);
  const [applications, setApplications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [applicationError, setApplicationError] = useState('');
  const [query, setQuery] = useState('');
  const [editingGym, setEditingGym] = useState(null);
  const [selectedApplication, setSelectedApplication] = useState(null);
  const [createApplicationId, setCreateApplicationId] = useState('');
  const loadGyms = useCallback(async () => {
    setLoading(true);
    setError('');
    setApplicationError('');
    const [gymResult, applicationResult] = await Promise.allSettled([
      memberRequest('/admin/gyms'),
      memberRequest('/admin/gym-applications'),
    ]);
    if (gymResult.status === 'fulfilled' && Array.isArray(gymResult.value)) {
      setGyms(gymResult.value);
    } else {
      const loadError = gymResult.status === 'rejected' ? gymResult.reason : null;
      setError(loadError?.message || 'Gym profiles are temporarily unavailable.');
    }
    if (applicationResult.status === 'fulfilled' && Array.isArray(applicationResult.value)) {
      setApplications(applicationResult.value);
    } else {
      const loadError = applicationResult.status === 'rejected' ? applicationResult.reason : null;
      setApplicationError(loadError?.message || 'Gym applications are temporarily unavailable.');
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
  const eligibleApplications = useMemo(() => applications.filter((application) => (
    application.application_status === 'approved'
    && subscriptionIsActive(application.subscription)
    && !application.gym_id
  )), [applications]);
  const createApplication = eligibleApplications.find((application) => application.id === createApplicationId)
    || eligibleApplications[0]
    || null;

  return <section className="admin-gym-workspace" aria-labelledby="admin-gym-profiles-title">
    <AdminGymApplications
      applications={applications}
      loading={loading}
      loadError={applicationError}
      onRefresh={loadGyms}
      onCreateProfile={(application) => {
        setSelectedApplication(application);
        setEditingGym(null);
      }}
    />

    <section className="admin-gym-create-entry" aria-labelledby="admin-gym-create-entry-title">
      <div>
        <h2 id="admin-gym-create-entry-title">Create gym profile</h2>
        <p>Build a public listing from an approved application with verified, active Better or Best payment.</p>
      </div>
      <div className="admin-gym-create-entry-actions">
        {eligibleApplications.length > 1 && <label>
          Paid application
          <select value={createApplication?.id || ''} onChange={(event) => setCreateApplicationId(event.target.value)}>
            {eligibleApplications.map((application) => <option key={application.id} value={application.id}>
              {application.gym_name}
            </option>)}
          </select>
        </label>}
        {eligibleApplications.length === 1 && <p className="admin-gym-create-ready">
          Ready: <strong>{createApplication.gym_name}</strong>
        </p>}
        <button
          type="button"
          className="admin-gym-create-toggle"
          disabled={!createApplication}
          onClick={() => {
            setSelectedApplication(createApplication);
            setEditingGym(null);
          }}
        >
          <Plus size={17} aria-hidden="true" />Create gym profile
        </button>
      </div>
      {!createApplication && <p className="admin-gym-create-entry-empty">
        {applicationError
          ? 'Applications could not be loaded, so profile eligibility cannot be checked. Resolve the application error above and refresh.'
          : 'No eligible application yet. Record an application above, then verify its payment to enable profile creation.'}
      </p>}
      {selectedApplication && <div className="admin-gym-edit-panel admin-gym-create-entry-form"><GymCreateForm
        key={selectedApplication.id}
        application={selectedApplication}
        onCreated={() => { setSelectedApplication(null); void loadGyms(); }}
        onCancel={() => setSelectedApplication(null)}
      /></div>}
    </section>

    <header className="admin-gym-list-heading">
      <div>
        <h2 id="admin-gym-profiles-title">Existing gym profiles</h2>
        <p>Demo gyms remain visible for previews. Real gym profiles can only be created from a verified, active Better or Best application.</p>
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
        <span>{gyms.length ? 'Try another search.' : 'Verified applications can be used to build real gym profiles.'}</span>
      </div>
        : <div className="admin-gym-profile-list">
          {filteredGyms.map((gym) => {
            const application = applications.find((item) => item.id === gym.applicationId);
            const publiclyVisible = gym.published && (gym.sample || (
              application?.application_status === 'approved' && subscriptionIsActive(application?.subscription)
            ));
            return <article className="admin-gym-profile-row" key={gym.id}>
              {gym.image ? <img src={gym.image} alt="" loading="lazy" /> : <span className="admin-gym-profile-icon"><Building2 size={20} aria-hidden="true" /></span>}
              <div className="admin-gym-profile-copy">
                <strong>{gym.name}</strong>
                <span>{[gym.area, gym.category].filter(Boolean).join(' · ') || 'Gym listing'}{gym.sample ? ' · Demo listing' : publiclyVisible ? ' · Published' : ' · Hidden until payment is active'}</span>
              </div>
              <div className="admin-gym-profile-actions">
                <button type="button" onClick={() => { setSelectedApplication(null); setEditingGym(gym); }} aria-label={`Edit ${gym.name} profile`}><Edit3 size={15} aria-hidden="true" /><span>Edit</span></button>
                {publiclyVisible && <Link to={`/gyms/${encodeURIComponent(gym.id)}`} aria-label={`View ${gym.name} profile`}>View <ArrowUpRight size={15} aria-hidden="true" /></Link>}
              </div>
            </article>;
          })}
        </div>}
  </section>;
}
