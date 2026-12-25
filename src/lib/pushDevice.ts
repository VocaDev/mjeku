// This phone's place in push notifications, all in one file: registering it for the signed-in account, letting go of it
// at sign-out, and opening the right screen when a notification is tapped. It never asks for the permission: only the
// switch that explains why does that (medicineAlerts.ts).
//
// A remote push opens a screen through `data.route`, a path inside the app such as "/pharmacy/reservations".
import { router, usePathname, useRootNavigationState, type Href } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { registerPushToken, unregisterPushToken, type User } from '@/data/api';
import { alertPermission, clearShownAlerts, onAlertOpened, remotePushToken } from '@/lib/alertPush';
import { onReconnect } from '@/lib/online';

/** The sign-out never waits longer than this for the server. */
const LIMIT_MS = 1500;
/** A tapped notification whose screen can't be opened yet (the session is still coming back) is dropped after this. */
const TAP_WAITS_MS = 20_000;

let accountId: string | undefined;
/** The token sent to the server in this run, so sign-out doesn't have to ask the phone for it again. */
let knownToken: string | undefined;
let registered: string | undefined;
/** True while sign-out removes the token, so nothing registers it again in between. */
let releasing = false;
let queue: Promise<void> = Promise.resolve();

/**
 * Registers this phone for the signed-in account, only when notifications are already allowed. Never throws: without a
 * permission, a token or a connection nothing happens, and it is tried again when the app comes to the front or the
 * connection returns.
 */
export function registerPushDevice(userId?: string): Promise<void> {
  if (releasing) return queue;
  if (userId) accountId = userId;
  queue = queue.then(async () => {
    const account = accountId;
    if (!account || (await alertPermission()).status !== 'granted') return;
    const device = await remotePushToken();
    // Signed out while the phone was answering.
    if (!device || accountId !== account) return;
    knownToken = device.token;
    const key = `${account} ${device.token}`;
    if (registered === key) return;
    if (await registerPushToken(device.token, device.platform) === 'ok') registered = key;
  }).catch(() => {});
  return queue;
}

/**
 * Removes this phone's token from the signed-in account and clears its notifications from the phone. It has to run
 * while the session is still valid, so call it before the sign-out. It never throws and never holds the sign-out back:
 * no network or a slow server just means the token stays with the old account until another account registers this
 * phone (the server then moves it).
 */
export async function releasePushDevice(): Promise<void> {
  releasing = true;
  accountId = undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  try {
    await Promise.race([
      (async () => {
        // A registration already on its way finishes first, so it is removed too.
        await queue;
        let token = knownToken;
        // Without the permission there was never a token to register, so don't ask the phone for one.
        if (!token && (await alertPermission()).status === 'granted') token = (await remotePushToken())?.token;
        if (token) await unregisterPushToken(token);
      })(),
      new Promise<void>((resolve) => {
        timer = setTimeout(resolve, LIMIT_MS);
      }),
    ]);
  } catch {
    // Signing out matters more than tidying the token.
  } finally {
    clearTimeout(timer);
    knownToken = undefined;
    registered = undefined;
    releasing = false;
    void clearShownAlerts();
  }
}

/** Whether the area a route belongs to is open to this account. The patient area is also open to guests. */
function canOpen(route: string, role: User['role'] | undefined) {
  const area = route.split(/[/?#]/)[1];
  if (area === 'patient') return !role || role === 'patient';
  return (area === 'pharmacy' || area === 'doctor' || area === 'admin') && role === area;
}

/** Keeps the signed-in account's phone registered. Mounted once, in the root layout. */
function useRegisteredDevice(userId: string | undefined) {
  useEffect(() => {
    if (!userId) return;
    void registerPushDevice(userId);
    // The person may have just allowed notifications in Settings, or the first try was offline.
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') void registerPushDevice(userId);
    });
    const stopReconnect = onReconnect(() => void registerPushDevice(userId));
    return () => {
      front.remove();
      stopReconnect();
      accountId = undefined;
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
