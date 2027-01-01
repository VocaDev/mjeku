import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';

import {
  DATA_SOURCE,
  deleteAccount as apiDeleteAccount,
  onSessionChange,
  openRecoveryLink as apiOpenRecoveryLink,
  register as apiRegister,
  registerDoctor as apiRegisterDoctor,
  registerPharmacy as apiRegisterPharmacy,
  restoreSession,
  signIn as apiSignIn,
  signOut as apiSignOut,
  updateMyProfile as apiUpdateMyProfile,
  type ActionResult,
  type Credentials,
  type ProfileInput,
  type RecoveryResult,
  type UpdateProfileResult,
  type RegisterDoctorInput,
  type RegisterInput,
  type RegisterPharmacyInput,
  type RegisterProviderResult,
  type RegisterResult,
  type SignInResult,
  type User,
} from '@/data/api';
import { onReconnect } from '@/lib/online';
import { releasePushDevice } from '@/lib/pushDevice';
import { reminders } from '@/lib/reminderStore';

import { AccountContext } from './account';
import { clearDrafts } from './drafts';

type AuthState = {
  user: User | null;
  /** Last signed-in user, kept for a moment after sign-out so guarded screens can unmount cleanly. */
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
  /** Signs in with the link from the reset email, so the new password can be set. */
  openRecoveryLink: (url: string) => Promise<RecoveryResult>;
  /** Saves the person's name and phone, and shows them at once. */
  updateProfile: (input: ProfileInput) => Promise<UpdateProfileResult>;
  /** Deletes the signed-in account for good. On 'ok' the session is over. */
  deleteAccount: () => Promise<ActionResult>;
};

const AuthContext = createContext<AuthState | null>(null);
const usesSupabase = DATA_SOURCE === 'supabase';

/** How long after sign-out the old user is forgotten: by then the guarded screens are gone. */
const FORGET_MS = 1000;
/** What `useUser()` answers to a screen that is still drawn after that. */
const NOBODY: User = { id: '', role: 'patient', name: '', email: '' };

export function AuthProvider({ children }: { children: ReactNode }) {
  const [{ user, lastUser, left }, setSession] = useState<{
    user: User | null;
    lastUser: User | null;
    /** How many accounts have been left, see `AccountContext`. */
    left: number;
  }>({ user: null, lastUser: null, left: 0 });
  const [restoring, setRestoring] = useState(usesSupabase);
  const authIntent = useRef(0);

  const applySession = useCallback((next: User | null) => {
    setSession((previous) => {
      if (previous.user === next) return previous;
      // Changed in the same update as the user, so no screen ever draws the old data for the new account.
      const leaving = previous.user !== null && previous.user.id !== next?.id;
      return {
        user: next,
        lastUser: next ?? previous.lastUser,
        left: previous.left + (leaving ? 1 : 0),
      };
    });
  }, []);

  useEffect(() => {
    if (user || !lastUser) return;
    const timer = setTimeout(() => setSession((s) => (s.user ? s : { ...s, lastUser: null })), FORGET_MS);
    return () => clearTimeout(timer);
  }, [user, lastUser]);

  useEffect(() => {
    if (!usesSupabase) return;
    let mounted = true;
    let failed = false;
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
      () => {
        failed = true;
      },
    ).finally(() => {
      clearTimeout(restoreTimer);
      if (mounted) setRestoring(false);
    });
    // Opened without a connection: the saved session is read again once the server answers.
    const stopReconnect = onReconnect(() => {
      if (!failed) return;
      failed = false;
      void restoreSession().catch(() => {
        failed = true;
      });
    });
    return () => {
      mounted = false;
      clearTimeout(restoreTimer);
      unsubscribe();
      stopReconnect();
    };
  }, [applySession]);

  const runSignIn = useCallback(async <T extends SignInResult | RegisterResult | RegisterProviderResult | RecoveryResult>(
    action: () => Promise<T>,
  ): Promise<T> => {
    if (usesSupabase) authIntent.current++;
    const result = await action();
    if (result.ok) clearDrafts();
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
      openRecoveryLink: (url) => runSignIn(() => apiOpenRecoveryLink(url)),
      updateProfile: async (input) => {
        const result = await apiUpdateMyProfile(input);
        if (result.ok) applySession(result.user);
        return result;
      },
      signOut: async () => {
        // While the session is still valid, and never a reason to stay signed in.
        if (user) await releasePushDevice();
        if (usesSupabase) authIntent.current++;
        await apiSignOut();
        clearDrafts();
        if (!usesSupabase) applySession(null);
      },
      deleteAccount: async () => {
        if (usesSupabase) authIntent.current++;
        const outcome = await apiDeleteAccount();
        if (outcome === 'ok') {
          // The server has already dropped this phone's token; this forgets it here and clears the shown notifications.
          void releasePushDevice();
          // The medicine reminders live only on this phone. ReminderBridge takes the waiting ones off it.
          if (user) reminders.forget(user.id);
          if (!usesSupabase) applySession(null);
        }
        return outcome;
      },
    }),
    [user, lastUser, applySession, runSignIn],
  );
  return (
    <AuthContext.Provider value={value}>
      <AccountContext.Provider value={left}>
        {restoring ? null : children}
      </AccountContext.Provider>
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
  const left = useContext(AccountContext);
  if (lastUser) return lastUser;
  if (left) return NOBODY;
  throw new Error('No signed-in user');
}
