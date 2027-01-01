// What was typed on the sign-in and registration screens. Kept in memory only, so leaving a screen (to read the terms,
// to sign in instead, to reset a password) never loses it. Cleared once someone is signed in or out.
import type { PickedLicense } from './license';

export type RegisterKind = 'patient' | 'pharmacy' | 'doctor';

export const EMPTY_REGISTRATION = {
  name: '', email: '', password: '', place: '', address: '', phone: '', specialty: '', price: '',
  latitude: '', longitude: '', licenseNumber: '',
};

export type RegistrationDraft = {
  kind: RegisterKind;
  step: number;
  values: typeof EMPTY_REGISTRATION;
  license?: PickedLicense;
};

let registration: RegistrationDraft | undefined;
let email = '';

export function registrationDraft() {
  return registration;
}

export function keepRegistration(draft: RegistrationDraft) {
  registration = draft;
}

export function rememberedEmail() {
  return email;
}

export function rememberEmail(value: string) {
  email = value;
}

export function clearDrafts() {
  registration = undefined;
  email = '';
}
