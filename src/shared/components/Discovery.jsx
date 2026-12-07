import { Link } from 'react-router-dom';
import searchIcon from '../assets/search.png';
import filterIcon from '../assets/filter.png';

export function DiscoverySearch({ value, onChange, onSubmit, placeholder, filterProps, children }) {
  const input = <label className="discovery-search-field">
    <img src={searchIcon} alt="" />
    <input type="search" value={value} onChange={(event) => onChange(event.target.value)}
      placeholder={placeholder} aria-label={placeholder} />
  </label>;
  const controls = <>{input}{filterProps && <button type="button" className="discovery-filter"
    aria-label="Filters" {...filterProps}><img src={filterIcon} alt="" /></button>}{children}</>;

  return onSubmit
    ? <form className="discovery-search" role="search" onSubmit={onSubmit}>{controls}</form>
    : <div className="discovery-search" role="search">{controls}</div>;
}

export function DiscoveryTabs({ favorites, onChange }) {
  return <div className="discovery-tabs" role="group" aria-label="Listing view">
    <button type="button" aria-pressed={!favorites} onClick={() => onChange(false)}>All</button>
    <button type="button" aria-pressed={favorites} onClick={() => onChange(true)}>Favorites</button>
  </div>;
}

export function CompareCallout({ coaches = false }) {
  return <section className="discovery-compare">
    <h2>{coaches ? 'Your next coach, side by side.' : 'Your next gym, side by side.'}</h2>
    <p>Compare up to 3.<br />Make a choice that works for you.</p>
    <Link className="button" to={coaches ? '/compare?tab=coaches' : '/compare'}>Start comparing</Link>
  </section>;
}
