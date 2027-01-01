// Phone notifications for "Njoftimet për barnat e ruajtura" (expo-notifications). The web version is alertPush.web.ts.
//
// Two paths reach the phone:
//  - Local: while the app is open, a new in-app notification of kind `stock` is shown as a system notification
//    (`showLocalAlert`). Tapping it opens the medicine (`onAlertOpened`).
//  - Remote: with the app closed, the Edge Function `send-push` sends it through Expo Push to the token registered by
//    `remotePushToken` (docs/BACKEND.md, part 11).
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Linking, Platform } from 'react-native';

import type { PushPlatform } from '@/data/api';

import type { AlertPermissionState, LocalAlert } from './alertPush.types';

export type { AlertPermission, AlertPermissionState, LocalAlert } from './alertPush.types';

/** The Android channel the notifications go to, for every role: the same id as in supabase/functions/send-push. Its name is what the person sees in the settings. */
const CHANNEL_ID = 'stock';

let channel: Promise<string | undefined> | undefined;
let coldStartHandled = false;

/**
 * Shows notifications that arrive while the app is open, and creates the Android channel. Safe to call again. Gives the
 * channel's id, or nothing when there is none: Android then uses its general channel, and notifications still arrive.
 */
function setup() {
  channel ??= prepare().catch(() => {
    // The next call tries again.
    channel = undefined;
    return undefined;
  });
  return channel;
}

async function prepare() {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });
  if (Platform.OS !== 'android') return undefined;
  // The channel has to exist before the permission prompt on Android 13 and later.
  await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
    name: 'Njoftimet',
    description: 'Rezervimet, kërkesat, terminet dhe barnat e mia.',
    importance: AndroidImportance.DEFAULT,
  });
  return CHANNEL_ID;
}

function toState(p: Notifications.NotificationPermissionsStatus): AlertPermissionState {
  return {
    status: p.granted ? 'granted' : p.status === Notifications.PermissionStatus.UNDETERMINED ? 'undetermined' : 'denied',
    canAskAgain: p.canAskAgain,
  };
}

/** Whether the phone lets the app show notifications right now. Does not ask. */
export async function alertPermission(): Promise<AlertPermissionState> {
  try {
    await setup();
    return toState(await Notifications.getPermissionsAsync());
  } catch {
    return { status: 'unsupported', canAskAgain: false };
  }
}

/** Shows the system prompt. Call it only from the switch that explained why. */
export async function askAlertPermission(): Promise<AlertPermissionState> {
  try {
    await setup();
    return toState(await Notifications.requestPermissionsAsync());
  } catch {
    return { status: 'unsupported', canAskAgain: false };
  }
}

/** Puts a notification on the phone now. Does nothing when the permission is missing. */
export async function showLocalAlert(alert: LocalAlert): Promise<void> {
  try {
    const channelId = await setup();
    await Notifications.scheduleNotificationAsync({
      identifier: alert.id,
      content: { title: alert.title, body: alert.body, data: { route: alert.route ?? null } },
      trigger: channelId ? { channelId } : null,
    });
  } catch {
    // A notification that can't be shown is still in the in-app list.
  }
}

const routeOf = (response: Notifications.NotificationResponse | null): string | undefined => {
  const route = response?.notification.request.content.data?.route;
  return typeof route === 'string' && route.startsWith('/') ? route : undefined;
};

/**
 * Calls `handler` with the route when the person taps a notification, including the one that opened the app from
 * closed. Returns the function that stops listening.
 */
export function onAlertOpened(handler: (route: string) => void): () => void {
  // The notification that opened the app from closed counts once, not every time a screen mounts again.
  if (!coldStartHandled) {
    coldStartHandled = true;
    try {
      const first = routeOf(Notifications.getLastNotificationResponse());
      if (first) handler(first);
    } catch {
      // Not available on this platform; taps while the app runs still arrive below.
    }
  }
  const subscription = Notifications.addNotificationResponseReceivedListener((response) => {
    const route = routeOf(response);
    if (route) handler(route);
  });
  return () => subscription.remove();
}

/** Removes what the app has put on the phone, so the next person signed in here doesn't read it. */
export async function clearShownAlerts(): Promise<void> {
  try {
    Notifications.clearLastNotificationResponse();
    await Notifications.dismissAllNotificationsAsync();
  } catch {
    // Nothing to clear, or not supported here.
  }
}

/** The Expo push token of this phone, or nothing (simulator, no EAS project id, no permission, no network). */
export async function remotePushToken(): Promise<{ token: string; platform: PushPlatform } | undefined> {
  try {
    if (!Device.isDevice || (Platform.OS !== 'ios' && Platform.OS !== 'android')) return undefined;
    const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
    if (typeof projectId !== 'string') return undefined;
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    return { token: data, platform: Platform.OS };
  } catch {
    return undefined;
  }
}

/**
 * Makes this phone's push token stop working, without the server: Expo answers DeviceNotRegistered for it from then on.
 * The next `remotePushToken` gets a working one again. On Android it needs a connection.
 */
export async function invalidatePushToken(): Promise<void> {
  // Otherwise expo-notifications would tell Expo about the phone's next token by itself.
  await Notifications.setAutoServerRegistrationEnabledAsync(false);
  await Notifications.unregisterForNotificationsAsync();
}

/** The app's page in the phone's Settings, for a permission the person turned down. */
export function openAlertSettings() {
  void Linking.openSettings();
}
