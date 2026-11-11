import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import type { TestUser } from '@/config/test-users';

type AuthState = {
  user: TestUser | null;
  /** Last signed-in user, kept for one render after sign-out so guarded screens can unmount cleanly. */
  lastUser: TestUser | null;
  signIn: (user: TestUser) => void;
  signOut: () => void;
};

const AuthContext = createContext<AuthState | null>(null);

// Session lives in memory for now: a reload logs you out. Persist it once real auth lands.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<TestUser | null>(null);
  const [lastUser, setLastUser] = useState<TestUser | null>(null);

  const value = useMemo<AuthState>(
    () => ({
      user,
      lastUser,
      signIn: (next) => {
        setUser(next);
        setLastUser(next);
      },
      signOut: () => setUser(null),
    }),
    [user, lastUser],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/** For screens that only render when signed in (guarded routes). */
export function useUser(): TestUser {
  const { lastUser } = useAuth();
  if (!lastUser) throw new Error('No signed-in user');
  return lastUser;
}
