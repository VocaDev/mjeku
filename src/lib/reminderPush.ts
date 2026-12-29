// Puts the reminders (reminders.ts) on the phone as local notifications: they come with the app closed and without a
// connection. The browser version is reminderPush.web.ts.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { alertPermission } from '@/lib/alertPush';
import { ALERT_PREFIX, type PlannedAlert } from '@/lib/reminders';

export const REMINDERS_WORK = true;

/** A channel of its own on Android, so a person can silence the news about stock and still hear these. */
const CHANNEL_ID = 'reminders';
const { DAILY, WEEKLY } = Notifications.SchedulableTriggerInputTypes;

let queue: Promise<void> = Promise.resolve();

/**
 * Makes the phone's waiting reminders exactly these. Safe to call again and again: what is already there stays. Calls run
 * one after the other. It never asks for the permission and never throws; the next opening of the app tries again.
 */
export function syncReminderAlerts(planned: PlannedAlert[]): Promise<void> {
  queue = queue.then(() => apply(planned)).catch(() => undefined);
  return queue;
}

async function apply(planned: PlannedAlert[]) {
  const wanted = new Set(planned.map((alert) => alert.id));
  const waiting = (await Notifications.getAllScheduledNotificationsAsync())
    .map((request) => request.identifier)
    .filter((id) => id.startsWith(ALERT_PREFIX));
  for (const id of waiting) if (!wanted.has(id)) await Notifications.cancelScheduledNotificationAsync(id);
  const missing = planned.filter((alert) => !waiting.includes(alert.id));
  if (!missing.length || (await alertPermission()).status !== 'granted') return;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Kujtesat e barnave',
      description: 'Kujtesat që i vendos vetë te “Të miat”.',
      importance: AndroidImportance.HIGH,
    });
  }
  for (const { id, title, body, hour, minute, weekday } of missing) {
    await Notifications.scheduleNotificationAsync({
      identifier: id,
      content: { title, body, sound: 'default', data: { route: '/patient/mine' } },
      trigger: weekday
        ? { type: WEEKLY, weekday, hour, minute, channelId: CHANNEL_ID }
        : { type: DAILY, hour, minute, channelId: CHANNEL_ID },
    });
  }
}
