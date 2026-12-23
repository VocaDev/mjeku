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
  subscribe(): SupabaseChannelLike;
}

export interface SupabaseClientLike {
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<Response<unknown>>;
  auth: {
    signInWithPassword(credentials: { email: string; password: string }): Promise<Response<{ session: SupabaseSessionLike | null }>>;
    signUp(credentials: {
      email: string;
      password: string;
      options: { data: Record<string, unknown> };
    }): Promise<Response<{ user: AuthUser | null; session: SupabaseSessionLike | null }>>;
    signOut(options?: { scope: 'local' }): Promise<{ error: SupabaseErrorLike | null }>;
    getSession(): Promise<Response<{ session: SupabaseSessionLike | null }>>;
    onAuthStateChange(callback: (event: string, session: SupabaseSessionLike | null) => void): {
      data: { subscription: { unsubscribe(): void } };
    };
    resetPasswordForEmail(email: string, options?: { redirectTo: string }): Promise<Response<unknown>>;
    updateUser(attributes: { password: string }): Promise<Response<{ user: AuthUser | null }>>;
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
    };
  };
}

export function getSupabaseClient(): SupabaseClientLike {
  throw new DataError('unknown',
    'Për Supabase, instalo @supabase/supabase-js dhe expo-sqlite. Skedari zëvendësues përshkruhet te docs/BACKEND.md.');
}

/*
Complete replacement after installing @supabase/supabase-js and expo-sqlite.

import 'expo-sqlite/localStorage/install';
import { createClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';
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
  subscribe(): SupabaseChannelLike;
}

export interface SupabaseClientLike {
  rpc(name: string, args?: Record<string, unknown>): PromiseLike<Response<unknown>>;
  auth: {
    signInWithPassword(credentials: { email: string; password: string }): Promise<Response<{ session: SupabaseSessionLike | null }>>;
    signUp(credentials: {
      email: string;
      password: string;
      options: { data: Record<string, unknown> };
    }): Promise<Response<{ user: AuthUser | null; session: SupabaseSessionLike | null }>>;
    signOut(options?: { scope: 'local' }): Promise<{ error: SupabaseErrorLike | null }>;
    getSession(): Promise<Response<{ session: SupabaseSessionLike | null }>>;
    onAuthStateChange(callback: (event: string, session: SupabaseSessionLike | null) => void): {
      data: { subscription: { unsubscribe(): void } };
    };
    resetPasswordForEmail(email: string, options?: { redirectTo: string }): Promise<Response<unknown>>;
    updateUser(attributes: { password: string }): Promise<Response<{ user: AuthUser | null }>>;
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
    };
  };
}

let client: SupabaseClientLike | undefined;

export function getSupabaseClient(): SupabaseClientLike {
  if (client) return client;

  const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) {
    throw new DataError('unknown', 'Vendos URL-në dhe çelësin publik të Supabase.');
  }

  const supabase = createClient(url, publishableKey, {
    auth: {
      storage: localStorage,
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });

  if (Platform.OS !== 'web') {
    AppState.addEventListener('change', (state) => {
      if (state === 'active') void supabase.auth.startAutoRefresh();
      else void supabase.auth.stopAutoRefresh();
    });
  }

  client = supabase;
  return client;
}
*/
