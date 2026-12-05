import { useCallback, useEffect, useRef, useState, type DependencyList } from 'react';

import { expireReservations, onDataChange } from '@/data/api';

type QueryState<T> = { data: T | undefined; error: unknown; loading: boolean };

/**
 * Reads data through an `api.ts` function and keeps it fresh.
 *
 *   const { data } = useQuery(() => getReservation(id), [id]);
 *
 * - `data` is `undefined` until the first answer arrives, so a screen can show its loading state.
 *   After that it keeps the last data while a refetch runs, so nothing flickers.
 * - It refetches when `deps` change and whenever `api.ts` reports a change (a write, or a realtime push).
 * - `refresh()` refetches on demand (pull to refresh) and resolves when the new data is in.
 */
export function useQuery<T>(fetcher: () => Promise<T>, deps: DependencyList) {
  const [state, setState] = useState<QueryState<T>>({ data: undefined, error: undefined, loading: true });
  const [version, setVersion] = useState(0);
  const latest = useRef(fetcher);
  const pending = useRef<(() => void)[]>([]);

  useEffect(() => {
    latest.current = fetcher;
  });

  useEffect(() => onDataChange(() => setVersion((v) => v + 1)), []);

  useEffect(() => {
    let current = true;
    latest
      .current()
      .then(
        (data) => current && setState({ data, error: undefined, loading: false }),
        (error: unknown) => current && setState((s) => ({ ...s, error, loading: false })),
      )
      .finally(() => {
        if (!current) return;
        pending.current.splice(0).forEach((done) => done());
      });
    return () => {
      current = false;
    };
    // `deps` is the caller's list; `version` bumps on every data change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [version, ...deps]);

  const refresh = useCallback(
    () =>
      new Promise<void>((resolve) => {
        pending.current.push(resolve);
        setVersion((v) => v + 1);
      }),
    [],
  );

  return { data: state.data, error: state.error, loading: state.loading, refresh };
}

/**
 * Checks for expired reservations every 30 seconds while the app is open.
 * With Supabase, pg_cron expires them on the server and this only refreshes what is on screen.
 */
export function useReservationExpiry() {
  useEffect(() => {
    void expireReservations();
    const timer = setInterval(() => void expireReservations(), 30_000);
    return () => clearInterval(timer);
  }, []);
}
