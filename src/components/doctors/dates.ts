// Dates in Albanian, written out by hand: many browsers and Android phones have no Albanian for `Intl` and fall back to
// English. No React here, so plain node can load it.
import { startOfDay } from '../../data/data-contract';
import { hhmm } from '../../lib/format';

const DAYS = ['E diel', 'E hënë', 'E martë', 'E mërkurë', 'E enjte', 'E premte', 'E shtunë'];
/** "On Monday": the form after a verb. */
const ON_DAY = ['të dielën', 'të hënën', 'të martën', 'të mërkurën', 'të enjten', 'të premten', 'të shtunën'];
export const MONTHS = [
  'janar', 'shkurt', 'mars', 'prill', 'maj', 'qershor', 'korrik', 'gusht', 'shtator', 'tetor', 'nëntor', 'dhjetor',
];

/** How many days ahead a patient can book. */
export const BOOKING_DAYS = 7;

/** Midnight `n` days after `day`. Counted on the calendar, so a daylight saving change does not move it. */
export function addDays(day: number, n: number) {
  const date = new Date(day);
  date.setDate(date.getDate() + n);
  return date.getTime();
}

/** `minutes` after midnight, on the clock of that day. */
export const atMinute = (day: number, minutes: number) => new Date(day).setHours(0, minutes, 0, 0);

export const bookingDays = (today: number) => Array.from({ length: BOOKING_DAYS }, (_, i) => addDays(today, i));

/** "E hënë" */
export const weekdayName = (t: number) => DAYS[new Date(t).getDay()];

/** "12 tetor", with the year when it is not this one. */
export function dayMonth(t: number, now = Date.now()) {
  const date = new Date(t);
  const year = date.getFullYear();
  // Around New Year "5 janar" is clear without its year.
  const far = year !== new Date(now).getFullYear() && Math.abs(t - now) > 60 * 24 * 60 * 60_000;
  return `${date.getDate()} ${MONTHS[date.getMonth()]}${far ? ` ${year}` : ''}`;
}

/** "E hënë, 28 dhjetor" */
export const longDate = (t: number, now?: number) => `${weekdayName(t)}, ${dayMonth(t, now)}`;

/** "28 deri 31 dhjetor", "28 dhjetor deri 3 janar" */
export function dateRange(first: number, last: number) {
  if (startOfDay(first) === startOfDay(last)) return dayMonth(first);
  const [a, b] = [new Date(first), new Date(last)];
  const sameMonth = a.getMonth() === b.getMonth() && a.getFullYear() === b.getFullYear();
  return `${sameMonth ? a.getDate() : dayMonth(first)} deri ${dayMonth(last)}`;
}

/** After a verb: "sot", "nesër", "të martën", and from a week on "të martën, 5 janar". */
export function dayPhrase(t: number, today = startOfDay()) {
  const day = startOfDay(t);
  if (day === today) return 'sot';
  if (day === addDays(today, 1)) return 'nesër';
  const weekday = ON_DAY[new Date(t).getDay()];
  return day > today && day < addDays(today, BOOKING_DAYS) ? weekday : `${weekday}, ${dayMonth(t)}`;
}

/** "sot në 14:30", "të martën në 09:00" */
export const whenPhrase = (t: number, today?: number) => `${dayPhrase(t, today)} në ${hhmm(t)}`;

/** As a title: "Sot në 14:30" */
export function whenTitle(t: number, today?: number) {
  const phrase = whenPhrase(t, today);
  return phrase[0].toUpperCase() + phrase.slice(1);
}
