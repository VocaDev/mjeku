// Test accounts for the demo, one per role. Real auth (Supabase) replaces this later:
// patients sign in with email + a 6-digit code, pharmacies and doctors with email + password.
// Values come from .env.local (EXPO_PUBLIC_*). The defaults below are used when a variable is missing.
// EXPO_PUBLIC_* values are bundled into the app, so never put real secrets here.

export type Role = 'patient' | 'pharmacy' | 'doctor';

export type TestUser = {
  id: string;
  role: Role;
  name: string;
  email: string;
  /** Pharmacy or doctor record this account manages in the demo data. */
  linkedId?: string;
};

const env = (value: string | undefined, fallback: string) => (value && value.trim()) || fallback;

export const TEST_OTP = env(process.env.EXPO_PUBLIC_TEST_OTP, '123456');
export const TEST_PASSWORD = env(process.env.EXPO_PUBLIC_TEST_PASSWORD, 'mjeku2026');

export const TEST_USERS: Record<Role, TestUser> = {
  patient: {
    id: 'u-patient',
    role: 'patient',
    name: env(process.env.EXPO_PUBLIC_TEST_PATIENT_NAME, 'Arbër Demo'),
    email: env(process.env.EXPO_PUBLIC_TEST_PATIENT_EMAIL, 'pacienti@mjeku.test'),
  },
  pharmacy: {
    id: 'u-pharmacy',
    role: 'pharmacy',
    name: env(process.env.EXPO_PUBLIC_TEST_PHARMACY_NAME, 'Farm. Drita Morina'),
    email: env(process.env.EXPO_PUBLIC_TEST_PHARMACY_EMAIL, 'barnatorja@mjeku.test'),
    linkedId: 'ph1',
  },
  doctor: {
    id: 'u-doctor',
    role: 'doctor',
    name: env(process.env.EXPO_PUBLIC_TEST_DOCTOR_NAME, 'Dr. Arta Krasniqi'),
    email: env(process.env.EXPO_PUBLIC_TEST_DOCTOR_EMAIL, 'mjeku@mjeku.test'),
    linkedId: 'd1',
  },
};

/** Patients get a code by email; pharmacies and doctors use a password. */
export const usesPassword = (role: Role) => role !== 'patient';

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

export const looksLikeEmail = (email: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());

export function findTestUser(role: Role, email: string): TestUser | null {
  const user = TEST_USERS[role];
  return normalizeEmail(email) === normalizeEmail(user.email) ? user : null;
}

export const ROLE_LABEL: Record<Role, string> = {
  patient: 'Pacient',
  pharmacy: 'Barnatore',
  doctor: 'Mjek',
};
