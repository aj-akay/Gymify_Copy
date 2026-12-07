import { createContext, useContext, useMemo, useState } from 'react';
import { useAuth } from '../auth/context/AuthContext';

const CoachFavorites = createContext(null);

function readFavorites(storageKey) {
  if (!storageKey) return [];
  try {
    const stored = JSON.parse(localStorage.getItem(storageKey));
    return Array.isArray(stored) ? [...new Set(stored.filter((id) => typeof id === 'string'))] : [];
  } catch {
    return [];
  }
}

export function CoachFavoritesProvider({ children }) {
  const { user } = useAuth();
  const key = user ? 'gymify:coach-favorites:v1:' + encodeURIComponent(user.id) : null;
  const storedIds = useMemo(() => readFavorites(key), [key]);
  const [edited, setEdited] = useState(null);
  const favoriteIds = edited?.key === key ? edited.ids : storedIds;
  const storageUnavailable = edited?.key === key && edited.failed;

  function toggleFavorite(id) {
    if (!key) return;
    const ids = favoriteIds.includes(id) ? favoriteIds.filter((entry) => entry !== id) : [...favoriteIds, id];
    let failed = false;
    try {
      localStorage.setItem(key, JSON.stringify(ids));
    } catch {
      failed = true;
    }
    setEdited({ key, ids, failed });
  }

  return <CoachFavorites.Provider value={{ favoriteIds, toggleFavorite, storageUnavailable }}>
    {children}
  </CoachFavorites.Provider>;
}

export function useCoachFavorites() {
  return useContext(CoachFavorites);
}
