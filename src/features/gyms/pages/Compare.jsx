import { useContext, useRef, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowUpRight, ArrowLeftRight, Plus, X } from 'lucide-react';
import { DiscoverySearch } from '../../../shared/components/Discovery';
import { useGyms } from '../context/GymsContext';
import { CompareContext } from '../context/CompareContext';
import { money } from '../data/gyms';
import SampleNote from '../components/SampleNote';
import useTrainers from '../../trainers/useTrainers';

const price = (value) => Number.isFinite(value) ? money(value) : null;
const fields = {
  gym: [
    ['Monthly rate', (gym) => price(gym.monthly)],
    ['Day pass', (gym) => price(gym.day)],
    ['Neighborhood', (gym) => gym.area],
    ['Equipment', (gym) => gym.equipment],
    ['Amenities', (gym) => gym.amenities],
    ['Operating hours', (gym) => gym.hours],
  ],
  coach: [
    ['Specializations', (coach) => coach.specialties],
    ['Service areas', (coach) => coach.serviceAreas],
    ['Associated gyms', (coach) => coach.gyms?.map((gym) => [gym.name, gym.area].filter(Boolean).join(' · '))],
    ['Biography', (coach) => coach.bio],
  ],
};

function ComparisonValue({ value }) {
  if (Array.isArray(value)) {
    return value.length ? <ul>{value.map((item, index) => <li key={index}>{item}</li>)}</ul> : <span className="comparison-unavailable">Not listed</span>;
  }
  return value || <span className="comparison-unavailable">Not listed</span>;
}

function ComparisonPanel({ type, catalogue, loading, error, retry, children }) {
  const { selected, selectedCoaches, limit, changeSelection } = useContext(CompareContext);
  const [query, setQuery] = useState('');
  const [picker, setPicker] = useState(null);
  const searchContainer = useRef(null);
  const coachMode = type === 'coach';
  const directory = coachMode ? '/trainers' : '/gyms';
  const ids = coachMode ? selectedCoaches : selected;
  const list = new Map(catalogue.map((item) => [item.id, item]));
  const chosen = ids.map((id) => list.get(id) || { id, name: 'Unavailable ' + type, unavailable: true });
  const term = query.trim().toLowerCase();
  const options = catalogue.filter((item) => !ids.includes(item.id)
    && [item.name, item.area, ...(item.specialties || []), ...(item.serviceAreas || [])]
      .some((field) => field?.toLowerCase().includes(term)));
  const showPicker = picker !== null || Boolean(term);
  const replacing = picker !== null && picker !== 'add';

  function openPicker(mode) {
    setQuery('');
    setPicker(mode);
    searchContainer.current?.querySelector('input')?.focus();
  }

  function closePicker() {
    setPicker(null);
    setQuery('');
  }

  function pick(item) {
    changeSelection(type, item.id, item.name, replacing ? picker : undefined);
    closePicker();
  }

  return <>
    <div ref={searchContainer}>
      <DiscoverySearch value={query} onChange={setQuery} placeholder={'Search for ' + (coachMode ? 'coaches' : 'gyms')} />
    </div>
    {children}
    <div className="comparison-status">
      <p aria-live="polite">{ids.length} of {limit} {coachMode ? 'coaches' : 'gyms'} selected</p>
      <button className="button button-secondary" type="button" onClick={() => openPicker('add')} disabled={ids.length >= limit}>
        <Plus size={16} /> Add {type}
      </button>
    </div>
    {loading && <p className="discovery-status" role="status">Loading {coachMode ? 'coaches' : 'gyms'}…</p>}
    {error && <div className="discovery-status" role="alert"><p>{error}</p><button type="button" className="text-link" onClick={retry}>Try again</button></div>}
    {showPicker && <section className="comparison-picker" aria-labelledby="comparison-picker-title">
      <div className="discovery-section-heading"><h2 id="comparison-picker-title">
        {replacing ? 'Replace ' + (list.get(picker)?.name || type) : 'Choose a ' + type}
      </h2><button type="button" className="text-link" onClick={closePicker}>Close</button></div>
      {!loading && !error && (ids.length >= limit && !replacing
        ? <p>Remove or replace a selection to add another {type}.</p>
        : options.length > 0
          ? <ul>{options.map((item) => <li key={item.id}><button type="button" onClick={() => pick(item)}><span>{item.name}</span><Plus size={16} aria-hidden="true" /></button></li>)}</ul>
          : <p>{term ? 'No matching options.' : 'There are no more options to add.'}</p>)}
    </section>}
    <div className="comparison-results" style={{ '--comparison-count': chosen.length }}>
    {chosen.length > 0 && <div className="comparison-columns">
      {chosen.map((item) => <article className="comparison-choice" key={item.id}>
        <div className="comparison-photo">
          {(item.image || item.avatarUrl) && <img src={item.image || item.avatarUrl} alt="" />}
          <button type="button" onClick={() => {
            changeSelection(type, item.id, item.name);
            if (picker === item.id) closePicker();
          }} aria-label={'Remove ' + item.name}><X size={16} /></button>
        </div>
        <div className="comparison-choice-body">
          <h2>{item.unavailable ? item.name : <Link to={directory + '/' + encodeURIComponent(item.id)}>{item.name}</Link>}</h2>
          {(item.area || item.serviceAreas?.[0]) && <p>{item.area || item.serviceAreas[0]}</p>}
          <button type="button" className="comparison-replace" onClick={() => openPicker(item.id)}
            aria-label={'Replace ' + item.name}><ArrowLeftRight size={13} /> Replace</button>
        </div>
      </article>)}
    </div>}
    {!coachMode && <SampleNote gyms={chosen} />}
    {chosen.length < 2 && !loading && !error && <div className="discovery-status comparison-empty">
      <h2>{chosen.length ? 'Add one more to compare' : 'Choose what you want to compare'}</h2>
      <p>Select {chosen.length ? 'another ' + type : 'two or three ' + (coachMode ? 'coaches' : 'gyms')} to see the essentials side by side.</p>
      <Link className="text-link" to={directory}>Browse {coachMode ? 'coaches' : 'gyms'} <ArrowUpRight size={16} /></Link>
    </div>}
    {chosen.length >= 2 && <section className="comparison-table" aria-labelledby="comparison-essentials">
      <h2 id="comparison-essentials">The essentials</h2>
      <table role="table" aria-labelledby="comparison-essentials">
        <thead role="rowgroup"><tr role="row">
          <th className="comparison-attribute" scope="col" role="columnheader"><span className="sr-only">Attribute</span></th>
          {chosen.map((item) => <th key={item.id} scope="col" role="columnheader"><span className="sr-only">{item.name}</span></th>)}
        </tr></thead>
        <tbody role="rowgroup">
          {fields[type].map(([label, getValue], index) => <tr key={label} role="row">
            <th scope="row" role="rowheader">{label}</th>
            {chosen.map((item) => <td key={item.id} role="cell" className={type === 'gym' && index === 0 ? 'comparison-rate' : undefined}>
              <ComparisonValue value={getValue(item)} />
            </td>)}
          </tr>)}
        </tbody>
      </table>
    </section>}
    {chosen.length >= 2 && <div className="comparison-columns comparison-profile-links">
      {chosen.map((item) => item.unavailable ? <span key={item.id} /> : <Link key={item.id}
        className="button button-secondary" to={directory + '/' + encodeURIComponent(item.id)}>
        <span>View {item.name}</span> <ArrowUpRight size={14} aria-hidden="true" />
      </Link>)}
    </div>}
    </div>
  </>;
}

function GymComparison({ children }) {
  const { gyms, ...status } = useGyms();
  return <ComparisonPanel type="gym" catalogue={gyms} {...status}>{children}</ComparisonPanel>;
}

function CoachComparison({ children }) {
  const { trainers, ...status } = useTrainers();
  return <ComparisonPanel type="coach" catalogue={trainers} {...status}>{children}</ComparisonPanel>;
}

export default function Compare() {
  const [params, setParams] = useSearchParams();
  const coaches = params.get('tab') === 'coaches';
  const Panel = coaches ? CoachComparison : GymComparison;
  return <div className="container discovery-page comparison-page">
    <header className="discovery-heading"><h1>Find your kind of fit.</h1><p>Compare the essentials. Find what fits you.</p></header>
    <Panel>
      <div className="comparison-tabs" role="group" aria-label="Comparison category">
        <button type="button" aria-pressed={!coaches} onClick={() => setParams({})}>Gyms</button>
        <button type="button" aria-pressed={coaches} onClick={() => setParams({ tab: 'coaches' })}>Coaches</button>
      </div>
    </Panel>
  </div>;
}
