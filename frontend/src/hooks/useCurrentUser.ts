import { useState, useEffect, useCallback } from 'react';
import { usersApi } from '../api/users';
import type { User } from '../api/users';

export default function useCurrentUser() {
  const [currentUser, setCurrentUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<any>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const res = await usersApi.getCurrentUser();
      setCurrentUser(res.data.data);
      setError(null);
    } catch (err) {
      setError(err);
      setCurrentUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  return { currentUser, loading, error, refresh: load } as const;
}
