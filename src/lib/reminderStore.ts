// The one list of reminders on this phone. Apart from useReminders.ts so that AuthContext can use it too.
import { createReminders } from '@/lib/reminders';

export const reminders = createReminders(() => (typeof localStorage === 'undefined' ? undefined : localStorage));
