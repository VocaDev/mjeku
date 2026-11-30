import type { User } from './data-contract';
import type { SupabaseChannelLike, SupabaseClientLike, SupabaseSessionLike } from './supabase-client';

const TABLES = ['reservations', 'medicine_requests', 'request_targets', 'notifications', 'appointments'];
const CHANGE_DELAY_MS = 250;

export function createSupabaseObservers(
  getClient: () => SupabaseClientLike,
  readProfile: (session: SupabaseSessionLike) => Promise<User | null>,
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

  function changed() {
    if (changeTimer || dataListeners.size === 0) return;
    changeTimer = setTimeout(() => {
      changeTimer = undefined;
      for (const listener of [...dataListeners]) {
        if (dataListeners.has(listener)) listener();
      }
    }, CHANGE_DELAY_MS);
  }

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
      channel = { client, subscription: subscription.subscribe() };
    } catch {
      // Query calls surface configuration errors. Subscribing must be safe during mount.
    }
  }

  function updateChannelUser(id: string | null) {
    if (channelUserId === id) return;
    channelUserId = id;
    removeChannel();
    connectChannel();
    changed();
  }

  function publishSession(user: User | null, id = user?.id ?? null) {
    revision++;
    clearTimeout(profileTimer);
    profileTimer = undefined;
    const previous = currentUser;
    currentUser = user;
    updateChannelUser(id);
    if (previous === undefined || previous?.id !== user?.id || previous?.role !== user?.role ||
      previous?.linkedId !== user?.linkedId || previous?.name !== user?.name || previous?.email !== user?.email) {
      for (const listener of [...sessionListeners]) {
        if (sessionListeners.has(listener)) listener(user);
      }
    }
  }

  function observeAuth() {
    if (authSubscription) return;
    try {
      const { data: { subscription } } = getClient().auth.onAuthStateChange((event, session) => {
        if (event === 'TOKEN_REFRESHED' && currentUser?.id === session?.user.id) return;
        if (session && currentUser?.id === session.user.id && event !== 'USER_UPDATED') return;
        const latest = ++revision;
        clearTimeout(profileTimer);
        // Supabase invokes this callback while holding the auth lock.
        profileTimer = setTimeout(() => {
          profileTimer = undefined;
          if (authOperations > 0 || latest !== revision) return;
          if (!session) {
            publishSession(null);
            return;
          }
          updateChannelUser(session.user.id);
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
    channelUserId = null;
    revision++;
    clearTimeout(profileTimer);
    profileTimer = undefined;
  }

  return {
    changed,
    publishSession,
    async duringAuth<T>(operation: () => Promise<T>): Promise<T> {
      authOperations++;
      revision++;
      clearTimeout(profileTimer);
      try {
        return await operation();
      } finally {
        authOperations--;
      }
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
