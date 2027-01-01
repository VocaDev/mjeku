// A browser can't show a notification at a time of day once the page is closed, so on the web reminders are only kept, and
// the screens say so (`REMINDERS_WORK`).
import { ALL_RING, type createReminderSync } from '@/lib/reminderSync';

export const REMINDERS_WORK = false;

export const reminderSync: ReturnType<typeof createReminderSync> = {
  sync: async () => {},
  silent: () => ALL_RING,
  subscribe: () => () => {},
};
