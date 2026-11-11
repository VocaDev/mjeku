import { useState } from 'react';

import { haptic } from '@/lib/haptics';

/** Pull-to-refresh state. The demo data is local, so this only simulates a short network round-trip. */
export function useRefresh(ms = 700) {
  const [refreshing, setRefreshing] = useState(false);
  const onRefresh = () => {
    setRefreshing(true);
    setTimeout(() => {
      setRefreshing(false);
      haptic.light();
    }, ms);
  };
  return { refreshing, onRefresh };
}
