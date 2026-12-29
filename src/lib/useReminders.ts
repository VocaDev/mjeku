// The reminders of the signed-in patient for the screens, and keeping the phone's notifications in step with them.
import { useContext, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { AccountContext } from '@/auth/account';
import { usePatient } from '@/auth/AuthContext';
import { syncReminderAlerts } from '@/lib/reminderPush';
import { createReminders, planAlerts } from '@/lib/reminders';

export const reminders = createReminders(() => (typeof localStorage === 'undefined' ? undefined : localStorage));

export function useReminders() {
  const patientId = usePatient()?.id;
  const list = () => reminders.list(patientId);
  return useSyncExternalStore(reminders.subscribe, list, list);
}

/**
 * Mounted once in the patient area; it draws nothing. After a sign-out the phone stops reminding (the next person must not
 * read them) and starts again when that account signs in. A guest on a fresh start changes nothing: the session may only
 * be waiting for a connection, and a reminder must not be lost for that.
 */
export function ReminderBridge() {
  const patientId = usePatient()?.id;
  const left = useContext(AccountContext);
  const list = useReminders();
  useEffect(() => {
    const update = () => {
      if (patientId) void syncReminderAlerts(planAlerts(patientId, list));
      else if (left) void syncReminderAlerts([]);
    };
    update();
    // Back from the phone's Settings, where notifications may have been allowed.
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    return () => front.remove();
  }, [patientId, left, list]);
  return null;
}
