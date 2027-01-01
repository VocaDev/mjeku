// The reminders of the signed-in patient for the screens, and keeping the phone's notifications in step with them.
import { useContext, useEffect, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { AccountContext } from '@/auth/account';
import { useAuth, usePatient } from '@/auth/AuthContext';
import { reminderSync } from '@/lib/reminderPush';
import { planAlerts, type Reminder } from '@/lib/reminders';
import { reminders } from '@/lib/reminderStore';
import { silentReason } from '@/lib/reminderSync';

export function useReminders() {
  const patientId = usePatient()?.id;
  const list = () => reminders.list(patientId);
  return useSyncExternalStore(reminders.subscribe, list, list);
}

/** Why a reminder will not ring on this phone; undefined when it will, or while nobody knows yet. */
export function useSilentReason() {
  const patientId = usePatient()?.id;
  const silent = useSyncExternalStore(reminderSync.subscribe, reminderSync.silent, reminderSync.silent);
  return (reminder: Reminder) => (patientId ? silentReason(silent, patientId, reminder) : undefined);
}

/** Puts the patient's reminders on the phone again, now, and waits until it is done. */
export const putRemindersOnPhone = (patientId: string) => reminderSync.sync(planAlerts(patientId, reminders.list(patientId)));

/**
 * Mounted once, above every role; it draws nothing. After a sign-out, or when somebody who is not that patient signs in,
 * the phone stops reminding (the next person must not read them) and starts again when that account signs in. A guest on
 * a fresh start changes nothing: the session may only be waiting for a connection, and a reminder must not be lost for that.
 */
export function ReminderBridge() {
  const { user } = useAuth();
  const patientId = usePatient()?.id;
  const someoneElse = !!user && !patientId;
  const left = useContext(AccountContext);
  const list = useReminders();
  useEffect(() => {
    const update = () => {
      if (patientId) void reminderSync.sync(planAlerts(patientId, list));
      else if (left || someoneElse) void reminderSync.sync([]);
    };
    update();
    // Back from the phone's Settings, where notifications may have been allowed.
    const front = AppState.addEventListener('change', (state) => {
      if (state === 'active') update();
    });
    return () => front.remove();
  }, [patientId, someoneElse, left, list]);
  return null;
}
