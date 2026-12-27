import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import {
  DATA_SOURCE,
  deleteAccount as apiDeleteAccount,
  onSessionChange,
  register as apiRegister,
  registerDoctor as apiRegisterDoctor,
  registerPharmacy as apiRegisterPharmacy,
  restoreSession,
  signIn as apiSignIn,
  signOut as apiSignOut,
  type ActionResult,
  type Credentials,
  type RegisterDoctorInput,
  type RegisterInput,
  type RegisterPharmacyInput,
  type RegisterProviderResult,
  type RegisterResult,
  type SignInResult,
  type User,
} from '@/data/api';
import { releasePushDevice } from '@/lib/pushDevice';

type AuthState = {
  user: User | null;
  /** Last signed-in user, kept for one render after sign-out so guarded screens can unmount cleanly. */
  lastUser: User | null;
  /** Checks the email and password, and on success signs the person in. */
  signIn: (credentials: Credentials) => Promise<SignInResult>;
  /** Creates a patient account and signs it in. */
  register: (input: RegisterInput) => Promise<RegisterResult>;
  /** Registers a pharmacy with its licence and signs the pharmacist in; the profile stays "Në verifikim" until an admin approves it. */
  registerPharmacy: (input: RegisterPharmacyInput) => Promise<RegisterProviderResult>;
  /** Registers a doctor with the licence and signs them in; the profile stays "Në verifikim" until an admin approves it. */
  registerDoctor: (input: RegisterDoctorInput) => Promise<RegisterProviderResult>;
  signOut: () => Promise<void>;
  /** Deletes the signed-in account for good. On 'ok' the session is over. */
  deleteAccount: () => Promise<ActionResult>;
};

const AuthContext = createContext<AuthState | null>(null);
const usesSupabase = DATA_SOURCE === 'supabase';

export function AuthProvider({ children }: { children: ReactNode }) {
  const [{ user, lastUser }, setSession] = useState<{
    user: User | null;
    lastUser: User | null;
  }>({ user: null, lastUser: null });
  const [restoring, setRestoring] = useState(usesSupabase);
  const authIntent = useRef(0);

  const applySession = useCallback((next: User | null) => {
    setSession((previous) => {
      if (previous.user === next) return previous;
      return {
        user: next,
        lastUser: next ?? previous.lastUser,
      };
    });
  }, []);

  useEffect(() => {
    if (!usesSupabase) return;
    let mounted = true;
    const initialIntent = authIntent.current;
    // Open the app as a guest if restore is slow, while keeping the restore pending.
    const restoreTimer = setTimeout(() => setRestoring(false), 4_000);
    const unsubscribe = onSessionChange((next) => {
      clearTimeout(restoreTimer);
      authIntent.current++;
      applySession(next);
      setRestoring(false);
    });
    void restoreSession().then(
      (next) => {
        if (mounted && initialIntent === authIntent.current) applySession(next);
      },
      () => {},
    ).finally(() => {
      clearTimeout(restoreTimer);
      if (mounted) setRestoring(false);
    });
    return () => {
      mounted = false;
      clearTimeout(restoreTimer);
      unsubscribe();
    };
  }, [applySession]);

  const runSignIn = useCallback(async <T extends SignInResult | RegisterResult | RegisterProviderResult>(
    action: () => Promise<T>,
  ): Promise<T> => {
    if (usesSupabase) authIntent.current++;
    const result = await action();
    if (!usesSupabase && result.ok) applySession(result.user);
    return result;
  }, [applySession]);

  const value = useMemo<AuthState>(
    () => ({
      user,
      lastUser,
      signIn: (credentials) => runSignIn(() => apiSignIn(credentials)),
      register: (input) => runSignIn(() => apiRegister(input)),
      registerPharmacy: (input) => runSignIn(() => apiRegisterPharmacy(input)),
      registerDoctor: (input) => runSignIn(() => apiRegisterDoctor(input)),
      signOut: async () => {
        // While the session is still valid, and never a reason to stay signed in.
        if (user) await releasePushDevice();
        if (usesSupabase) authIntent.current++;
        await apiSignOut();
        if (!usesSupabase) applySession(null);
      },
      deleteAccount: async () => {
        if (usesSupabase) authIntent.current++;
        const outcome = await apiDeleteAccount();
        if (!usesSupabase && outcome === 'ok') applySession(null);
        return outcome;
      },
    }),
    [user, lastUser, applySession, runSignIn],
  );
  return (
    <AuthContext.Provider value={value}>
      {restoring ? null : children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside <AuthProvider>');
  return ctx;
}

/**
 * The signed-in patient, or null for a guest. The patient area is open to guests, so its screens use this and never
 * `useUser()`, which keeps returning the last person after sign-out.
 */
export function usePatient(): User | null {
  const { user } = useAuth();
  return user?.role === 'patient' ? user : null;
}

/** For the pharmacy, doctor and admin screens, and parts of the patient area that only render when signed in. */
export function useUser(): User {
  const { lastUser } = useAuth();
  if (!lastUser) throw new Error('No signed-in user');
  return lastUser;
}
