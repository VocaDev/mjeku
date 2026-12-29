import { useCallback, useContext, useEffect, useRef, useState, useSyncExternalStore, type DependencyList } from 'react';

import { AccountContext } from '@/auth/account';
import { expireReservations, onDataChange } from '@/data/api';
import { attempt, toFailure, type Attempt, type Failure } from '@/lib/errors';
import { isOnline, onOnlineChange, onReconnect } from '@/lib/online';

type QueryState<T> = { account: number; data: T | undefined; error: unknown; loading: boolean };

const empty = <T,>(account: number): QueryState<T> => ({ account, data: undefined, error: undefined, loading: true });

/**
 * Reads data through an `api.ts` function and keeps it fresh.
 *
 *   const { data, failure, retry } = useQuery(() => getReservation(id), [id]);
 *
 * - `data` is `undefined` until the first answer arrives, so a screen can show its loading state.
 *   After that it keeps the last data while a refetch runs or fails, so nothing flickers and nothing vanishes offline.
 * - It refetches when `deps` change, whenever `api.ts` reports a change (a write, or a realtime push) and when the
 *   connection comes back.
 * - `failure` is the last read's error as `{ code, message }`, with the message in Albanian. `retry()` tries again.
 * - `refresh()` refetches on demand (pull to refresh) and resolves when the new data is in.
 * - Signing out or switching account empties it, so one person never sees what another loaded.
 */
export function useQuery<T>(fetcher: () => Promise<T>, deps: DependencyList) {
  const account = useContext(AccountContext);
  const [stored, setState] = useState<QueryState<T>>(() => empty(account));
  const [version, setVersion] = useState(0);
  const latest = useRef(fetcher);
  const pending = useRef<(() => void)[]>([]);

  // Dropped while rendering, not in an effect: the previous account's data is never drawn, not even once.
  if (stored.account !== account) setState(empty(account));
  const state = stored.account === account ? stored : empty<T>(account);

  useEffect(() => {
    latest.current = fetcher;
  });

  useEffect(() => onDataChange(() => setVersion((v) => v + 1)), []);
  useEffect(() => onReconnect(() => setVersion((v) => v + 1)), []);

  useEffect(() => {
    let current = true;
    latest
      .current()
      .then(
        (data) => current && setState({ account, data, error: undefined, loading: false }),
        (error: unknown) => current && setState((s) => ({
          ...(s.account === account ? s : empty<T>(account)), error, loading: false,
        })),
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
  }, [version, account, ...deps]);

  const refresh = useCallback(
    () =>
      new Promise<void>((resolve) => {
        pending.current.push(resolve);
        setVersion((v) => v + 1);
      }),
    [],
  );

  const retry = useCallback(() => {
    setState((s) => ({ ...s, error: undefined, loading: true }));
    return refresh();
  }, [refresh]);

  const failure: Failure | undefined = state.error === undefined ? undefined : toFailure(state.error);

  return { data: state.data, error: state.error, failure, loading: state.loading, refresh, retry };
}

/**
 * A write with its pending flag and its error in Albanian. It never throws.
 *
 *   const booking = useMutation(bookAppointment);
 *   const result = await booking.run({ doctorId, start, reason });
 *   if (!result.ok) showError(result.message);        // result.code: 'network', 'limit-reached', …
 *   else if (!result.value.ok) showSlotTaken();       // refusals that only this screen can explain
 */
export function useMutation<A extends unknown[], T>(write: (...args: A) => Promise<T>) {
  const [running, setRunning] = useState(0);
  const [failure, setFailure] = useState<Failure>();
  const latest = useRef(write);

  useEffect(() => {
    latest.current = write;
  });

  const run = useCallback(async (...args: A): Promise<Attempt<T>> => {
    setRunning((n) => n + 1);
    setFailure(undefined);
    const result = await attempt(() => latest.current(...args));
    setRunning((n) => n - 1);
    if (!result.ok) setFailure({ code: result.code, message: result.message });
    return result;
  }, []);

  const reset = useCallback(() => setFailure(undefined), []);

  return { run, pending: running > 0, failure, reset };
}

/** False while the server can't be reached. The last loaded data stays on screen; reads refetch by themselves. */
export function useOnline() {
  return useSyncExternalStore(onOnlineChange, isOnline, () => true);
}

/**
 * Checks for expired reservations every 30 seconds while the app is open.
 * With Supabase, pg_cron expires them on the server and the change arrives like any other, so this does nothing there.
 */
export function useReservationExpiry() {
  useEffect(() => {
    void expireReservations();
    const timer = setInterval(() => void expireReservations(), 30_000);
    return () => clearInterval(timer);
  }, []);
}
