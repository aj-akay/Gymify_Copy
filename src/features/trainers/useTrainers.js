import { useEffect, useState } from 'react';
import { fetchApi } from '../../services/api';

export default function useTrainers(query = '') {
  const [trainers, setTrainers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    const timeout = setTimeout(async () => {
      try {
        const data = await fetchApi('/trainers?q=' + encodeURIComponent(query), { signal: controller.signal });
        if (!Array.isArray(data)) throw new Error('Trainer listings are temporarily unavailable.');
        if (!controller.signal.aborted) setTrainers(data);
      } catch (requestError) {
        if (!controller.signal.aborted) setError(requestError.message || 'Could not load trainer profiles.');
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 180);

    return () => {
      clearTimeout(timeout);
      controller.abort();
    };
  }, [query, revision]);

  return { trainers, loading, error, retry: () => setRevision((value) => value + 1) };
}
