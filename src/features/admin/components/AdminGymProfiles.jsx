import { useCallback, useEffect, useMemo, useState } from 'react';
import { ArrowUpRight, Building2, Edit3, Plus, Search } from 'lucide-react';
import { Link } from 'react-router-dom';
import { memberRequest } from '../../../services/memberApi';
import GymCreateForm from './GymCreateForm';

export default function AdminGymProfiles() {
  const [gyms, setGyms] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [query, setQuery] = useState('');
  const [showCreateForm, setShowCreateForm] = useState(false);
  const [editingGym, setEditingGym] = useState(null);
  const loadGyms = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const results = await memberRequest('/admin/gyms');
      if (!Array.isArray(results)) throw new Error('Gym profiles are temporarily unavailable.');
      setGyms(results);
    } catch (loadError) {
      setError(loadError.message || 'Could not load gym profiles. Please try again.');
    } finally {
      setLoading(false);
    }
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

  return <section className="admin-gym-workspace" aria-labelledby="admin-gym-profiles-title">
    <header className="admin-gym-list-heading">
      <div>
        <h2 id="admin-gym-profiles-title">Existing gym profiles</h2>
        <p>Search existing listings and open published profiles to review their public details.</p>
      </div>
      <span>{gyms.length} {gyms.length === 1 ? 'profile' : 'profiles'}</span>
    </header>

    <div className="admin-gym-toolbar">
      <label className="admin-gym-search">
        <Search size={16} aria-hidden="true" />
        <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search gyms by name, area, or category" aria-label="Search gym profiles" />
      </label>
      <button type="button" className="admin-gym-create-toggle" aria-expanded={showCreateForm} aria-controls="admin-gym-create-panel" onClick={() => { setEditingGym(null); setShowCreateForm((open) => !open); }}>
        <Plus size={17} aria-hidden="true" />{showCreateForm ? 'Close form' : 'Create gym profile'}
      </button>
    </div>

    {showCreateForm && <div id="admin-gym-create-panel"><GymCreateForm onCreated={loadGyms} /></div>}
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
        <span>{gyms.length ? 'Try another search.' : 'Create a profile to publish your first gym listing.'}</span>
      </div>
        : <div className="admin-gym-profile-list">
          {filteredGyms.map((gym) => <article className="admin-gym-profile-row" key={gym.id}>
            {gym.image ? <img src={gym.image} alt="" loading="lazy" /> : <span className="admin-gym-profile-icon"><Building2 size={20} aria-hidden="true" /></span>}
            <div className="admin-gym-profile-copy">
              <strong>{gym.name}</strong>
              <span>{[gym.area, gym.category].filter(Boolean).join(' · ') || 'Gym listing'}{gym.published ? '' : ' · Not published'}</span>
            </div>
            <div className="admin-gym-profile-actions">
              <button type="button" onClick={() => { setShowCreateForm(false); setEditingGym(gym); }} aria-label={`Edit ${gym.name} profile`}><Edit3 size={15} aria-hidden="true" /><span>Edit</span></button>
              {gym.published && <Link to={`/gyms/${encodeURIComponent(gym.id)}`} aria-label={`View ${gym.name} profile`}>View <ArrowUpRight size={15} aria-hidden="true" /></Link>}
            </div>
          </article>)}
        </div>}
  </section>;
}
