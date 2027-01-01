// Puts the reminders (reminders.ts) on the phone as local notifications: they come with the app closed and without a
// connection. The browser version is reminderPush.web.ts.
import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';

import { alertPermission } from '@/lib/alertPush';
import { createReminderSync } from '@/lib/reminderSync';

export const REMINDERS_WORK = true;

/** A channel of its own on Android, so a person can silence the news about stock and still hear these. */
const CHANNEL_ID = 'reminders';
const { DAILY, WEEKLY } = Notifications.SchedulableTriggerInputTypes;

export const reminderSync = createReminderSync({
  waiting: async () => (await Notifications.getAllScheduledNotificationsAsync()).map((request) => request.identifier),
  cancel: (id) => Notifications.cancelScheduledNotificationAsync(id),
  allowed: async () => (await alertPermission()).status === 'granted',
  channel: async () => {
    if (Platform.OS !== 'android') return undefined;
    await Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Kujtesat e barnave',
      description: 'Kujtesat që i vendos vetë te “Të miat”.',
      importance: AndroidImportance.HIGH,
    });
    return CHANNEL_ID;
  },
  schedule: async ({ id, title, body, hour, minute, weekday }, channelId) => Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, sound: 'default', data: { route: '/patient/mine' } },
    trigger: weekday ? { type: WEEKLY, weekday, hour, minute, channelId } : { type: DAILY, hour, minute, channelId },
  }),
});
