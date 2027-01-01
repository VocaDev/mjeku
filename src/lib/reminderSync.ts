// Keeps the phone's waiting notifications the same as the reminders, and knows which reminders will not ring. No React and
// no React Native here, so plain node can test it. The phone itself is reminderPush.ts.
import { ALERT_PREFIX, type PlannedAlert, type Reminder } from '@/lib/reminders';

export type ReminderPhone = {
  /** The ids of everything that waits on the phone. */
  waiting(): Promise<string[]>;
  cancel(id: string): Promise<unknown>;
  /** Whether notifications are allowed right now. Never asks. */
  allowed(): Promise<boolean>;
  /** Makes the Android channel and gives its id; nothing where there are no channels. */
  channel(): Promise<string | undefined>;
  schedule(alert: PlannedAlert, channelId?: string): Promise<unknown>;
};

/** `blocked`: the phone doesn't allow notifications. `missing`: the alerts it did not take. */
export type SilentAlerts = { blocked: boolean; missing: readonly string[] };
export const ALL_RING: SilentAlerts = { blocked: false, missing: [] };

/** Why a reminder that is on will not ring; undefined when it will. */
export function silentReason(silent: SilentAlerts, userId: string, reminder: Pick<Reminder, 'id' | 'paused'>): 'blocked' | 'failed' | undefined {
  if (reminder.paused) return undefined;
  if (silent.blocked) return 'blocked';
  return silent.missing.some((id) => id.startsWith(`${ALERT_PREFIX}${userId}:${reminder.id}:`)) ? 'failed' : undefined;
}

export function createReminderSync(phone: ReminderPhone) {
  let queue: Promise<void> = Promise.resolve();
  let silent = ALL_RING;
  const listeners = new Set<() => void>();

  function show(next: SilentAlerts) {
    if (next.blocked === silent.blocked && next.missing.join() === silent.missing.join()) return;
    silent = next;
    listeners.forEach((listener) => listener());
  }

  async function apply(planned: PlannedAlert[]) {
    const wanted = new Set(planned.map((alert) => alert.id));
    const waiting = (await phone.waiting()).filter((id) => id.startsWith(ALERT_PREFIX));
    // One that can't be taken off now must not keep the others from ringing.
    for (const id of waiting) if (!wanted.has(id)) await phone.cancel(id).catch(() => undefined);
    if (!planned.length) return show(ALL_RING);
    const missing = planned.filter((alert) => !waiting.includes(alert.id));
    if (!(await phone.allowed())) return show({ blocked: true, missing: missing.map((alert) => alert.id) });
    // Without a channel of our own Android uses its general one, and the reminder still rings.
    const channelId = missing.length ? await phone.channel().catch(() => undefined) : undefined;
    const failed: string[] = [];
    for (const alert of missing) await phone.schedule(alert, channelId).catch(() => failed.push(alert.id));
    show({ blocked: false, missing: failed });
  }

  return {
    /**
     * Makes the phone's waiting reminders exactly these. Safe to call again and again: what is already there stays. Calls
     * run one after the other. It never asks for the permission and never throws: `silent` says what did not work.
     */
    sync(planned: PlannedAlert[]): Promise<void> {
      queue = queue.then(() => apply(planned)).catch(() => show({ blocked: false, missing: planned.map((alert) => alert.id) }));
      return queue;
    },
    /** The same object until something changes, so React can compare it. */
    silent: () => silent,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
  };
}
