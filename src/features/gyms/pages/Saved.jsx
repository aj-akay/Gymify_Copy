import { Link } from 'react-router-dom';
import { ArrowUpRight, Bookmark } from 'lucide-react';
import { useGyms } from '../context/GymsContext';
import { useSavedGyms } from '../context/SavedContext';
import GymCard from '../components/GymCard';
import GymDataState from '../components/GymDataState';
import SampleNote from '../components/SampleNote';

export default function Saved() {
  const { gyms } = useGyms();
  const { savedIds, loading, error, retry } = useSavedGyms();
  const saved = gyms.filter((gym) => savedIds.includes(gym.id));
  const hasUnavailable = savedIds.length > saved.length;
  return <div className="container discovery-page support-page">
    <header className="discovery-heading support-heading">
      <div><h1>Saved gyms</h1><p>Keep your shortlist handy while you find the right place to train.</p></div>
      <Link className="button button-secondary support-action" to="/trainers?tab=favorites">Coach favorites <ArrowUpRight size={16} aria-hidden="true" /></Link>
    </header>
    {loading ? <p className="discovery-status" role="status">Loading saved gyms…</p> : error
      ? <div className="discovery-status" role="alert"><p>{error}</p><button type="button" className="text-link" onClick={retry}>Try again</button></div>
      : savedIds.length ? <GymDataState>
        {hasUnavailable && <p className="form-notice">Some saved gyms aren’t available in discovery right now.</p>}
        <SampleNote gyms={saved} />
        {saved.length > 0 && <div className="discovery-gym-grid">{saved.map((gym) => <GymCard key={gym.id} gym={gym} compact />)}</div>}
      </GymDataState>
      : <section className="profile-panel support-empty">
        <Bookmark size={24} aria-hidden="true" /><h2>Your shortlist is empty</h2>
        <p>Save a gym from its card or profile to find it here later.</p>
        <Link className="button support-action" to="/gyms">Explore gyms</Link>
      </section>}
  </div>;
}
