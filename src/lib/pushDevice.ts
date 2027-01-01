// This phone's place in push notifications: registering it for the signed-in account, letting go of it at sign-out (the
// rules are in pushToken.ts), and opening the right screen when a notification is tapped. It never asks for the
// permission: only the switch that explains why does that (medicineAlerts.ts).
//
// A remote push opens a screen through `data.route`, a path inside the app such as "/pharmacy/reservations".
import { router, usePathname, useRootNavigationState, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { registerPushToken, unregisterPushToken, type User } from '@/data/api';
import { alertPermission, clearShownAlerts, invalidatePushToken, onAlertOpened, remotePushToken } from '@/lib/alertPush';
import { onReconnect } from '@/lib/online';
import { createPushToken } from '@/lib/pushToken';

/** The sign-out never waits longer than this for the server. */
const LIMIT_MS = 1500;
/** A tapped notification whose screen can't be opened yet (the session is still coming back) is dropped after this. */
const TAP_WAITS_MS = 20_000;

const device = createPushToken(
  {
    allowed: async () => (await alertPermission()).status === 'granted',
    token: remotePushToken,
    invalidate: invalidatePushToken,
    clearShown: clearShownAlerts,
  },
  { register: registerPushToken, unregister: unregisterPushToken },
  () => (typeof localStorage === 'undefined' ? undefined : localStorage),
  LIMIT_MS,
);

export const registerPushDevice = device.register;
export const releasePushDevice = device.release;
export const isPushDevice = device.isRegistered;

/** Whether the area a route belongs to is open to this account. The patient area is also open to guests. */
function canOpen(route: string, role: User['role'] | undefined) {
  const area = route.split(/[/?#]/)[1];
  if (area === 'patient') return !role || role === 'patient';
  return (area === 'pharmacy' || area === 'doctor' || area === 'admin') && role === area;
}

/** Keeps the phone registered to the signed-in account, or to nobody for a guest. Mounted once, in the root layout. */
function useRegisteredDevice(userId: string | undefined) {
  useEffect(() => {
    const update = () => void (userId ? device.register(userId) : device.finishRelease());
    update();
    // The person may have just allowed notifications in Settings, or the first try was offline.
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    const stopReconnect = onReconnect(update);
    return () => {
      front.remove();
      stopReconnect();
      device.leave();
    };
  }, [userId]);
}

/** Opens the screen of a tapped notification, also the one that started the app. */
function useNotificationTaps(role: User['role'] | undefined) {
  const tapped = useRef<{ route: string; at: number } | null>(null);
  const [taps, setTaps] = useState(0);
  const pathname = usePathname();
  const ready = !!useRootNavigationState()?.key;

  useEffect(() => onAlertOpened((route) => {
    tapped.current = { route, at: Date.now() };
    setTaps((n) => n + 1);
  }), []);

  useEffect(() => {
    const next = tapped.current;
    // "/" only redirects to the person's own area; opening before that would be undone by the redirect.
    if (!next || !ready || pathname === '/') return;
    if (Date.now() - next.at > TAP_WAITS_MS) tapped.current = null;
    else if (canOpen(next.route, role)) {
      tapped.current = null;
      router.push(next.route as Href);
    }
  }, [taps, ready, pathname, role]);
}

/**
 * Everything the app does about push notifications while it is open, for every role. It draws nothing; as a component of
 * its own, following the current path doesn't redraw the navigator.
 */
export function PushNotifications({ user }: { user: User | null }) {
  useRegisteredDevice(user?.id);
  useNotificationTaps(user?.role);
  return null;
}
