// The one Supabase client of the app. It is created on first use, which only happens in Supabase mode.
//
// The session is kept in `localStorage`: on the phone that is expo-sqlite's implementation (the install import below),
// on web it is the browser's own, and the import does nothing there.
// https://docs.expo.dev/guides/using-supabase/
import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

import { checkConnection, resumed, setProbe, trackedFetch } from '../lib/online';
import { DataError } from './data-contract';

export interface SupabaseErrorLike {
  message: string;
  code?: string;
  name?: string;
  status?: number;
  statusCode?: string | number;
}

interface Response<T> {
  data: T;
  error: SupabaseErrorLike | null;
  status?: number;
}

interface AuthUser {
  id: string;
  identities?: readonly unknown[];
}

export interface SupabaseSessionLike {
  user: AuthUser;
}

export interface SupabaseChannelLike {
  on(
    type: 'postgres_changes',
    filter: { event: '*'; schema: string; table: string },
    callback: () => void,
  ): SupabaseChannelLike;
  /** `status` is `SUBSCRIBED` after every join, also the one after a break. */
  subscribe(callback?: (status: string) => void): SupabaseChannelLike;
}

export interface SupabaseClientLike {
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<Response<unknown>>;
  auth: {
    signInWithPassword(credentials: { email: string; password: string }): Promise<Response<{ session: SupabaseSessionLike | null }>>;
    signUp(credentials: {
      email: string;
      password: string;
      options: { data: Record<string, unknown>; emailRedirectTo?: string };
    }): Promise<Response<{ user: AuthUser | null; session: SupabaseSessionLike | null }>>;
    signOut(options?: { scope: 'local' }): Promise<{ error: SupabaseErrorLike | null }>;
    getSession(): Promise<Response<{ session: SupabaseSessionLike | null }>>;
    onAuthStateChange(callback: (event: string, session: SupabaseSessionLike | null) => void): {
      data: { subscription: { unsubscribe(): void } };
    };
    resetPasswordForEmail(email: string, options?: { redirectTo: string }): Promise<Response<unknown>>;
    updateUser(attributes: { password: string }): Promise<Response<{ user: AuthUser | null }>>;
    exchangeCodeForSession(code: string): Promise<Response<{ session: SupabaseSessionLike | null }>>;
  };
  channel(name: string): SupabaseChannelLike;
  removeChannel(channel: SupabaseChannelLike): PromiseLike<unknown>;
  storage: {
    from(bucket: string): {
      upload(
        path: string,
        data: ArrayBuffer,
        options: { contentType: string; upsert: false },
      ): Promise<Response<{ path: string } | null>>;
      createSignedUrl(path: string, expiresInSeconds: number): Promise<Response<{ signedUrl: string } | null>>;
      createSignedUrls(paths: string[], expiresInSeconds: number): Promise<
        Response<{ path: string | null; signedUrl: string | null }[] | null>>;
      list(folder: string): Promise<Response<{ name: string }[] | null>>;
      remove(paths: string[]): Promise<Response<unknown>>;
    };
  };
}

// Expo inlines these only when they are read by their full name.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL?.trim() ?? '';
const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';

/** What is wrong with the two Supabase variables, in words for the screen, or nothing when both are usable. */
export function supabaseConfigProblem(): string | null {
  const missing = [
    url ? null : 'EXPO_PUBLIC_SUPABASE_URL',
    publishableKey ? null : 'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  ].filter((name) => name !== null);
  if (missing.length) {
    return `Mungon ${missing.join(' dhe ')}. Plotësoje te .env.local dhe nise aplikacionin përsëri.`;
  }
  if (!/^https?:\/\/[^\s/]+/.test(url)) {
    return 'EXPO_PUBLIC_SUPABASE_URL nuk është adresë e vlefshme. Duhet të fillojë me https://.';
  }
  return null;
}

let client: SupabaseClientLike | undefined;

export function getSupabaseClient(): SupabaseClientLike {
  if (client) return client;

  const problem = supabaseConfigProblem();
  if (problem) throw new DataError('unknown', problem);

  const supabase = createClient(url, publishableKey, {
    auth: {
      storage: localStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
      // A link in an email carries a code that only this phone can use, never the session itself.
      // https://supabase.com/docs/guides/auth/sessions/pkce-flow
      flowType: 'pkce',
    },
    // Every request tells the app whether the server can be reached (`useOnline`).
    global: { fetch: trackedFetch },
  });

  // While offline, asks again until the server answers. Any answer counts, whatever its status.
  setProbe(async () => {
    const abort = new AbortController();
    const timer = setTimeout(() => abort.abort(), 5000);
    try {
      await fetch(`${url.replace(/\/+$/, '')}/auth/v1/health`, { headers: { apikey: publishableKey }, signal: abort.signal });
    } finally {
      clearTimeout(timer);
    }
  });

  let away = false;
  AppState.addEventListener('change', (state) => {
    // A browser refreshes the token by itself. A phone app has to say when it is in front.
    if (Platform.OS !== 'web') void (state === 'active' ? supabase.auth.startAutoRefresh() : supabase.auth.stopAutoRefresh());
    if (state === 'background') away = true;
    if (state !== 'active') return;
    // A permission question or the control centre only makes an iPhone app inactive: nothing was missed then.
    if (away) resumed();
    else void checkConnection();
    away = false;
  });

  client = supabase;
  return client;
}
