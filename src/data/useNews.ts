import { useCallback, useEffect, useState } from 'react';

import { NEWS_SOURCES, connectionLost, fetchSource, mergeNews, type NewsItem } from '@/data/news';

export type NewsState = {
  items: NewsItem[];
  /** When the last refresh finished. */
  updatedAt: number | null;
  /** Sources that could not be read in the last refresh. */
  failed: string[];
  /** Why nothing could be read in the last refresh: no connection, or sources that did not give any news. */
  problem?: 'offline' | 'sources';
};

// Kept while the app runs, so switching tabs doesn't fetch everything again.
let cache: NewsState = { items: [], updatedAt: null, failed: [] };
let inFlight: Promise<NewsState> | null = null;

/** Every 10 minutes while the Lajme tab is open counts as "live" for news. */
export const NEWS_REFRESH_MS = 10 * 60_000;

function load(): Promise<NewsState> {
  inFlight ??= Promise.allSettled(NEWS_SOURCES.map((s) => fetchSource(s)))
    .then((results) => {
      const lists: NewsItem[][] = [];
      const failed: string[] = [];
      const reasons: unknown[] = [];
      results.forEach((r, i) => {
        if (r.status === 'fulfilled') lists.push(r.value);
        else {
          failed.push(NEWS_SOURCES[i].name);
          reasons.push(r.reason);
        }
      });
      const browserOnline = typeof document === 'undefined' ? undefined : navigator.onLine;
      cache = lists.length ? { items: mergeNews(lists), updatedAt: Date.now(), failed }
        // The stories from before stay.
        : { items: cache.items, updatedAt: Date.now(), failed, problem: connectionLost(reasons, browserOnline) ? 'offline' : 'sources' };
      return cache;
    })
    .finally(() => {
      inFlight = null;
    });
  return inFlight;
}

export function useNews(active: boolean) {
  const [state, setState] = useState<NewsState>(cache);
  const [loading, setLoading] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      setState(await load());
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!active) return;
    const stale = !cache.updatedAt || Date.now() - cache.updatedAt > NEWS_REFRESH_MS;
    const first = stale ? setTimeout(() => void refresh(), 0) : undefined;
    const timer = setInterval(() => void refresh(), NEWS_REFRESH_MS);
    return () => {
      clearTimeout(first);
      clearInterval(timer);
    };
  }, [active, refresh]);

  return { ...state, loading, refresh };
}
