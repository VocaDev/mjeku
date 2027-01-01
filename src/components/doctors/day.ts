// What a doctor's day is made of, worked out from the visits, the free slots, the hours and the closed time.
// No React here, so plain node can test it.
import type { Appointment, TimeOff, WorkingHours } from '../../data/data-contract';
import { addDays, atMinute } from './dates';

const MIN = 60_000;
/** How long before a visit it already stands in the block, so an early patient is one tap. */
export const SOON_MS = 30 * MIN;
/** The server stops offering a slot this long before it starts. */
const TOO_LATE_MS = 15 * MIN;

export const endOf = (a: Pick<Appointment, 'start' | 'minutes'>) => a.start + (a.minutes ?? 30) * MIN;
export const isOpen = (a: Pick<Appointment, 'status'>) => a.status === 'booked' || a.status === 'arrived';
/**
 * The patient's own appointment at the hour they just asked for. After a lost answer it says whether the booking, or
 * the move of appointment `move`, went through; "slot-taken" can also mean that the patient took the hour before.
 */
export const ownVisit = <T extends Pick<Appointment, 'id' | 'doctorId' | 'start' | 'status'>>(
  mine: T[], wanted: { doctorId: string; start: number; move?: string },
) => mine.find((a) => a.doctorId === wanted.doctorId && a.start === wanted.start && isOpen(a) && (!wanted.move || a.id === wanted.move));
/** Whether the appointment that is being moved still stands at the time it had when the person started. */
export const stillAt = (mine: Pick<Appointment, 'id' | 'start' | 'status'>[], { move, from }: { move: string; from?: string }) =>
  mine.some((a) => a.id === move && a.status === 'booked' && a.start === Number(from));
/**
 * Whether the appointment belongs to what is ahead of the patient. A cancelled one does until its day is over: whoever
 * missed the notification would otherwise travel to a doctor who does not expect them.
 */
export const isAhead = (a: Pick<Appointment, 'start' | 'status'>, now: number) =>
  a.status === 'cancelled' ? midnight(a.start) >= midnight(now) : a.status === 'booked' && a.start > now;
/** "Për Ana Hoxha", on the patient's own screens, when somebody else comes to the doctor. */
export const visitorLine = ({ patientName, bookedBy }: Pick<Appointment, 'patientName' | 'bookedBy'>) =>
  bookedBy ? `Për ${patientName}` : undefined;
/** Who cancelled the patient's appointment and why, in one line. */
export const cancelledText = ({ cancelledBy, cancelReason }: Pick<Appointment, 'cancelledBy' | 'cancelReason'>) =>
  cancelledBy === 'patient' ? 'E anulove ti'
    : cancelledBy === 'doctor' ? `E anuloi mjeku${cancelReason ? `: ${cancelReason}` : ''}`
    : cancelledBy === 'profile' ? 'Mjeku nuk pranon pacientë për momentin' : undefined;
export const stillFree = (slots: number[], now: number) => slots.filter((t) => t > now + TOO_LATE_MS);

/**
 * The visit the doctor has to do something about now: the patient who is in the room, else the one whose time it is, else
 * the next one when it starts within half an hour. Nobody: there is no block.
 */
export function visitNow<T extends Pick<Appointment, 'start' | 'minutes' | 'status'>>(visits: T[], now: number): T | undefined {
  const open = visits.filter(isOpen);
  return open.find((a) => a.status === 'arrived')
    ?? open.findLast((a) => a.start <= now && endOf(a) > now)
    ?? open.find((a) => a.start > now && a.start - now <= SOON_MS)
    // The last one of the day that nobody has marked yet.
    ?? (open.some((a) => a.start > now) ? undefined : open.findLast((a) => a.start <= now));
}

export type Gap = { start: number; end: number; slots: number[] };

/** Free slots next to each other become one stretch. */
export function mergeSlots(slots: number[], minutes: number): Gap[] {
  const gaps: Gap[] = [];
  for (const start of [...slots].sort((a, b) => a - b)) {
    const end = start + minutes * MIN;
    const last = gaps.at(-1);
    if (last && last.end === start) {
      last.end = end;
      last.slots.push(start);
    } else gaps.push({ start, end, slots: [start] });
  }
  return gaps;
}

/** The working hours of a day as times, or null when the doctor doesn't work. */
export function shiftOf(hours: WorkingHours | null | undefined, day: number) {
  const shift = hours?.days[new Date(day).getDay()];
  return shift ? { start: atMinute(day, shift.from), end: atMinute(day, shift.to) } : null;
}

/** The stretch the doctor has just closed or opened, and when they pressed. */
export type HourChange = { start: number; end: number; at: number };
/** Longer than two taps that belong together, also slow ones. */
const SETTLE_MS = 1000;

/**
 * "Hape" comes to where "Blloko" was, and the other way round. For a second after it is `shown`, it does not answer: the
 * second of two taps must not undo the first. Only for the hour just changed, so other hours are closed as fast as one taps.
 */
export const isSettling = (change: HourChange | undefined, row: { start: number; end: number; shown: number }, now: number) =>
  !!change && change.start < row.end && row.start < change.end && row.shown >= change.at && now - row.shown < SETTLE_MS;

/** The parts of the closed periods that fall in this day's working hours. */
export function closedIn(off: TimeOff[], hours: WorkingHours | null | undefined, day: number) {
  const shift = shiftOf(hours, day);
  if (!shift) return [];
  return off.filter((o) => o.start < shift.end && o.end > shift.start).map((o) => ({
    ...o,
    from: Math.max(o.start, shift.start),
    to: Math.min(o.end, shift.end),
    /** It reaches past this day, so opening it here would open other days too. */
    longer: o.start < day || o.end > addDays(day, 1),
  }));
}

export const isClosedAllDay = (closed: { from: number; to: number }[], shift: { start: number; end: number } | null) =>
  !!shift && closed.some((o) => o.from <= shift.start && o.to >= shift.end);

type CellState = 'done' | 'now' | 'booked' | 'free' | 'missed' | 'blocked';

/** The cells of the `DayBar`: one per visit, free slot and closed slot, in order. Hours that passed empty are left out. */
export function dayCells({ visits, free, closed, slotMinutes, current }: {
  visits: Appointment[];
  free: number[];
  closed: { from: number; to: number }[];
  slotMinutes: number;
  current?: string;
}) {
  const step = slotMinutes * MIN;
  const cells: { key: number; end: number; state: CellState }[] = [
    ...visits.map((a) => ({
      key: a.start, end: endOf(a),
      state: a.status === 'done' ? 'done' as const : a.status === 'noshow' ? 'missed' as const
        : a.id === current ? 'now' as const : 'booked' as const,
    })),
    ...free.map((t) => ({ key: t, end: t + step, state: 'free' as const })),
    ...closed.flatMap(({ from, to }) => Array.from({ length: Math.max(1, Math.round((to - from) / step)) }, (_, i) => ({
      key: from + i * step, end: Math.min(to, from + (i + 1) * step), state: 'blocked' as const,
    }))),
  ].sort((a, b) => a.key - b.key);
  return cells.filter((cell, i) => i === 0 || cell.key !== cells[i - 1].key);
}

/** Whether a visit lies inside the weekly hours. */
export function fitsHours(hours: WorkingHours, a: Pick<Appointment, 'start' | 'minutes'>) {
  const shift = shiftOf(hours, new Date(a.start).setHours(0, 0, 0, 0));
  return !!shift && a.start >= shift.start && endOf(a) <= shift.end;
}

export type ClosedRow = {
  ids: string[];
  /** The first and the last day. */
  first: number;
  last: number;
  /** Minutes after midnight, or null for whole days. */
  hours: { from: number; to: number } | null;
  note?: string;
};

const midnight = (t: number) => new Date(t).setHours(0, 0, 0, 0);
const minuteOf = (t: number) => new Date(t).getHours() * 60 + new Date(t).getMinutes();

/** The closed time as a doctor thinks of it: the same hours on many days (a lunch break) are one row, not twenty. */
export function closedRows(off: TimeOff[]): ClosedRow[] {
  const rows: ClosedRow[] = [];
  for (const o of [...off].sort((a, b) => a.start - b.start)) {
    const last = midnight(o.end - 1);
    const whole = o.start === midnight(o.start) && o.end === midnight(o.end);
    const oneDay = last === midnight(o.start);
    const hours = whole ? null : { from: minuteOf(o.start), to: minuteOf(o.end) || 24 * 60 };
    const same = !whole && oneDay && rows.find((row) => row.hours && row.last < last && last <= addDays(row.last, 7) && row.note === o.note &&
      row.hours.from === hours!.from && row.hours.to === hours!.to);
    if (same) {
      same.ids.push(o.id);
      same.last = last;
    } else rows.push({ ids: [o.id], first: midnight(o.start), last, hours, note: o.note });
  }
  return rows;
}
