import { useContext, useEffect } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowUpRight, Check, Clock3, Dumbbell, Image, MapPin, Plus } from 'lucide-react';
import { useGyms } from '../context/GymsContext';
import { CompareContext } from '../context/CompareContext';
import { money } from '../data/gyms';
import SaveGymButton from '../components/SaveGymButton';
import SampleNote from '../components/SampleNote';
import { trackBusinessEvent } from '../../../services/businessAnalytics';

function FeatureList({ title, items, Icon }) {
  return <section className="profile-panel">
    <h2><Icon size={19} aria-hidden="true" /> {title}</h2>
    {items?.length
      ? <ul className="detail-feature-list">{items.map((item) => <li key={item}><Check size={16} aria-hidden="true" />{item}</li>)}</ul>
      : <p className="detail-muted">Details aren’t listed yet.</p>}
  </section>;
}

function Rate({ label, amount }) {
  return <div className="rate-line"><dt>{label}</dt><dd>{Number.isFinite(amount) ? money(amount) : 'Not listed'}</dd></div>;
}

export default function Detail() {
  const { gyms } = useGyms();
  const { id } = useParams();
  const gym = gyms.find((item) => item.id === id);
  const { selected, toggle } = useContext(CompareContext);

  useEffect(() => {
    if (gym && !gym.sample) trackBusinessEvent('gym', gym.id, 'profile_view');
  }, [gym?.id, gym?.sample]);

  if (!gym) return <div className="container discovery-page empty"><h1>Gym not found</h1><Link className="button" to="/gyms">Explore gyms</Link></div>;

  const compared = selected.includes(gym.id);
  const destination = gym.sample ? gym.area : gym.address || gym.area;
  const mapUrl = destination ? 'https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(destination + ', Naga City, Philippines') : null;

  return <div className="container discovery-page profile-page">
    <Link className="text-link profile-back" to="/gyms"><ArrowLeft size={17} /> All gyms</Link>
    <header className="discovery-heading profile-heading">
      <div>
        {gym.category && <span className="profile-category">{gym.category}</span>}
        <h1>{gym.name}</h1>
        {gym.tagline && <p className="business-tagline">{gym.tagline}</p>}
        {gym.area && <p>{gym.area}</p>}
      </div>
      <div className="profile-actions">
        <SaveGymButton gym={gym} />
        <button className="button button-secondary" type="button" aria-pressed={compared} onClick={() => toggle(gym.id)}>
          {compared ? <Check size={17} /> : <Plus size={17} />} {compared ? 'Remove from comparison' : 'Add to comparison'}
        </button>
        {compared && <Link className="text-link" to="/compare">View comparison <ArrowUpRight size={15} /></Link>}
      </div>
    </header>
    <SampleNote gyms={[gym]} />

    <div className="profile-layout">
      <div className="profile-stack">
        <figure className="profile-gym-photo">
          {gym.image ? <img src={gym.image} alt={gym.sample ? 'Illustrative stock gym photo' : gym.name} />
            : <div className="profile-no-photo"><Image size={32} aria-hidden="true" /> No gym photo available</div>}
          {gym.image && gym.sample && <figcaption>Illustrative photo</figcaption>}
        </figure>
        <section className="profile-panel"><h2>Overview</h2><p>{gym.description || 'This gym hasn’t provided an overview yet.'}</p></section>
        {gym.programs?.length > 0 && <section className="profile-panel business-showcase"><h2>Training programs</h2><div className="business-showcase-grid">{gym.programs.map((item) => <article key={item.name}><h3>{item.name}</h3>{item.description && <p>{item.description}</p>}</article>)}</div></section>}
        {gym.services?.length > 0 && <section className="profile-panel business-showcase"><h2>Services</h2><div className="business-showcase-grid">{gym.services.map((item) => <article key={item.name}><h3>{item.name}</h3>{item.description && <p>{item.description}</p>}{item.price && <strong>{item.price}</strong>}</article>)}</div></section>}
        {gym.portfolio?.length > 0 && <section className="profile-panel business-portfolio"><h2>Gym gallery</h2><div className="business-portfolio-grid">{gym.portfolio.map((item) => <figure key={item.url}><img src={item.url} alt={item.caption || gym.name} /><figcaption>{item.caption}</figcaption></figure>)}</div></section>}
        {gym.promotions?.length > 0 && <section className="profile-panel business-promotions"><h2>Current offers</h2>{gym.promotions.map((promo) => <article key={promo.id}><strong>{promo.title}</strong><p>{promo.description}</p>{promo.promo_code && <span>Use code <b>{promo.promo_code}</b></span>}</article>)}</section>}
        <div className="profile-feature-grid">
          <FeatureList title="Equipment" items={gym.equipment} Icon={Dumbbell} />
          <FeatureList title="Facilities and amenities" items={gym.amenities} Icon={Check} />
        </div>
      </div>
      <div className="profile-stack">
        <section className="profile-panel">
          <h2>{gym.sample ? 'Sample membership rates' : 'Membership rates'}</h2>
          <dl className="profile-rates"><Rate label="Monthly membership" amount={gym.monthly} /><Rate label="Day pass" amount={gym.day} /></dl>
          {gym.sample ? <p className="detail-muted">Illustrative prices. Membership and booking are unavailable for this sample.</p>
            : <p className="detail-muted">Confirm current rates directly with the gym.</p>}
        </section>
        <section className="profile-panel">
          <h2><MapPin size={19} aria-hidden="true" /> Location and contact</h2>
          <p>{gym.address || gym.area || 'Address not listed.'}</p>
          {mapUrl && <a className="text-link" href={mapUrl} target="_blank" rel="noreferrer">
            {gym.sample ? 'Open sample area on Google Maps' : 'Open in Google Maps'} <ArrowUpRight size={16} />
          </a>}
          {gym.contactUrl ? <a className="button button-secondary profile-contact" href={gym.contactUrl} target="_blank" rel="noreferrer" onClick={() => trackBusinessEvent('gym', gym.id, 'contact_click')}>Contact gym <ArrowUpRight size={16} /></a>
            : <p className="detail-muted">Contact information isn’t listed.</p>}
        </section>
        <section className="profile-panel">
          <h2><Clock3 size={19} aria-hidden="true" /> Operating hours</h2>
          <p className="profile-hours">{gym.hours || 'Operating hours aren’t listed.'}</p>
        </section>
      </div>
    </div>
  </div>;
}
