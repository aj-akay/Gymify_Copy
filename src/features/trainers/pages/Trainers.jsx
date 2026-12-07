import { Link, useSearchParams } from 'react-router-dom';
import { CompareCallout, DiscoverySearch, DiscoveryTabs } from '../../../shared/components/Discovery';
import { useAuth } from '../../auth/context/AuthContext';
import { useCoachFavorites } from '../CoachFavorites';
import CoachCard from '../components/CoachCard';
import DemoTrainerCard from '../components/DemoTrainerCard';
import useTrainers from '../useTrainers';

export default function Trainers() {
  const [params, setParams] = useSearchParams();
  const { user, loading: checkingAccount } = useAuth();
  const { favoriteIds, storageUnavailable } = useCoachFavorites();
  const query = params.get('q') || '';
  const favorites = params.get('tab') === 'favorites';
  const { trainers, loading, error, retry } = useTrainers(query);
  const results = favorites ? trainers.filter((coach) => favoriteIds.includes(coach.id)) : trainers;

  function update(key, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  }

  return <div className="container discovery-page">
    <header className="discovery-heading"><h1>Find a coach</h1><p>The right guidance for your next goal.</p></header>
    <DiscoverySearch value={query} onChange={(value) => update('q', value)} placeholder="Search for coaches or other specialties" />
    <DiscoveryTabs favorites={favorites} onChange={(value) => update('tab', value ? 'favorites' : '')} />
    <section aria-labelledby="coach-results">
      <div className="discovery-section-heading"><h2 id="coach-results">{favorites ? 'Favorite coaches' : 'Coaches in Naga City'}</h2></div>
      {favorites && user && <p className="local-favorites-note" role={storageUnavailable ? 'status' : undefined}>
        {storageUnavailable ? 'Browser storage is unavailable. Changes last until you leave this session.' : 'Coach favorites are saved in this browser for your account.'}
      </p>}
      {favorites && checkingAccount ? <p className="discovery-status" role="status">Checking your session…</p>
        : favorites && !user ? <p className="discovery-status"><Link className="text-link" to="/login?next=%2Ftrainers%3Ftab%3Dfavorites">Sign in to view favorite coaches</Link></p>
        : loading ? <p className="discovery-status" role="status">Finding coaches…</p>
        : error ? <div className="discovery-status" role="alert"><p>{error}</p><button type="button" className="text-link" onClick={retry}>Try again</button></div>
        : results.length > 0
          ? <div className="coach-grid">{results.map((coach) => <CoachCard key={coach.id} coach={coach} />)}</div>
          : <div className="discovery-status" role="status">
            <p>{query.trim() ? 'No coaches match that search.' : favorites ? 'No favorite coaches are currently listed. Use the heart on a coach card to save them.' : 'No verified coaches are listed yet.'}</p>
            {query.trim() && <button type="button" className="text-link" onClick={() => update('q', '')}>Clear search</button>}
          </div>}
    </section>
    <CompareCallout coaches />
    {__GYMIFY_DEMO__ && <details className="coach-demo"><summary>Preview a demo coach</summary><DemoTrainerCard /></details>}
    <p className="trainer-footnote">Coach profiles are reviewed before appearing publicly. Training and payment are arranged directly with the coach.</p>
  </div>;
}
