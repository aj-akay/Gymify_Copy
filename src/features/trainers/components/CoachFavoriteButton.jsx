import { Heart } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../auth/context/AuthContext';
import { useCoachFavorites } from '../CoachFavorites';

export default function CoachFavoriteButton({ coach, compact = false }) {
  const { user, loading } = useAuth();
  const navigate = useNavigate();
  const { favoriteIds, toggleFavorite } = useCoachFavorites();
  const saved = favoriteIds.includes(coach.id);
  const label = (saved ? 'Remove ' : 'Save ') + coach.name + (saved ? ' from favorites' : ' to favorites');

  function toggle() {
    if (!user) {
      navigate('/login?next=%2Ftrainers%3Ftab%3Dfavorites');
      return;
    }
    toggleFavorite(coach.id);
  }

  return <button type="button" className={compact ? 'coach-favorite-icon' : 'button button-secondary'}
    onClick={toggle} disabled={loading} aria-pressed={saved} aria-label={label}>
    <Heart size={18} fill={saved ? 'currentColor' : 'none'} aria-hidden="true" />
    {!compact && (saved ? 'Favorited' : 'Favorite')}
  </button>;
}
