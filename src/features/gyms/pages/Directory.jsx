import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useGyms } from '../context/GymsContext';
import { useSavedGyms } from '../context/SavedContext';
import { useAuth } from '../../auth/context/AuthContext';
import SampleNote from '../components/SampleNote';
import GymCard from '../components/GymCard';
import { CompareCallout, DiscoverySearch, DiscoveryTabs } from '../../../shared/components/Discovery';

const initialFilterCount = 6;

function FilterOptions({ label, options, values, onToggle }) {
  const [showAll, setShowAll] = useState(false);
  const visibleOptions = showAll ? options : options.filter(
    (option, index) => index < initialFilterCount || values.includes(option)
  );

  return <details className="discovery-filter-group" open>
    <summary>{label}</summary>
    <fieldset aria-label={label}>
      {options.length === 0 && <p>No options available yet.</p>}
      {visibleOptions.map((value) => <label key={value}>
        <input type="checkbox" checked={values.includes(value)} onChange={() => onToggle(value)} /> {value}
      </label>)}
    </fieldset>
    {(showAll ? options.length > initialFilterCount : visibleOptions.length < options.length) &&
      <button type="button" className="text-link discovery-filter-more" aria-expanded={showAll}
        aria-label={(showAll ? 'Show less ' : 'Show more ') + label.toLowerCase()}
        onClick={() => setShowAll(!showAll)}>
        {showAll ? 'Show less' : 'Show more'}
      </button>}
  </details>;
}

export default function Directory() {
  const { gyms, equipmentOptions, amenityOptions } = useGyms();
  const { user, loading: authLoading } = useAuth();
  const { savedIds, loading: savedLoading, error, retry } = useSavedGyms();
  const [params, setParams] = useSearchParams();
  const [showFilters, setShowFilters] = useState(false);
  const q = params.get('q') || '';
  const budget = params.get('budget') || '';
  const equipment = params.getAll('equipment');
  const amenities = params.getAll('amenities');
  const sort = params.get('sort') || 'featured';
  const favorites = params.get('tab') === 'favorites';

  function update(key, ...values) {
    setParams((current) => {
      const next = new URLSearchParams(current);
      next.delete(key);
      values.filter(Boolean).forEach((value) => next.append(key, value));
      return next;
    }, { replace: true });
  }

  function toggleFilter(key, value) {
    const values = params.getAll(key);
    update(key, ...(values.includes(value) ? values.filter((item) => item !== value) : [...values, value]));
  }

  function reset() {
    setParams(favorites ? { tab: 'favorites' } : {}, { replace: true });
  }

  const results = gyms
    .filter((gym) => !favorites || savedIds.includes(gym.id))
    .filter((gym) => (gym.name + ' ' + gym.area + ' ' + gym.category).toLowerCase().includes(q.trim().toLowerCase()))
    .filter((gym) => !budget || gym.monthly <= Number(budget))
    .filter((gym) => equipment.every((value) => gym.equipment?.includes(value)))
    .filter((gym) => amenities.every((value) => gym.amenities?.includes(value)))
    .sort((a, b) => sort === 'low' ? a.monthly - b.monthly : sort === 'high' ? b.monthly - a.monthly : 0);
  const hasFilters = Boolean(q.trim() || budget || equipment.length || amenities.length);

  return <div className="container discovery-page gym-directory">
    <header className="discovery-heading"><h1>Find a gym</h1><p>Your next workout starts in Naga City.</p></header>
    <div className="gym-directory-layout">
    <DiscoverySearch value={q} onChange={(value) => update('q', value)} placeholder="Search for gyms"
      filterProps={{ 'aria-expanded': showFilters, 'aria-controls': 'gym-filters', onClick: () => setShowFilters(!showFilters) }} />
    <aside className="discovery-filters" id="gym-filters" data-expanded={showFilters} aria-labelledby="gym-filter-title">
      <h2 id="gym-filter-title">Filters</h2>
      <label>Monthly budget
        <select value={budget} onChange={(event) => update('budget', event.target.value)}>
          <option value="">Any price</option><option value="1000">Up to ₱1,000</option>
          <option value="1500">Up to ₱1,500</option><option value="2000">Up to ₱2,000</option>
        </select>
      </label>
      {[['Equipment', 'equipment', equipmentOptions, equipment], ['Amenities', 'amenities', amenityOptions, amenities]].map(([label, key, options, values]) =>
        <FilterOptions key={key} label={label} options={options} values={values}
          onToggle={(value) => toggleFilter(key, value)} />)}
    </aside>
    <div className="gym-directory-results">
    <DiscoveryTabs favorites={favorites} onChange={(value) => update('tab', value ? 'favorites' : '')} />
    {hasFilters && <div className="active-filters" aria-label="Active filters">
      {q.trim() && <button type="button" onClick={() => update('q')}>Search: {q.trim()} ×</button>}
      {budget && <button type="button" onClick={() => update('budget')}>Up to ₱{Number(budget).toLocaleString()} ×</button>}
      {equipment.map((value) => <button type="button" key={value} onClick={() => toggleFilter('equipment', value)}>{value} ×</button>)}
      {amenities.map((value) => <button type="button" key={value} onClick={() => toggleFilter('amenities', value)}>{value} ×</button>)}
      <button type="button" onClick={reset}>Clear filters</button>
    </div>}
    <section aria-labelledby="gym-results">
      <div className="discovery-section-heading">
        <h2 id="gym-results">{favorites ? 'Favorite gyms' : 'Gyms in Naga City'}</h2>
        <select className="discovery-sort" aria-label="Sort gyms" value={sort} onChange={(event) => update('sort', event.target.value === 'featured' ? '' : event.target.value)}>
          <option value="featured">Recommended</option><option value="low">Lowest price</option><option value="high">Highest price</option>
        </select>
      </div>
      {favorites && (authLoading || savedLoading) ? <p className="discovery-status" role="status">Loading favorites…</p>
        : favorites && !user ? <p className="discovery-status"><Link className="text-link" to="/login?next=%2Fsaved">Sign in to view saved gyms</Link></p>
        : favorites && error ? <div className="discovery-status" role="alert"><p>{error}</p><button className="text-link" type="button" onClick={retry}>Try again</button></div>
        : <>
          <SampleNote gyms={results} />
          <div className="discovery-gym-grid">{results.map((gym) => <GymCard key={gym.id} gym={gym} compact />)}</div>
          {!results.length && <p className="discovery-status" role="status">{hasFilters ? 'No gyms match those filters.' : favorites ? 'No favorite gyms yet.' : 'No gyms listed yet.'}</p>}
        </>}
    </section>
    <CompareCallout />
    </div>
    </div>
  </div>;
}
