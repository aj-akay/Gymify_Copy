import SaveGymButton from './SaveGymButton';
import { useContext } from 'react';
import { Link } from 'react-router-dom';
import { ArrowUpRight, MapPin, Check, Plus } from 'lucide-react';
import { money } from '../data/gyms';
import { CompareContext } from '../context/CompareContext';

export default function GymCard({
  gym: g, compact = false
}) {
  const {
    selected,
    toggle
  } = useContext(CompareContext);
  const added = selected.includes(g.id);
  if (compact) {
    const detail = '/gyms/' + g.id;
    return <article className="gym-listing">
      <Link className="gym-listing-photo" to={detail} aria-label={'View ' + g.name}>
        {g.image && <img loading="lazy" src={g.image} alt="" />}
      </Link>
      <div className="gym-listing-content">
        <h3><Link to={detail}>{g.name}</Link></h3>
        {g.visibilityTier === 'best' && <span className="business-rank-badge">Featured</span>}{g.visibilityTier === 'better' && <span className="business-rank-badge">Promoted</span>}
        <p>{g.area}</p>
        {Number.isFinite(g.monthly) && <div className="gym-listing-price"><strong>{money(g.monthly)}</strong><small>per month</small></div>}
      </div>
      <SaveGymButton gym={g} compact />
      <button type="button" className="gym-listing-compare" onClick={() => toggle(g.id)} aria-pressed={added}
        aria-label={added ? 'Remove ' + g.name + ' from comparison' : 'Add ' + g.name + ' to comparison'}>
        {added ? <Check size={17} /> : <Plus size={17} />}
      </button>
    </article>;
  }
  return <article className="gym-card"><Link to={'/gyms/' + g.id} className="card-image"><img loading="lazy" src={g.image} alt={g.sample ? `Illustrative stock fitness photo for ${g.name}` : `${g.name} gym`} />{g.sample && <span className="sample-badge">SAMPLE LISTING</span>}{g.visibilityTier === 'best' && <span className="business-rank-badge business-rank-featured">Featured</span>}{g.visibilityTier === 'better' && <span className="business-rank-badge business-rank-promoted">Promoted</span>}<span className="card-category">{g.category}</span></Link><div className="card-body"><div className="location"><MapPin size={14} />{g.area}, Naga City</div><Link className="card-name" to={'/gyms/' + g.id}>{g.name}<ArrowUpRight size={19} /></Link><div className="tags">{g.equipment.slice(0, 2).map(x => <span key={x}>{x}</span>)}<span>+{Math.max(0, g.equipment.length + g.amenities.length - 2)} more</span></div><div className="card-bottom"><div><strong>{money(g.monthly)}</strong><span> / month</span><small>{g.sample ? 'Sample monthly rate' : 'Monthly membership'}</small></div><button className={'compare-add ' + (added ? 'added' : '')} onClick={() => toggle(g.id)} aria-pressed={added} aria-label={`${added ? 'Remove' : 'Add'} ${g.name} ${added ? 'from' : 'to'} comparison`}>{added ? <Check size={15} /> : <Plus size={15} />} {added ? 'Added' : 'Compare'}</button></div></div><SaveGymButton gym={g} /></article>;
}
