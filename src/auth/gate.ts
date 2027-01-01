// Guests browse the patient area freely. An action that needs an account opens the login screen with a short reason,
// and after sign-in the patient lands back on what they started.
import { router, useNavigation, type Href } from 'expo-router';

import { usePatient } from '@/auth/AuthContext';
import type { User } from '@/data/api';

export const GATE_REASONS = {
  reserve: 'Hyr për të rezervuar',
  request: 'Hyr për të dërguar kërkesën',
  book: 'Hyr për të caktuar terminin',
  waitlist: 'Hyr që të të njoftojmë',
  mine: 'Hyr për të parë rezervimet dhe terminet',
  notifications: 'Hyr për të parë njoftimet',
  reservation: 'Hyr për të parë rezervimin',
  save: 'Hyr për të ruajtur barnat',
  favorite: 'Hyr për të ruajtur barnatoren',
};

export type GateReason = keyof typeof GATE_REASONS;

/** The screens a guest goes through to get an account. `_layout.tsx` keeps them next to the patient area. */
const AUTH_SCREENS = ['login', 'register', 'forgot', 'staff'];

// The screen to open after sign-in. In memory only, like the session. Every way into the auth screens goes through
// the functions below, so an action the guest gave up on is never resumed by a later sign-in.
let pending: Href | null = null;

// A plain function on purpose, not inside a hook: React Compiler treats a module variable read in a component or hook as
// constant, so there it re-reads `pending` after the reset and the action is lost.
function takePending(): Href | null {
  const next = pending;
  pending = null;
  return next;
}

/** Opens the login screen. `next` is the screen to open once a patient has signed in or registered. */
export function openLogin(reason?: GateReason, next?: Href) {
  pending = next ?? null;
  router.push({ pathname: '/login', params: reason ? { reason } : {} });
}

/** "Hyr me email" on a card that has already said why (`GateCard`): straight to the form, not to the same card again. */
export function openLoginForm(reason: GateReason) {
  pending = null;
  router.push({ pathname: '/login', params: { reason, form: '1' } });
}

export function openRegister() {
  pending = null;
  router.push('/register');
}

/** The role picker, where pharmacy, doctor and admin accounts sign in. */
export function openStaffEntry() {
  pending = null;
  router.push('/staff');
}

/** Opens a screen that needs an account. A guest signs in first and then gets the same screen. */
export function useAccountScreen() {
  const patient = usePatient();
  return (reason: GateReason, href: Href) => {
    if (patient) router.push(href);
    else openLogin(reason, href);
  };
}

/**
 * Call on an auth screen after a successful sign-in or registration. For a patient it closes the auth screens, which
 * shows the screen they came from, then opens what they asked for. Staff need nothing here: the route guards in
 * `_layout.tsx` move them to their own area.
 */
export function useFinishSignIn() {
  const navigation = useNavigation();
  return (user: User) => {
    const next = takePending();
    if (user.role !== 'patient') return;

    const routes = navigation.getState()?.routes ?? [];
    let open = 0;
    while (open < routes.length && AUTH_SCREENS.includes(routes[routes.length - 1 - open].name)) open++;
    // Nothing underneath when the auth screen was opened directly by its address.
    if (open > 0 && open < routes.length) router.dismiss(open);
    else router.replace('/patient');
    if (next) router.push(next);
  };
}
