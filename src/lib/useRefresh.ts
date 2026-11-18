import { useState } from 'react';

import { haptic } from '@/lib/haptics';

/**
 * Pull-to-refresh state. Pass the `refresh` of `useQuery` to really refetch.
 * It always lasts at least `ms`, so the loading state is visible even when the data is local (demo).
 */
export function useRefresh(refetch?: () => Promise<unknown>, ms = 700) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    setRefreshing(true);
    const minimum = new Promise((resolve) => setTimeout(resolve, ms));
    Promise.all([refetch?.(), minimum])
      .catch(() => undefined)
      .finally(() => {
        setRefreshing(false);
        haptic.light();
      });
  };
  return { refreshing, onRefresh };
}
