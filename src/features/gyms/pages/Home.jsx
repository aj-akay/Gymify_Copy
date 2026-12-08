import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, ArrowUpRight, Building2, Dumbbell, GitCompareArrows, MapPin, UserRound } from 'lucide-react';
import { useGyms } from '../context/GymsContext';
import { money } from '../data/gyms';
import SampleNote from '../components/SampleNote';
import GymDataState from '../components/GymDataState';
import GymCard from '../components/GymCard';
import CoachCard from '../../trainers/components/CoachCard';
import useTrainers from '../../trainers/useTrainers';
import { CompareCallout, DiscoverySearch } from '../../../shared/components/Discovery';
import './home.css';

const discoveryLinks = [
  { to: '/gyms', Icon: Dumbbell, title: 'Explore gyms', description: 'Find a space that fits your routine.' },
  { to: '/trainers', Icon: UserRound, title: 'Find a coach', description: 'Get guidance for your next goal.' },
  { to: '/compare', Icon: GitCompareArrows, title: 'Compare your options', description: 'See the essentials side by side.' },
];

function FeaturedGym({ gym }) {
  return <Link className="featured-gym" to={'/gyms/' + gym.id}>
    {gym.image && <img src={gym.image} alt="" />}
    <span className="featured-gym-caption">
      <span><strong>{gym.name}</strong><small>{gym.area}</small></span>
      {Number.isFinite(gym.monthly) && <span>{money(gym.monthly)}<small>/mo</small></span>}
    </span>
  </Link>;
}

export default function Home() {
  const { gyms } = useGyms();
  const { trainers, loading, error, retry } = useTrainers();
  const navigate = useNavigate();
  const [query, setQuery] = useState('');
  const [target, setTarget] = useState('gyms');
  const [searchOptions, setSearchOptions] = useState(false);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const featured = gyms.filter((entry) => entry.featured);
  const featuredIds = new Set(featured.map((gym) => gym.id));
  const featuredGyms = [...featured, ...gyms.filter((gym) => !featuredIds.has(gym.id))];
  const gym = featuredGyms[featuredIndex % featuredGyms.length];
  const additionalGyms = featuredGyms.filter((entry) => entry.id !== gym?.id).slice(0, 2);

  function search(event) {
    event.preventDefault();
    const term = query.trim();
    navigate('/' + target + (term ? '?q=' + encodeURIComponent(term) : ''));
  }

  return <div className="container discovery-page explore-page">
    <section className="explore-hero" aria-labelledby="explore-heading">
      <div className="explore-hero-copy">
        <p className="explore-desktop explore-local"><MapPin size={16} aria-hidden="true" /> Naga City, Camarines Sur</p>
        <h1 id="explore-heading" className="explore-hero-title">Find your gym.<br />Build your <em>momentum.</em></h1>
        <p className="explore-desktop explore-hero-intro">Discover gyms and coaches in Naga City. Find a place to train, get guidance for your goals, and compare your options.</p>
        <DiscoverySearch value={query} onChange={setQuery} onSubmit={search}
          placeholder="Search for gyms or coaches" filterProps={{
            'aria-label': 'Search options', 'aria-expanded': searchOptions, 'aria-controls': 'explore-search-options',
            onClick: () => setSearchOptions(!searchOptions),
          }}>
          <select className="explore-desktop explore-search-target" aria-label="Search category"
            value={target} onChange={(event) => setTarget(event.target.value)}>
            <option value="gyms">Gyms</option><option value="trainers">Coaches</option>
          </select>
          <button className="discovery-submit button" type="submit">Search</button>
        </DiscoverySearch>
        <div id="explore-search-options" className="explore-search-options" hidden={!searchOptions}>
          <label>Search in <select value={target} onChange={(event) => setTarget(event.target.value)}>
            <option value="gyms">Gyms</option><option value="trainers">Coaches</option>
          </select></label>
        </div>
      </div>
      <div className="explore-desktop explore-hero-visual">
        <span className="explore-photo-credit">Illustrative gym photo</span>
        <div className="explore-hero-overlay">
          <p>Make room<br />for progress.</p>
          <Link to="/gyms" className="explore-photo-link">
            <span className="explore-photo-pin"><MapPin size={20} aria-hidden="true" /></span>
            <span><strong>Explore gyms in Naga City</strong><small>Browse local training spaces</small></span>
            <ArrowUpRight size={19} aria-hidden="true" />
          </Link>
        </div>
      </div>
    </section>
    <nav className="explore-desktop explore-shortcuts" aria-label="Discover Spotter">
      {discoveryLinks.map(({ to, Icon, title, description }) => <Link to={to} key={to}>
        <Icon className="explore-shortcut-icon" size={21} aria-hidden="true" />
        <span><strong>{title}</strong><small>{description}</small></span>
        <ArrowRight size={16} aria-hidden="true" />
      </Link>)}
    </nav>
    <section className="explore-section" aria-labelledby="popular-gyms">
      <div className="discovery-section-heading">
        <div><h2 id="popular-gyms"><span className="explore-mobile">Popular gyms in Naga City</span><span className="explore-desktop">Different spaces. Same drive.</span></h2>
          <p className="explore-desktop">Explore local training spaces and see what each one offers.</p></div>
        <Link to="/gyms"><span className="explore-mobile">See all</span><span className="explore-desktop">Explore all gyms <ArrowUpRight size={16} /></span></Link>
      </div>
      <GymDataState>
        {gym ? <>
          <div className="featured-gym-grid">
            <div className="featured-gym-wrap" aria-live="polite">
              <FeaturedGym gym={gym} />
              {featuredGyms.length > 1 && <button type="button" className="featured-gym-next"
                onClick={() => setFeaturedIndex((value) => (value + 1) % featuredGyms.length)}
                aria-label="Next featured gym"><ArrowRight size={16} /></button>}
            </div>
            {additionalGyms.map((entry, index) => <div key={entry.id} className={'featured-gym-extra featured-gym-extra-' + (index + 1)}>
              <FeaturedGym gym={entry} />
            </div>)}
          </div>
          <div className="explore-desktop explore-gym-cards">
            {[gym, ...additionalGyms].map((entry) => <GymCard key={entry.id} gym={entry} />)}
          </div>
          <SampleNote gyms={[gym, ...additionalGyms]} />
        </> : <p className="discovery-status">No gym listings are available yet.</p>}
      </GymDataState>
    </section>
    <section className="explore-section" aria-labelledby="recommended-coaches">
      <div className="discovery-section-heading">
        <div><h2 id="recommended-coaches">Recommended coaches</h2>
          <p className="explore-desktop">Find a coach who specializes in the way you want to train.</p></div>
        <Link to="/trainers"><span className="explore-mobile">See all</span><span className="explore-desktop">Meet all coaches <ArrowUpRight size={16} /></span></Link>
      </div>
      {loading ? <p className="discovery-status" role="status">Finding coaches…</p> : error
        ? <div className="discovery-status" role="alert"><p>Coach listings are unavailable.</p><button type="button" className="text-link" onClick={retry}>Try again</button></div>
        : trainers.length > 0
          ? <div className="coach-grid">{trainers.slice(0, 6).map((coach) => <CoachCard key={coach.id} coach={coach} />)}</div>
          : <p className="discovery-status">No verified coaches are listed yet.</p>}
    </section>
    <div className="explore-next">
      <CompareCallout />
      <section className="explore-desktop explore-partners">
        <Building2 size={22} aria-hidden="true" />
        <h2>Your gym. Their next beginning.</h2>
        <p>Own a gym in Naga City? Help local gym-goers discover your space.</p>
        <Link className="text-link" to="/partners">Partner with Spotter <ArrowUpRight size={16} /></Link>
      </section>
    </div>
  </div>;
}
