import { onResume } from '../lib/online';
import type { User } from './data-contract';
import type { SupabaseChannelLike, SupabaseClientLike, SupabaseSessionLike } from './supabase-client';

const TABLES = ['reservations', 'medicine_requests', 'request_targets', 'notifications', 'appointments'];
const CHANGE_DELAY_MS = 250;

export function createSupabaseObservers(
  getClient: () => SupabaseClientLike,
  readProfile: (session: SupabaseSessionLike) => Promise<User | null>,
  clearAccountData: () => void,
) {
  const dataListeners = new Set<() => void>();
  const sessionListeners = new Set<(user: User | null) => void>();
  let channel: { client: SupabaseClientLike; subscription: SupabaseChannelLike } | undefined;
  let authSubscription: { unsubscribe(): void } | undefined;
  let changeTimer: ReturnType<typeof setTimeout> | undefined;
  let profileTimer: ReturnType<typeof setTimeout> | undefined;
  let currentUser: User | null | undefined;
  let channelUserId: string | null = null;
  let revision = 0;
  let channelNumber = 0;
  let authOperations = 0;
  let authQueue = Promise.resolve();
  let restores = 0;

  function changed() {
    if (changeTimer || dataListeners.size === 0) return;
    changeTimer = setTimeout(() => {
      changeTimer = undefined;
      for (const listener of [...dataListeners]) {
        if (dataListeners.has(listener)) listener();
      }
    }, CHANGE_DELAY_MS);
  }

  // A locked phone keeps no connection. A second call within the delay is the same reload.
  onResume(changed);

  function removeChannel() {
    if (!channel) return;
    const { client, subscription } = channel;
    channel = undefined;
    void Promise.resolve().then(() => client.removeChannel(subscription)).catch(() => {});
  }

  function connectChannel() {
    if (channel || dataListeners.size === 0) return;
    try {
      const client = getClient();
      // Use a fresh topic while Realtime finishes leaving the previous one.
      const topic = ++channelNumber;
      let subscription = client.channel(`mjeku-data-${topic}`);
      const onChange = () => {
        if (channel && channelNumber === topic) changed();
      };
      for (const table of TABLES) {
        subscription = subscription.on('postgres_changes', { event: '*', schema: 'public', table }, onChange);
      }
      let tried = false;
      const onStatus = (status: string) => {
        if (!channel || channelNumber !== topic) return;
        // Realtime does not send again what changed while it was away, so everything is read again.
        if (status === 'SUBSCRIBED' && tried) changed();
        tried = true;
      };
      channel = { client, subscription: subscription.subscribe(onStatus) };
    } catch {
      // Query calls surface configuration errors. Subscribing must be safe during mount.
    }
  }

  function updateChannelUser(id: string | null) {
    if (channelUserId === id) return;
    channelUserId = id;
    clearAccountData();
    removeChannel();
    connectChannel();
    changed();
  }

  function leavePreviousAccount(id: string) {
    if (currentUser && currentUser.id !== id) publishSession(null, id);
  }

  function publishSession(user: User | null, id = user?.id ?? null) {
    revision++;
    clearTimeout(profileTimer);
    profileTimer = undefined;
    const previous = currentUser;
    currentUser = user;
    updateChannelUser(id);
    if (previous === undefined || previous?.id !== user?.id || previous?.role !== user?.role ||
      previous?.linkedId !== user?.linkedId || previous?.name !== user?.name || previous?.email !== user?.email ||
      previous?.phone !== user?.phone) {
      for (const listener of [...sessionListeners]) {
        if (sessionListeners.has(listener)) listener(user);
      }
    }
  }

  function observeAuth() {
    if (authSubscription) return;
    try {
      const { data: { subscription } } = getClient().auth.onAuthStateChange((event, session) => {
        if (authOperations > 0 || (event === 'INITIAL_SESSION' && (restores > 0 || currentUser !== undefined))) return;
        if (event === 'TOKEN_REFRESHED' && session && currentUser?.id === session.user.id) return;
        if (session && currentUser?.id === session.user.id && event !== 'USER_UPDATED') return;
        let latest = ++revision;
        clearTimeout(profileTimer);
        // Supabase invokes this callback while holding the auth lock.
        profileTimer = setTimeout(() => {
          profileTimer = undefined;
          if (authOperations > 0 || latest !== revision) return;
          if (!session) {
            publishSession(null);
            return;
          }
          leavePreviousAccount(session.user.id);
          latest = revision;
          void readProfile(session).then((user) => {
            if (latest === revision) publishSession(user);
          }).catch(() => {
            if (latest === revision && currentUser?.id !== session.user.id) publishSession(null, session.user.id);
          });
        }, 0);
      });
      authSubscription = subscription;
    } catch {
      // restoreSession can surface configuration errors to the caller.
    }
  }

  function releaseAuth() {
    if (dataListeners.size || sessionListeners.size) return;
    authSubscription?.unsubscribe();
    authSubscription = undefined;
    currentUser = undefined;
    if (channelUserId !== null) clearAccountData();
    channelUserId = null;
    revision++;
    clearTimeout(profileTimer);
    profileTimer = undefined;
  }

  return {
    changed,
    leavePreviousAccount,
    publishSession,
    async restore(read: () => Promise<User | null>): Promise<User | null> {
      const latest = revision;
      restores++;
      try {
        const user = await read();
        if (latest !== revision) return currentUser ?? null;
        publishSession(user);
        return user;
      } finally {
        restores--;
      }
    },
    duringAuth<T>(operation: () => Promise<T>): Promise<T> {
      revision++;
      clearTimeout(profileTimer);
      const result = authQueue.then(async () => {
        authOperations++;
        try {
          return await operation();
        } finally {
          authOperations--;
        }
      });
      authQueue = result.then(() => {}, () => {});
      return result;
    },
    onDataChange(listener: () => void) {
      const notify = () => listener();
      dataListeners.add(notify);
      observeAuth();
      connectChannel();
      return () => {
        dataListeners.delete(notify);
        if (!dataListeners.size) {
          clearTimeout(changeTimer);
          changeTimer = undefined;
          removeChannel();
        }
        releaseAuth();
      };
    },
    onSessionChange(listener: (user: User | null) => void) {
      let delivered = false;
      const notify = (user: User | null) => {
        delivered = true;
        listener(user);
      };
      sessionListeners.add(notify);
      observeAuth();
      if (currentUser !== undefined) {
        queueMicrotask(() => {
          if (!delivered && sessionListeners.has(notify) && currentUser !== undefined) notify(currentUser);
        });
      }
      return () => {
        sessionListeners.delete(notify);
        releaseAuth();
      };
    },
  };
}
