// The browser version of alertPush.ts: the Notification API. No remote push (that needs a service worker and a server).
import type { PushPlatform } from '@/data/api';

import type { AlertPermissionState, LocalAlert } from './alertPush.types';

export type { AlertPermission, AlertPermissionState, LocalAlert } from './alertPush.types';

const supported = () => typeof Notification !== 'undefined';

function state(): AlertPermissionState {
  if (!supported()) return { status: 'unsupported', canAskAgain: false };
  const permission = Notification.permission;
  return {
    status: permission === 'granted' ? 'granted' : permission === 'denied' ? 'denied' : 'undetermined',
    // A browser never asks again after "Block": the person changes it in the address bar.
    canAskAgain: permission === 'default',
  };
}

export async function alertPermission(): Promise<AlertPermissionState> {
  return state();
}

export async function askAlertPermission(): Promise<AlertPermissionState> {
  if (supported() && Notification.permission === 'default') {
    try {
      await Notification.requestPermission();
    } catch {
      // Some browsers refuse outside a tap; the state below says what happened.
    }
  }
  return state();
}

const handlers = new Set<(route: string) => void>();
const open = new Set<Notification>();

export async function showLocalAlert(alert: LocalAlert): Promise<void> {
  if (!supported() || Notification.permission !== 'granted') return;
  try {
    const shown = new Notification(alert.title, { body: alert.body, tag: alert.id });
    open.add(shown);
    shown.onclick = () => {
      window.focus();
      if (alert.route) handlers.forEach((handler) => handler(alert.route!));
      shown.close();
    };
  } catch {
    // A notification that can't be shown is still in the in-app list.
  }
}

export function onAlertOpened(handler: (route: string) => void): () => void {
  handlers.add(handler);
  return () => {
    handlers.delete(handler);
  };
}

export async function clearShownAlerts(): Promise<void> {
  open.forEach((shown) => shown.close());
  open.clear();
}

export async function remotePushToken(): Promise<{ token: string; platform: PushPlatform } | undefined> {
  return undefined;
}

export async function invalidatePushToken(): Promise<void> {}

export function openAlertSettings() {
  // The browser has no link to its site settings; the note in the app says where to find them.
}
