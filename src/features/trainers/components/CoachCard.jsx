import { Link } from 'react-router-dom';
import { UserRound } from 'lucide-react';
import CoachFavoriteButton from './CoachFavoriteButton';

export default function CoachCard({ coach }) {
  const profile = '/trainers/' + encodeURIComponent(coach.id);
  return <article className="coach-tile">
    <CoachFavoriteButton coach={coach} compact />
    {coach.avatarUrl
      ? <img src={coach.avatarUrl} alt="" loading="lazy" />
      : <div className="coach-placeholder" aria-hidden="true"><UserRound size={52} /></div>}
    <div className="coach-summary">
      <h3><Link to={profile}>{coach.name}</Link></h3>
      {coach.visibilityTier === 'best' && <span className="business-rank-badge">Featured</span>}{coach.visibilityTier === 'better' && <span className="business-rank-badge">Promoted</span>}
      <p>{coach.specialties?.slice(0, 2).join(' · ') || coach.serviceAreas?.[0] || 'Naga City'}</p>
      <Link className="coach-book" to={profile} aria-label={'Book with ' + coach.name}>Book</Link>
    </div>
  </article>;
}
