// A browser can't show a notification at a time of day once the page is closed, so on the web reminders are only kept, and
// the screens say so (`REMINDERS_WORK`).
import type { PlannedAlert } from '@/lib/reminders';

export const REMINDERS_WORK = false;

export async function syncReminderAlerts(_planned: PlannedAlert[]): Promise<void> {}
