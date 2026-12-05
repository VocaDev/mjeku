import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';

import {
  register as apiRegister,
  registerDoctor as apiRegisterDoctor,
  registerPharmacy as apiRegisterPharmacy,
  signIn as apiSignIn,
  signOut as apiSignOut,
  type Credentials,
  type RegisterDoctorInput,
  type RegisterInput,
  type RegisterPharmacyInput,
  type RegisterProviderResult,
  type RegisterResult,
  type SignInResult,
  type User,
} from '@/data/api';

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
};

const AuthContext = createContext<AuthState | null>(null);

// Session lives in memory for now: a reload logs you out. Persist it once real auth lands.
export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [lastUser, setLastUser] = useState<User | null>(null);

  const start = useCallback((next: User) => {
    setUser(next);
    setLastUser(next);
  }, []);

  const value = useMemo<AuthState>(
    () => ({
      user,
      lastUser,
      signIn: async (credentials) => {
        const res = await apiSignIn(credentials);
        if (res.ok) start(res.user);
        return res;
      },
      register: async (input) => {
        const res = await apiRegister(input);
        if (res.ok) start(res.user);
        return res;
      },
      registerPharmacy: async (input) => {
        const res = await apiRegisterPharmacy(input);
        if (res.ok) start(res.user);
        return res;
      },
      registerDoctor: async (input) => {
        const res = await apiRegisterDoctor(input);
        if (res.ok) start(res.user);
        return res;
      },
      signOut: async () => {
        await apiSignOut();
        setUser(null);
      },
    }),
    [user, lastUser, start],
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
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
