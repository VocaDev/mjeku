// "Kujtesat": when the phone reminds a patient about a medicine they saved. They live only on this phone, per account.
// The words are the person's own: the app never suggests how much or how often. No React and no React Native here, so
// plain node can test it. Putting them on the phone is reminderPush.ts, the screens use useReminders.ts.

export type Reminder = {
  id: string;
  medId: string;
  /** "Paracetamol 500 mg", as it was when the reminder was saved: it has to read well without a connection too. */
  medicine: string;
  form: string;
  /** What the person wrote for themselves, or ''. */
  note: string;
  /** "08:00", earliest first, each once. */
  times: string[];
  /** 0 is Sunday, like `Date.getDay()`. */
  days: number[];
  paused: boolean;
  /** Goes up with every change, so an alert already on the phone is replaced and not kept with the old words. */
  rev: number;
};

export type ReminderDraft = Pick<Reminder, 'medId' | 'medicine' | 'form' | 'note' | 'times' | 'days'>;

export const EVERY_DAY = [0, 1, 2, 3, 4, 5, 6];
/** Monday first, as people here read a week. */
export const WEEK = [1, 2, 3, 4, 5, 6, 0];
export const DAY_SHORT = ['Die', 'Hën', 'Mar', 'Mër', 'Enj', 'Pre', 'Sht'];
export const DAY_NAMES = ['E diel', 'E hënë', 'E martë', 'E mërkurë', 'E enjte', 'E premte', 'E shtunë'];
export const MAX_TIMES = 6;
export const NOTE_MAX = 80;
/** iOS keeps at most 64 waiting notifications of one app and silently drops the rest. */
export const MAX_ALERTS = 60;

const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;

/** Everything the phone has to show, one entry per time (every day) or per time and weekday. */
export type PlannedAlert = { id: string; title: string; body: string; hour: number; minute: number; /** 1 is Sunday, as expo-notifications counts. */ weekday?: number };

export const ALERT_PREFIX = 'reminder:';

export function planAlerts(userId: string, reminders: readonly Reminder[]): PlannedAlert[] {
  return reminders.filter((r) => !r.paused).flatMap((r) => {
    const days = r.days.length === 7 ? [undefined] : r.days.map((day) => day + 1);
    return r.times.flatMap((time) => days.map((weekday) => ({
      id: `${ALERT_PREFIX}${userId}:${r.id}:${r.rev}:${weekday ?? 'daily'}:${time}`,
      title: `Koha për ${r.medicine}`,
      body: r.note || 'Kujtesa jote për barin.',
      hour: Number(time.slice(0, 2)),
      minute: Number(time.slice(3)),
      ...(weekday ? { weekday } : {}),
    })));
  });
}

/** "08:00", "08:00 dhe 20:00", "08:00, 14:00 dhe 20:00" */
export const timesLabel = (times: readonly string[]) =>
  times.length < 2 ? times.join('') : `${times.slice(0, -1).join(', ')} dhe ${times.at(-1)}`;

/** "Çdo ditë", "Hën, Mër, Pre" */
export const daysLabel = (days: readonly number[]) =>
  days.length === 7 ? 'Çdo ditë' : WEEK.filter((day) => days.includes(day)).map((day) => DAY_SHORT[day]).join(', ');

/** "Çdo ditë në 08:00 dhe 20:00" */
export const reminderLabel = (r: Pick<Reminder, 'times' | 'days'>) => `${daysLabel(r.days)} në ${timesLabel(r.times)}`;

/** Said beside a reminder that is on but will not ring on this phone. */
export const SILENT = { blocked: 'Nuk bie: njoftimet janë të fikura', failed: 'Nuk bie ende në telefon' };

/** The next time to offer: morning, evening, midday, then the first free full hour. */
export function nextTime(times: readonly string[]): string {
  const hours = Array.from({ length: 24 }, (_, i) => `${String((i + 7) % 24).padStart(2, '0')}:00`);
  return ['08:00', '20:00', '14:00', ...hours].find((time) => !times.includes(time)) ?? '08:00';
}

/** Why a reminder can't be saved, in words for the person; undefined when it can. */
export function draftProblem(draft: Pick<ReminderDraft, 'times' | 'days'>, others: readonly Reminder[]): string | undefined {
  if (!draft.times.length) return 'Shto së paku një orë.';
  if (draft.times.some((time) => !TIME.test(time))) return 'Zgjidh orën.';
  if (!draft.days.length) return 'Zgjidh së paku një ditë.';
  const wanted = { ...draft, id: '', medId: '', medicine: '', form: '', note: '', paused: false, rev: 0 };
  // Paused ones count too: they come back with one tap.
  const all = [...others.map((r) => ({ ...r, paused: false })), wanted];
  if (planAlerts('', all).length > MAX_ALERTS) return "Ke shumë kujtesa për një telefon. Fshije njërën, ose zgjidh “Çdo ditë”.";
}

type Store = Pick<Storage, 'getItem' | 'setItem'>;
type Saved = Record<string, Reminder[]>;

export const REMINDERS_KEY = 'mjeku.reminders';
const NONE: Reminder[] = [];

export function createReminders(store: () => Store | undefined) {
  let saved: Saved | undefined;
  const listeners = new Set<() => void>();

  function read(): Saved {
    if (saved) return saved;
    try {
      const found: unknown = JSON.parse(store()?.getItem(REMINDERS_KEY) ?? '{}');
      saved = found && typeof found === 'object' ? found as Saved : {};
    } catch {
      saved = {};
    }
    return saved;
  }

  /** Throws when the phone can't keep it: a reminder that is gone tomorrow must not look saved. */
  function write(userId: string, list: Reminder[]) {
    const next = { ...read(), [userId]: list };
    store()?.setItem(REMINDERS_KEY, JSON.stringify(next));
    saved = next;
    listeners.forEach((listener) => listener());
  }

  /** The same array until something changes, so React can compare it. */
  const list = (userId: string | undefined): Reminder[] => (userId ? read()[userId] ?? NONE : NONE);

  return {
    list,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },
    /** Without `id` a new one. Saving also starts a paused one again. */
    save(userId: string, draft: ReminderDraft, id?: string): Reminder {
      const old = list(userId).find((r) => r.id === id);
      const reminder: Reminder = {
        ...draft,
        note: draft.note.trim().slice(0, NOTE_MAX),
        times: [...new Set(draft.times)].sort(),
        days: EVERY_DAY.filter((day) => draft.days.includes(day)),
        id: old?.id ?? `${Date.now().toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`,
        paused: false,
        rev: (old?.rev ?? 0) + 1,
      };
      write(userId, old ? list(userId).map((r) => (r.id === old.id ? reminder : r)) : [...list(userId), reminder]);
      return reminder;
    },
    setPaused(userId: string, id: string, paused: boolean) {
      write(userId, list(userId).map((r) => (r.id === id ? { ...r, paused } : r)));
    },
    remove(userId: string, id: string) {
      write(userId, list(userId).filter((r) => r.id !== id));
    },
    /** The account is gone: nothing of it stays on the phone. Never throws, the account can't come back for it. */
    forget(userId: string) {
      if (!read()[userId]) return;
      const { [userId]: _gone, ...rest } = read();
      saved = rest;
      try {
        store()?.setItem(REMINDERS_KEY, JSON.stringify(rest));
      } catch {
        // The list in memory is empty, so the phone's alerts still go.
      }
      listeners.forEach((listener) => listener());
    },
  };
}
