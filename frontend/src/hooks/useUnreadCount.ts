import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { api } from '../api';
import { useAuth } from '../context/AuthContext';

/** Number of unread notifications for the signed-in user. Refreshes whenever the screen comes into focus. */
export function useUnreadCount() {
  const { user } = useAuth();
  const [count, setCount] = useState(0);
  useFocusEffect(
    useCallback(() => {
      if (!user) { setCount(0); return; }
      let alive = true;
      api.get('/notifications')
        .then(({ data }) => { if (alive) setCount((data || []).filter((n: any) => !n.read).length); })
        .catch(() => {});
      return () => { alive = false; };
    }, [user]),
  );
  return count;
}
